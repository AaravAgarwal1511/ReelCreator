package expo.modules.reelencoder

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.opengl.GLES20

/**
 * Drives the full encode for an ordered list of photo + video frames into one
 * continuous silent H.264/MP4.
 *
 * Everything flows through a single MediaCodec encoder fed by one EGL/GL
 * pipeline, so photos and videos interleave seamlessly with no separate concat
 * step:
 *   - PHOTO: cover-cropped to the canvas, uploaded once as a 2D texture, drawn
 *     for the exact number of frames its duration needs.
 *   - VIDEO: decoded with MediaCodec into a SurfaceTexture, then each frame is
 *     drawn (cover-cropped + rotated) onto the encoder surface preserving the
 *     clip's original frame timing (videos are never re-timed or trimmed).
 *
 * Presentation timestamps accumulate continuously across all items so the muxed
 * stream is strictly monotonic. Audio is dropped (reels are exported silent).
 */
class ReelVideoEncoder(
  private val context: Context,
  private val opts: EncoderOptions,
  private val onProgress: (Double) -> Unit,
) {
  fun encode(frames: List<FrameSpec>): String {
    require(frames.isNotEmpty()) { "No frames to encode." }

    val totalDurationNanos = frames.sumOf { spec ->
      when (spec) {
        is FrameSpec.Photo -> spec.durationMs * 1_000_000L
        is FrameSpec.Video -> videoDurationMs(spec.uri) * 1_000_000L
      }
    }.coerceAtLeast(1L)

    val hasVideo = frames.any { it is FrameSpec.Video }

    val encoderCore = VideoEncoderCore(opts.width, opts.height, opts.bitrateBps, opts.fps, opts.outputPath)
    val eglCore = EglCore(null, EglCore.FLAG_RECORDABLE)
    val inputSurface = WindowSurface(eglCore, encoderCore.inputSurface, true)
    var quad: TexturedQuad? = null
    var videoProgram: VideoFrameProgram? = null
    var decodeSurface: DecodeOutputSurface? = null

    val frameDurNanos = 1_000_000_000L / opts.fps
    var ptsNanos = 0L

    try {
      inputSurface.makeCurrent()
      GLES20.glViewport(0, 0, opts.width, opts.height)
      quad = TexturedQuad()
      if (hasVideo) {
        videoProgram = VideoFrameProgram()
        decodeSurface = DecodeOutputSurface(videoProgram, opts.width, opts.height)
      }

      val reportProgress = { onProgress((ptsNanos.toDouble() / totalDurationNanos).coerceIn(0.0, 0.99)) }

      for (spec in frames) {
        when (spec) {
          is FrameSpec.Photo -> {
            val bitmap = BitmapLoader.loadCoverCropped(context, spec.uri, opts.width, opts.height)
            val texId = quad.uploadTexture(bitmap)
            bitmap.recycle()

            val frameCount = framesForDuration(spec.durationMs)
            for (i in 0 until frameCount) {
              encoderCore.drainEncoder(false)
              quad.draw(texId)
              inputSurface.setPresentationTime(ptsNanos)
              inputSurface.swapBuffers()
              ptsNanos += frameDurNanos
              if (i % opts.fps == 0) reportProgress()
            }
            quad.releaseTexture(texId)
          }

          is FrameSpec.Video -> {
            val surface = decodeSurface!!
            val clipStartNanos = ptsNanos
            var firstPtsUs = -1L
            var lastNanos = clipStartNanos
            var frameCounter = 0

            val decoder = VideoDecoder(context, spec.uri, surface.surface)
            try {
              val vw = decoder.width
              val vh = decoder.height
              val rot = decoder.rotation
              surface.logNextDraw = true // emit one diagnostic line for this clip
              decoder.decode { frameUs ->
                if (firstPtsUs < 0) firstPtsUs = frameUs
                val outNanos = (clipStartNanos + (frameUs - firstPtsUs) * 1000L)
                  .coerceAtLeast(lastNanos + 1) // keep strictly monotonic

                encoderCore.drainEncoder(false)
                surface.awaitNewImage()
                surface.drawFrame(vw, vh, rot)
                inputSurface.setPresentationTime(outNanos)
                inputSurface.swapBuffers()

                lastNanos = outNanos
                ptsNanos = outNanos + frameDurNanos
                if (frameCounter++ % opts.fps == 0) reportProgress()
              }
            } finally {
              decoder.release()
            }
          }
        }
      }

      encoderCore.drainEncoder(true)
    } finally {
      decodeSurface?.release()
      videoProgram?.release()
      quad?.release()
      inputSurface.release()
      eglCore.release()
      encoderCore.release()
    }

    onProgress(1.0)
    return opts.outputPath
  }

  private fun framesForDuration(durationMs: Long): Int =
    Math.max(1, Math.round(durationMs / 1000.0 * opts.fps).toInt())

  /** Read a clip's duration (ms) for the progress denominator. */
  private fun videoDurationMs(uri: String): Long {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(context, Uri.parse(uri))
      retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
    } catch (_: Exception) {
      0L
    } finally {
      try {
        retriever.release()
      } catch (_: Exception) {
      }
    }
  }
}
