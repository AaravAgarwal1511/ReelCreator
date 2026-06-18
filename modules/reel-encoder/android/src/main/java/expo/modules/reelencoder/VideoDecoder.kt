package expo.modules.reelencoder

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.view.Surface

/**
 * Decodes the video track of one clip onto a [Surface] (the decode output
 * surface), invoking [decode]'s callback once per rendered frame, in order,
 * with that frame's presentation time. Audio is ignored — reels are exported
 * silent so the song can be added inside Instagram.
 *
 * Construct, read [width]/[height]/[rotation], call [decode], then [release].
 */
class VideoDecoder(context: Context, uri: String, private val outputSurface: Surface) {
  private val extractor = MediaExtractor()
  private val decoder: MediaCodec
  private val trackFormat: MediaFormat

  val width: Int
  val height: Int
  val rotation: Int

  init {
    extractor.setDataSource(context, Uri.parse(uri), null)
    val track = selectVideoTrack(extractor)
    require(track >= 0) { "No video track found in $uri" }
    extractor.selectTrack(track)
    trackFormat = extractor.getTrackFormat(track)

    width = trackFormat.getInteger(MediaFormat.KEY_WIDTH)
    height = trackFormat.getInteger(MediaFormat.KEY_HEIGHT)
    rotation = if (trackFormat.containsKey(MediaFormat.KEY_ROTATION)) {
      trackFormat.getInteger(MediaFormat.KEY_ROTATION)
    } else {
      0
    }

    val mime = trackFormat.getString(MediaFormat.KEY_MIME)
      ?: throw RuntimeException("Video track has no MIME type: $uri")
    decoder = MediaCodec.createDecoderByType(mime)
    decoder.configure(trackFormat, outputSurface, null, 0)
    decoder.start()
  }

  /**
   * Run the decode loop. For every decoded frame (in presentation order) calls
   * [onFrame] with its presentation time in microseconds. The callback is
   * responsible for latching the frame (awaitNewImage) and drawing/encoding it.
   */
  fun decode(onFrame: (presentationTimeUs: Long) -> Unit) {
    val info = MediaCodec.BufferInfo()
    var inputDone = false
    var outputDone = false

    while (!outputDone) {
      if (!inputDone) {
        val inIndex = decoder.dequeueInputBuffer(TIMEOUT_US)
        if (inIndex >= 0) {
          val inputBuffer = decoder.getInputBuffer(inIndex)!!
          val sampleSize = extractor.readSampleData(inputBuffer, 0)
          if (sampleSize < 0) {
            decoder.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            decoder.queueInputBuffer(inIndex, 0, sampleSize, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }

      val outIndex = decoder.dequeueOutputBuffer(info, TIMEOUT_US)
      when {
        outIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> { /* no output yet */ }
        outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> { /* surface output: ignore */ }
        outIndex >= 0 -> {
          val eos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
          val render = info.size != 0 && !eos
          // Releasing with render=true pushes the frame to the SurfaceTexture.
          decoder.releaseOutputBuffer(outIndex, render)
          if (render) onFrame(info.presentationTimeUs)
          if (eos) outputDone = true
        }
      }
    }
  }

  fun release() {
    try {
      decoder.stop()
    } catch (_: Exception) {
    }
    try {
      decoder.release()
    } catch (_: Exception) {
    }
    try {
      extractor.release()
    } catch (_: Exception) {
    }
  }

  companion object {
    private const val TIMEOUT_US = 10_000L

    private fun selectVideoTrack(extractor: MediaExtractor): Int {
      for (i in 0 until extractor.trackCount) {
        val mime = extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME)
        if (mime?.startsWith("video/") == true) return i
      }
      return -1
    }
  }
}
