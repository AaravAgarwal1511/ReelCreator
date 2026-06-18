package expo.modules.reelencoder

import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface

/**
 * Minimal EGL 1.4 wrapper for GLES2 rendering into a MediaCodec input surface.
 * Adapted from the Grafika EglCore.
 */
class EglCore(sharedContext: EGLContext?, flags: Int) {
  private var eglDisplay: EGLDisplay = EGL14.EGL_NO_DISPLAY
  private var eglContext: EGLContext = EGL14.EGL_NO_CONTEXT
  private var eglConfig: EGLConfig? = null

  init {
    eglDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    if (eglDisplay === EGL14.EGL_NO_DISPLAY) {
      throw RuntimeException("unable to get EGL14 display")
    }
    val version = IntArray(2)
    if (!EGL14.eglInitialize(eglDisplay, version, 0, version, 1)) {
      eglDisplay = EGL14.EGL_NO_DISPLAY
      throw RuntimeException("unable to initialize EGL14")
    }

    val shared = sharedContext ?: EGL14.EGL_NO_CONTEXT
    val config = chooseConfig(flags) ?: throw RuntimeException("unable to find a suitable EGLConfig")
    eglConfig = config

    val ctxAttribs = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE)
    eglContext = EGL14.eglCreateContext(eglDisplay, config, shared, ctxAttribs, 0)
    checkEglError("eglCreateContext")
    if (eglContext === EGL14.EGL_NO_CONTEXT) {
      throw RuntimeException("null EGL context")
    }
  }

  private fun chooseConfig(flags: Int): EGLConfig? {
    val attribList = intArrayOf(
      EGL14.EGL_RED_SIZE, 8,
      EGL14.EGL_GREEN_SIZE, 8,
      EGL14.EGL_BLUE_SIZE, 8,
      EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
      EGL_RECORDABLE_ANDROID, if (flags and FLAG_RECORDABLE != 0) 1 else 0,
      EGL14.EGL_NONE,
    )
    val configs = arrayOfNulls<EGLConfig>(1)
    val numConfigs = IntArray(1)
    if (!EGL14.eglChooseConfig(eglDisplay, attribList, 0, configs, 0, configs.size, numConfigs, 0)) {
      return null
    }
    return configs[0]
  }

  fun createWindowSurface(surface: Any): EGLSurface {
    val surfaceAttribs = intArrayOf(EGL14.EGL_NONE)
    val eglSurface = EGL14.eglCreateWindowSurface(eglDisplay, eglConfig, surface, surfaceAttribs, 0)
    checkEglError("eglCreateWindowSurface")
    if (eglSurface == null) throw RuntimeException("surface was null")
    return eglSurface
  }

  fun makeCurrent(eglSurface: EGLSurface) {
    if (!EGL14.eglMakeCurrent(eglDisplay, eglSurface, eglSurface, eglContext)) {
      throw RuntimeException("eglMakeCurrent failed")
    }
  }

  fun swapBuffers(eglSurface: EGLSurface): Boolean = EGL14.eglSwapBuffers(eglDisplay, eglSurface)

  fun setPresentationTime(eglSurface: EGLSurface, nsecs: Long) {
    EGLExt.eglPresentationTimeANDROID(eglDisplay, eglSurface, nsecs)
  }

  fun releaseSurface(eglSurface: EGLSurface) {
    EGL14.eglDestroySurface(eglDisplay, eglSurface)
  }

  fun release() {
    if (eglDisplay !== EGL14.EGL_NO_DISPLAY) {
      EGL14.eglMakeCurrent(eglDisplay, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
      EGL14.eglDestroyContext(eglDisplay, eglContext)
      EGL14.eglReleaseThread()
      EGL14.eglTerminate(eglDisplay)
    }
    eglDisplay = EGL14.EGL_NO_DISPLAY
    eglContext = EGL14.EGL_NO_CONTEXT
    eglConfig = null
  }

  private fun checkEglError(msg: String) {
    val error = EGL14.eglGetError()
    if (error != EGL14.EGL_SUCCESS) {
      throw RuntimeException("$msg: EGL error 0x${Integer.toHexString(error)}")
    }
  }

  companion object {
    const val FLAG_RECORDABLE = 0x01
    private const val EGL_RECORDABLE_ANDROID = 0x3142
  }
}
