package expo.modules.reelencoder

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Native reel encoder. Stitches timed photos and full-length videos into one
 * silent MP4 using MediaCodec + MediaMuxer + an EGL/GL textured-quad pipeline.
 *
 * JS: renderReel(frames, options) -> Promise<outputPath>, with "onProgress" events.
 */
class ReelEncoderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReelEncoder")

    Events("onProgress")

    AsyncFunction("renderReel") { frames: List<Map<String, Any?>>, options: Map<String, Any?> ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val opts = EncoderOptions.from(options)
      val specs = frames.map { FrameSpec.from(it) }

      val encoder = ReelVideoEncoder(context, opts) { progress ->
        sendEvent("onProgress", mapOf("progress" to progress))
      }
      // AsyncFunction runs off the JS thread, so this blocking encode is fine.
      encoder.encode(specs)
    }
  }
}

data class EncoderOptions(
  val width: Int,
  val height: Int,
  val fps: Int,
  val bitrateBps: Int,
  val withSilentAudio: Boolean,
  val outputPath: String,
) {
  companion object {
    fun from(m: Map<String, Any?>) = EncoderOptions(
      width = (m["width"] as Number).toInt(),
      height = (m["height"] as Number).toInt(),
      fps = (m["fps"] as Number).toInt(),
      bitrateBps = (m["bitrateBps"] as Number).toInt(),
      withSilentAudio = (m["withSilentAudio"] as? Boolean) ?: false,
      outputPath = m["outputPath"] as String,
    )
  }
}

sealed class FrameSpec {
  data class Photo(val uri: String, val durationMs: Long) : FrameSpec()
  data class Video(val uri: String) : FrameSpec()

  companion object {
    fun from(m: Map<String, Any?>): FrameSpec = when (val type = m["type"] as? String) {
      "photo" -> Photo(m["uri"] as String, (m["durationMs"] as Number).toLong())
      "video" -> Video(m["uri"] as String)
      else -> throw IllegalArgumentException("Unknown frame type: $type")
    }
  }
}
