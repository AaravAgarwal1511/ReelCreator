package expo.modules.reelencoder

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.view.Surface

/**
 * Wraps a surface-input H.264 MediaCodec encoder feeding a MediaMuxer.
 * Adapted from the well-known Grafika VideoEncoderCore pattern.
 */
class VideoEncoderCore(
  width: Int,
  height: Int,
  bitRate: Int,
  frameRate: Int,
  outputPath: String,
) {
  /** The Surface the GL pipeline renders into. */
  val inputSurface: Surface

  private val encoder: MediaCodec
  private val muxer: MediaMuxer
  private val bufferInfo = MediaCodec.BufferInfo()
  private var trackIndex = -1
  private var muxerStarted = false

  init {
    val format = MediaFormat.createVideoFormat(MIME_TYPE, width, height).apply {
      setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
      setInteger(MediaFormat.KEY_BIT_RATE, bitRate)
      setInteger(MediaFormat.KEY_FRAME_RATE, frameRate)
      setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, IFRAME_INTERVAL)
    }

    encoder = MediaCodec.createEncoderByType(MIME_TYPE)
    encoder.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    inputSurface = encoder.createInputSurface()
    encoder.start()

    muxer = MediaMuxer(outputPath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
  }

  /** Pull encoded output and write it to the muxer. Pass true once at the end. */
  fun drainEncoder(endOfStream: Boolean) {
    if (endOfStream) {
      encoder.signalEndOfInputStream()
    }
    while (true) {
      val outIndex = encoder.dequeueOutputBuffer(bufferInfo, TIMEOUT_US)
      when {
        outIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> {
          if (!endOfStream) return // no output yet; come back next frame
          // else keep looping until EOS arrives
        }
        outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
          if (muxerStarted) throw RuntimeException("format changed twice")
          trackIndex = muxer.addTrack(encoder.outputFormat)
          muxer.start()
          muxerStarted = true
        }
        outIndex >= 0 -> {
          val encodedData = encoder.getOutputBuffer(outIndex)
            ?: throw RuntimeException("encoderOutputBuffer $outIndex was null")
          // Ignore the codec-config blob; MediaMuxer takes it from the format.
          if (bufferInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) {
            bufferInfo.size = 0
          }
          if (bufferInfo.size != 0) {
            if (!muxerStarted) throw RuntimeException("muxer hasn't started")
            encodedData.position(bufferInfo.offset)
            encodedData.limit(bufferInfo.offset + bufferInfo.size)
            muxer.writeSampleData(trackIndex, encodedData, bufferInfo)
          }
          encoder.releaseOutputBuffer(outIndex, false)
          if (bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
            return
          }
        }
      }
    }
  }

  fun release() {
    try {
      encoder.stop()
    } catch (_: Exception) {
    }
    try {
      encoder.release()
    } catch (_: Exception) {
    }
    try {
      if (muxerStarted) muxer.stop()
      muxer.release()
    } catch (_: Exception) {
    }
  }

  companion object {
    private const val MIME_TYPE = "video/avc"
    private const val IFRAME_INTERVAL = 1
    private const val TIMEOUT_US = 10_000L
  }
}
