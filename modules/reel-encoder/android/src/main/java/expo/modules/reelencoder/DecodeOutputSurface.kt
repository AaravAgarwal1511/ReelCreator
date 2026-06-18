package expo.modules.reelencoder

import android.graphics.SurfaceTexture
import android.opengl.Matrix
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface

/**
 * The consumer side of a video decode: a [SurfaceTexture] (backed by an OES
 * texture) that a MediaCodec decoder renders frames into, plus the GL plumbing
 * to draw each frame onto the encoder's input surface.
 *
 * The decoder produces frames asynchronously; [awaitNewImage] blocks the encode
 * thread until the next frame is available (the listener fires on a private
 * HandlerThread so it works even though the encode thread has no Looper), then
 * the caller draws it with [drawFrame] while the encoder's EGL surface is
 * current.
 *
 * The OES texture is created in the *current* EGL context, so construct this on
 * the encode thread after the encoder input surface has been made current.
 */
class DecodeOutputSurface(
  private val program: VideoFrameProgram,
  private val outputWidth: Int,
  private val outputHeight: Int,
) {
  private val oesTexId = program.createOesTexture()
  private val surfaceTexture = SurfaceTexture(oesTexId)

  /** The Surface a MediaCodec video decoder should be configured to write into. */
  val surface = Surface(surfaceTexture)

  private val frameSyncObject = Object()
  private var frameAvailable = false
  private val handlerThread = HandlerThread("DecodeOutputSurface").apply { start() }
  private val handler = Handler(handlerThread.looper)
  private val stMatrix = FloatArray(16)
  private val posMatrix = FloatArray(16)

  /** Set true at the start of each clip to log one diagnostic line for it. */
  var logNextDraw = false

  init {
    surfaceTexture.setOnFrameAvailableListener({
      synchronized(frameSyncObject) {
        if (frameAvailable) {
          // Should never happen if we consume one frame at a time.
          throw RuntimeException("frameAvailable already set, frame dropped")
        }
        frameAvailable = true
        frameSyncObject.notifyAll()
      }
    }, handler)
  }

  /** Block until the decoder has pushed a new frame, then latch it. */
  fun awaitNewImage() {
    synchronized(frameSyncObject) {
      val deadline = System.currentTimeMillis() + FRAME_TIMEOUT_MS
      while (!frameAvailable) {
        val remaining = deadline - System.currentTimeMillis()
        if (remaining <= 0) throw RuntimeException("Timed out waiting for decoded video frame")
        frameSyncObject.wait(remaining)
      }
      frameAvailable = false
    }
    // Latch the new frame into the OES texture (EGL context must be current here).
    surfaceTexture.updateTexImage()
  }

  /**
   * Draw the latched frame onto the currently-current EGL (encoder) surface,
   * letterbox-fit to the canvas (whole frame visible, black bars). Display
   * rotation is already applied by the SurfaceTexture transform, so we don't
   * rotate here — `rotation` is used only to pick the display aspect for the bars.
   *
   * @param videoWidth  coded frame width
   * @param videoHeight coded frame height
   * @param rotation    display rotation in degrees (0/90/180/270) from track metadata
   */
  fun drawFrame(videoWidth: Int, videoHeight: Int, rotation: Int) {
    // The SurfaceTexture transform already accounts for crop/flip AND the clip's
    // display rotation — this device's MediaCodec honors the rotation metadata
    // when it renders into the Surface (confirmed: a rot=90 clip's stMatrix maps
    // the quad's corners through a 90° turn). So we sample with stMatrix as-is and
    // must NOT rotate again, or the frame comes out sideways. We only letterbox.
    surfaceTexture.getTransformMatrix(stMatrix)

    // Position matrix: shrink the full-screen quad so the frame's display aspect
    // fits inside the canvas (letterbox). Display dims account for rotation swap.
    val swap = rotation == 90 || rotation == 270
    val dispW = (if (swap) videoHeight else videoWidth).toFloat()
    val dispH = (if (swap) videoWidth else videoHeight).toFloat()
    val displayAspect = if (dispH > 0f) dispW / dispH else 1f
    val outputAspect = outputWidth.toFloat() / outputHeight.toFloat()
    var px = 1f
    var py = 1f
    if (displayAspect > outputAspect) {
      py = outputAspect / displayAspect // wider than canvas -> bars top/bottom
    } else {
      px = displayAspect / outputAspect // taller than canvas -> bars left/right
    }
    Matrix.setIdentityM(posMatrix, 0)
    Matrix.scaleM(posMatrix, 0, px, py, 1f)

    if (logNextDraw) {
      logNextDraw = false
      Log.i(
        TAG,
        "clip coded=${videoWidth}x${videoHeight} rot=$rotation " +
          "dispAspect=$displayAspect pos=[$px,$py] (no extra rotation; using stMatrix)",
      )
    }

    program.draw(oesTexId, posMatrix, stMatrix)
  }

  fun release() {
    surface.release()
    surfaceTexture.release()
    program.releaseTexture(oesTexId)
    handlerThread.quitSafely()
  }

  companion object {
    private const val FRAME_TIMEOUT_MS = 5_000L
    private const val TAG = "ReelEncoder"
  }
}
