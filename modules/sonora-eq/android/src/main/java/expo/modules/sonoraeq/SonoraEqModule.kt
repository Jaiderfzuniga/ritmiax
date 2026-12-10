package expo.modules.sonoraeq

import android.content.Context
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.util.Log
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef

/**
 * Ecualizador de Sonora: usa los efectos de audio de Android sobre la sesión de audio
 * del reproductor de la app (sólo afecta a la música de Sonora).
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

  override fun definition() = ModuleDefinition {
    Name("SonoraEq")

    OnDestroy { release() }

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
