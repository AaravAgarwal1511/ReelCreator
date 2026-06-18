package expo.modules.reelencoder

import android.opengl.EGL14
import android.opengl.EGLSurface
import android.view.Surface

/**
 * An EGL window surface backed by the MediaCodec input Surface.
 * Adapted from the Grafika WindowSurface.
 */
class WindowSurface(
  private val eglCore: EglCore,
  private val surface: Surface,
  private val releaseSurface: Boolean,
) {
  private var eglSurface: EGLSurface = eglCore.createWindowSurface(surface)

  fun makeCurrent() = eglCore.makeCurrent(eglSurface)

  fun swapBuffers(): Boolean = eglCore.swapBuffers(eglSurface)

  fun setPresentationTime(nsecs: Long) = eglCore.setPresentationTime(eglSurface, nsecs)

  fun release() {
    eglCore.releaseSurface(eglSurface)
    if (releaseSurface) surface.release()
    eglSurface = EGL14.EGL_NO_SURFACE
  }
}
