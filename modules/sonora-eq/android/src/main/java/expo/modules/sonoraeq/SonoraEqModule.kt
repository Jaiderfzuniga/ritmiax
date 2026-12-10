package expo.modules.sonoraeq

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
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
  private val pending = ArrayDeque<Pair<String, String>>()

  private fun emitSpeech(id: String, state: String) {
    try {
      sendEvent("onSpeech", mapOf("id" to id, "state" to state))
    } catch (_: Throwable) {}
  }

  private fun shutdownTts() {
    try { tts?.stop() } catch (_: Throwable) {}
    try { tts?.shutdown() } catch (_: Throwable) {}
    tts = null
    ttsReady = false
  }

  /** Español latino si el teléfono lo tiene; si no, cualquier español. */
  private fun configure(engine: TextToSpeech) {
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
    // Que suene por el volumen de la música
    engine.setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    )
  }

  private fun onTtsInit(engine: TextToSpeech, status: Int) {
    if (tts !== engine) return
    if (status == TextToSpeech.SUCCESS) {
      ttsReady = true
      try { configure(engine) } catch (t: Throwable) { Log.w("SonoraEq", "Voz sin configurar", t) }
      while (pending.isNotEmpty()) {
        val (id, text) = pending.removeFirst()
        say(engine, id, text, retry = false)
      }
    } else {
      pending.forEach { emitSpeech(it.first, "error") }
      pending.clear()
      shutdownTts()
    }
  }

  private fun ensureTts(): TextToSpeech? {
    tts?.let { return it }
    val ctx = appContext.reactContext?.applicationContext ?: return null
    ttsReady = false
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
      override fun onError(utteranceId: String) = emitSpeech(utteranceId, "error")
      override fun onError(utteranceId: String, errorCode: Int) = emitSpeech(utteranceId, "error")
    })
    tts = engine
    early?.let { onTtsInit(engine, it) }
    return tts
  }

  private fun say(engine: TextToSpeech, id: String, text: String, retry: Boolean) {
    val params = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f) }
    val result = try { engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, id) } catch (_: Throwable) { TextToSpeech.ERROR }
    if (result == TextToSpeech.ERROR) {
      // El motor de voz murió (Android lo cerró): se crea otro y se intenta una vez más
      shutdownTts()
      if (retry) {
        pending.addLast(id to text)
        if (ensureTts() == null) {
          pending.clear()
          emitSpeech(id, "error")
        }
      } else {
        emitSpeech(id, "error")
      }
    }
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
      val engine = ensureTts()
      if (engine == null) {
        false
      } else {
        try {
          engine.setSpeechRate(rate.toFloat())
          engine.setPitch(pitch.toFloat())
        } catch (_: Throwable) {}
        if (ttsReady) {
          say(engine, id, text, retry = true)
        } else {
          pending.clear()
          pending.addLast(id to text)
        }
        true
      }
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
