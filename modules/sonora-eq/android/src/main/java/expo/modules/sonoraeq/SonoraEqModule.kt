package expo.modules.sonoraeq

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Log
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef
import java.util.Locale

/**
 * Ecualizador de la app: usa los efectos de audio de Android sobre la sesión de audio
 * del reproductor (sólo afecta a la música de la app).
 *
 * También trae la voz del DJ: expo-speech apaga su motor de voz para siempre cuando
 * Android cierra la ventana de la app (aunque la música siga sonando), así que el DJ
 * se quedaba mudo. Esta voz se vuelve a crear sola si hace falta.
 */
@UnstableApi
class SonoraEqModule : Module() {
  private var eq: Equalizer? = null
  private var bass: BassBoost? = null
  private var sessionId = 0

  private fun release() {
    try { eq?.release() } catch (_: Throwable) {}
    try { bass?.release() } catch (_: Throwable) {}
    eq = null
    bass = null
    sessionId = 0
  }

  /**
   * Sesión de audio del reproductor. Las versiones nuevas de ExoPlayer no la crean hasta
   * que empieza a sonar, así que si todavía no tiene una se la pedimos a Android y se la asignamos.
   */
  private fun sessionOf(player: SharedRef<*>): Int {
    val exo = player.ref as? ExoPlayer ?: return 0
    if (exo.audioSessionId > 0) return exo.audioSessionId
    val ctx = appContext.reactContext ?: return 0
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val id = am.generateAudioSessionId()
    if (id <= 0) return 0
    exo.setAudioSessionId(id)
    return id
  }

  private fun info(): Map<String, Any> {
    val e = eq ?: return mapOf<String, Any>("available" to false)
    val n = e.numberOfBands.toInt()
    val range = e.bandLevelRange
    val centers: List<Int> = (0 until n).map { e.getCenterFreq(it.toShort()) / 1000 } // mHz -> Hz
    return mapOf(
      "available" to true,
      "bands" to centers,
      "minLevel" to range[0].toInt(),
      "maxLevel" to range[1].toInt(),
      "bass" to (bass?.strengthSupported == true)
    )
  }

  /* ───────── Voz del DJ ───────── */

  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private data class Utt(val id: String, val text: String, val offline: Boolean)
  private val pending = ArrayDeque<Utt>()
  /** Modo que tiene puesto el motor ahora: null = no se sabe (motor nuevo). */
  private var mode: Boolean? = null
  private var offlineName: String? = null

  private fun emitSpeech(id: String, state: String, code: Int = 0) {
    try {
      sendEvent("onSpeech", mapOf("id" to id, "state" to state, "code" to code))
    } catch (_: Throwable) {}
  }

  private fun shutdownTts() {
    try { tts?.stop() } catch (_: Throwable) {}
    try { tts?.shutdown() } catch (_: Throwable) {}
    tts = null
    ttsReady = false
    mode = null
  }

  /** Español latino si el teléfono lo tiene; si no, cualquier español. Google puede usar su voz por internet. */
  private fun setDefaultLanguage(engine: TextToSpeech) {
    val candidates = listOf(
      Locale("es", "US"), Locale("es", "MX"), Locale("es", "CO"), Locale("es", "419"), Locale("es", "ES"), Locale("es")
    )
    for (l in candidates) {
      val r = try { engine.isLanguageAvailable(l) } catch (_: Throwable) { TextToSpeech.LANG_NOT_SUPPORTED }
      if (r >= TextToSpeech.LANG_AVAILABLE) {
        engine.language = l
        break
      }
    }
  }

  /** La voz en español ya descargada en el teléfono (no necesita internet). */
  private fun bestOffline(engine: TextToSpeech): Voice? {
    val all = try { engine.voices?.toList() } catch (_: Throwable) { null } ?: return null
    // Google da los idiomas con códigos de 3 letras (spa-USA), otros motores con 2 (es-US)
    fun spanish(v: Voice): Boolean {
      val iso3 = try { v.locale.isO3Language } catch (_: Throwable) { "" }
      return iso3 == "spa" || v.locale.language == "es" || v.locale.language == "spa" || v.name.lowercase().startsWith("es-")
    }
    val ok = all.filter {
      spanish(it) &&
        !it.isNetworkConnectionRequired &&
        !it.name.contains("network", ignoreCase = true) &&
        !(it.features ?: emptySet()).contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
    }
    fun rank(v: Voice): Int {
      val n = v.name.lowercase()
      val c = try { v.locale.isO3Country } catch (_: Throwable) { v.locale.country }.uppercase()
      val region = when {
        n.startsWith("es-us") || c == "USA" || c == "US" -> 0
        n.startsWith("es-mx") || c == "MEX" || c == "MX" -> 1
        n.startsWith("es-co") || c == "COL" || c == "CO" -> 2
        n.startsWith("es-es") || c == "ESP" || c == "ES" -> 5
        else -> 3
      }
      // "esc" es la misma voz que Google usa por internet para es-US
      val name = if (n.contains("-esc-")) 0 else if (n.endsWith("-local")) 1 else 2
      return region * 10 + name
    }
    return ok.minByOrNull(::rank)
  }

  private fun applyMode(engine: TextToSpeech, offline: Boolean) {
    if (mode == offline) return
    try {
      val v = if (offline) bestOffline(engine) else null
      if (offline) offlineName = v?.name
      if (v != null) {
        engine.voice = v
      } else {
        setDefaultLanguage(engine)
      }
    } catch (t: Throwable) {
      Log.w("SonoraEq", "Voz sin configurar", t)
    }
    mode = offline
    Log.i("SonoraEq", "Voz del DJ: ${if (offline) offlineName ?: "sin voz descargada" else "normal"}")
  }

  private fun onTtsInit(engine: TextToSpeech, status: Int) {
    if (tts !== engine) return
    if (status == TextToSpeech.SUCCESS) {
      ttsReady = true
      // Que suene por el volumen de la música
      try {
        engine.setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
        )
      } catch (_: Throwable) {}
      while (pending.isNotEmpty()) {
        val u = pending.removeFirst()
        say(engine, u, retry = false)
      }
    } else {
      pending.forEach { emitSpeech(it.id, "error", -100) }
      pending.clear()
      shutdownTts()
    }
  }

  private fun ensureTts(): TextToSpeech? {
    tts?.let { return it }
    val ctx = appContext.reactContext?.applicationContext ?: return null
    ttsReady = false
    mode = null
    // Android puede avisar el resultado antes de que el constructor termine (cuando falla)
    val holder = arrayOfNulls<TextToSpeech>(1)
    var early: Int? = null
    val engine = TextToSpeech(ctx) { status ->
      val e = holder[0]
      if (e == null) {
        early = status
      } else {
        onTtsInit(e, status)
      }
    }
    holder[0] = engine
    engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(utteranceId: String) = emitSpeech(utteranceId, "start")
      override fun onDone(utteranceId: String) = emitSpeech(utteranceId, "done")
      override fun onStop(utteranceId: String, interrupted: Boolean) = emitSpeech(utteranceId, "stopped")
      @Deprecated("Deprecated in Java")
      override fun onError(utteranceId: String) = emitSpeech(utteranceId, "error", -1)
      override fun onError(utteranceId: String, errorCode: Int) = emitSpeech(utteranceId, "error", errorCode)
    })
    tts = engine
    early?.let { onTtsInit(engine, it) }
    return tts
  }

  private fun say(engine: TextToSpeech, u: Utt, retry: Boolean) {
    applyMode(engine, u.offline)
    val params = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f) }
    val result = try { engine.speak(u.text, TextToSpeech.QUEUE_FLUSH, params, u.id) } catch (_: Throwable) { TextToSpeech.ERROR }
    if (result == TextToSpeech.ERROR) {
      // El motor de voz murió (Android lo cerró): se crea otro y se intenta una vez más
      shutdownTts()
      if (retry) {
        pending.addLast(u)
        if (ensureTts() == null) {
          pending.clear()
          emitSpeech(u.id, "error", -101)
        }
      } else {
        emitSpeech(u.id, "error", -102)
      }
    }
  }

  private fun queueSpeech(u: Utt, rate: Double, pitch: Double): Boolean {
    val engine = ensureTts() ?: return false
    try {
      engine.setSpeechRate(rate.toFloat())
      engine.setPitch(pitch.toFloat())
    } catch (_: Throwable) {}
    if (ttsReady) {
      say(engine, u, retry = true)
    } else {
      pending.clear()
      pending.addLast(u)
    }
    return true
  }

  override fun definition() = ModuleDefinition {
    Name("SonoraEq")

    Events("onSpeech")

    OnDestroy {
      release()
      shutdownTts()
    }

    // Comparte la sesión de audio (y con ella el ecualizador) con otro reproductor:
    // el segundo plato del DJ, que suena a la vez que la lista durante las mezclas.
    AsyncFunction("share") { player: SharedRef<*> ->
      val exo = player.ref as? ExoPlayer
      if (exo != null && sessionId > 0) {
        if (exo.audioSessionId != sessionId) exo.setAudioSessionId(sessionId)
        true
      } else {
        false
      }
    }.runOnQueue(Queues.MAIN)

    // Dice un texto. El resultado llega por el evento onSpeech (start, done, stopped, error).
    AsyncFunction("speak") { id: String, text: String, rate: Double, pitch: Double ->
      queueSpeech(Utt(id, text, false), rate, pitch)
    }.runOnQueue(Queues.MAIN)

    // Desde el APK 13. offline = true: con la voz en español ya descargada (no usa internet).
    AsyncFunction("speakWith") { id: String, text: String, rate: Double, pitch: Double, offline: Boolean ->
      queueSpeech(Utt(id, text, offline), rate, pitch)
    }.runOnQueue(Queues.MAIN)

    // Qué voz sin conexión hay (para el registro de errores). Vacío si el motor no está listo.
    AsyncFunction("voiceInfo") {
      val engine = tts
      val offline = if (engine != null && ttsReady) bestOffline(engine)?.name else null
      mapOf("ready" to (engine != null && ttsReady), "offline" to (offline ?: offlineName ?: ""))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopSpeaking") {
      pending.clear()
      try { tts?.stop() } catch (_: Throwable) {}
      Unit
    }.runOnQueue(Queues.MAIN)

    // Conecta el ecualizador al reproductor (AudioPlaylist de expo-audio).
    AsyncFunction("attach") { player: SharedRef<*> ->
      try {
        val id = sessionOf(player)
        if (id > 0 && (id != sessionId || eq == null)) {
          release()
          eq = Equalizer(0, id)
          bass = try { BassBoost(0, id) } catch (t: Throwable) { null }
          sessionId = id
        }
        if (id > 0) info() else mapOf<String, Any>("available" to false, "reason" to "sin sesión de audio")
      } catch (t: Throwable) {
        Log.w("SonoraEq", "No se pudo crear el ecualizador", t)
        release()
        mapOf<String, Any>("available" to false, "reason" to "${t.javaClass.simpleName}: ${t.message ?: ""}")
      }
    }.runOnQueue(Queues.MAIN)

    // levels: nivel de cada banda del dispositivo en milibelios. bassStrength: 0..1000.
    Function("apply") { enabled: Boolean, levels: List<Int>, bassStrength: Int ->
      try {
        eq?.let { e ->
          val range = e.bandLevelRange
          levels.forEachIndexed { i, v ->
            if (i < e.numberOfBands) {
              e.setBandLevel(i.toShort(), v.coerceIn(range[0].toInt(), range[1].toInt()).toShort())
            }
          }
          e.setEnabled(enabled)
        }
        bass?.let { b ->
          if (b.strengthSupported) b.setStrength(bassStrength.coerceIn(0, 1000).toShort())
          b.setEnabled(enabled && bassStrength > 0)
        }
      } catch (t: Throwable) {
        Log.w("SonoraEq", "No se pudo aplicar el ecualizador", t)
      }
    }

    Function("detach") { release() }
  }
}
