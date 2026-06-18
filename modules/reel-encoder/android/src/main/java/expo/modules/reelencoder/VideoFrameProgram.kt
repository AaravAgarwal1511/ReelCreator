package expo.modules.reelencoder

import android.opengl.GLES11Ext
import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

/**
 * A GLES2 program that draws a full-screen quad textured from an external OES
 * texture — i.e. the live output of a [android.graphics.SurfaceTexture] fed by a
 * MediaCodec video decoder.
 *
 * Unlike [TexturedQuad] (a plain 2D bitmap texture), the sampler here is
 * `samplerExternalOES`, and the texture coordinates are transformed by a 4x4
 * matrix supplied per draw. That matrix is the product of:
 *   1. the SurfaceTexture transform (codec crop + GL vertical flip), and
 *   2. our own cover-crop + display-rotation transform (see [drawMatrixFor]).
 */
class VideoFrameProgram {
  private val program = buildProgram(VERTEX_SHADER, FRAGMENT_SHADER)
  private val aPositionLoc = GLES20.glGetAttribLocation(program, "aPosition")
  private val aTexCoordLoc = GLES20.glGetAttribLocation(program, "aTexCoord")
  private val uPosMatrixLoc = GLES20.glGetUniformLocation(program, "uPosMatrix")
  private val uTexMatrixLoc = GLES20.glGetUniformLocation(program, "uTexMatrix")
  private val uTextureLoc = GLES20.glGetUniformLocation(program, "uTexture")
  private val vertexBuffer = floatBuffer(QUAD_COORDS)
  private val texBuffer = floatBuffer(TEX_COORDS)

  /** Create the OES texture object the SurfaceTexture will be bound to. */
  fun createOesTexture(): Int {
    val ids = IntArray(1)
    GLES20.glGenTextures(1, ids, 0)
    val texId = ids[0]
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId)
    GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
    GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
    GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, 0)
    return texId
  }

  /**
   * Draw the current SurfaceTexture frame. [posMatrix] scales the full-screen
   * quad (for letterbox fit); the cleared black shows through as bars. [texMatrix]
   * transforms the sampled UVs (SurfaceTexture crop/flip + display rotation).
   */
  fun draw(oesTexId: Int, posMatrix: FloatArray, texMatrix: FloatArray) {
    GLES20.glClearColor(0f, 0f, 0f, 1f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
    GLES20.glUseProgram(program)

    GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
    GLES20.glUniform1i(uTextureLoc, 0)
    GLES20.glUniformMatrix4fv(uPosMatrixLoc, 1, false, posMatrix, 0)
    GLES20.glUniformMatrix4fv(uTexMatrixLoc, 1, false, texMatrix, 0)

    GLES20.glEnableVertexAttribArray(aPositionLoc)
    GLES20.glVertexAttribPointer(aPositionLoc, 2, GLES20.GL_FLOAT, false, 0, vertexBuffer)
    GLES20.glEnableVertexAttribArray(aTexCoordLoc)
    GLES20.glVertexAttribPointer(aTexCoordLoc, 2, GLES20.GL_FLOAT, false, 0, texBuffer)

    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)

    GLES20.glDisableVertexAttribArray(aPositionLoc)
    GLES20.glDisableVertexAttribArray(aTexCoordLoc)
    GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, 0)
    GLES20.glUseProgram(0)
  }

  fun releaseTexture(texId: Int) {
    GLES20.glDeleteTextures(1, intArrayOf(texId), 0)
  }

  fun release() {
    GLES20.glDeleteProgram(program)
  }

  companion object {
    // Full-screen quad (clip space) + base UVs (0..1). UVs are transformed by
    // uTexMatrix in the vertex shader, so they stay the plain unit square here.
    private val QUAD_COORDS = floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)
    private val TEX_COORDS = floatArrayOf(0f, 0f, 1f, 0f, 0f, 1f, 1f, 1f)

    private const val VERTEX_SHADER =
      "uniform mat4 uPosMatrix;\n" +
        "uniform mat4 uTexMatrix;\n" +
        "attribute vec4 aPosition;\n" +
        "attribute vec4 aTexCoord;\n" +
        "varying vec2 vTexCoord;\n" +
        "void main() {\n" +
        "  gl_Position = uPosMatrix * aPosition;\n" +
        "  vTexCoord = (uTexMatrix * aTexCoord).xy;\n" +
        "}\n"

    private const val FRAGMENT_SHADER =
      "#extension GL_OES_EGL_image_external : require\n" +
        "precision mediump float;\n" +
        "varying vec2 vTexCoord;\n" +
        "uniform samplerExternalOES uTexture;\n" +
        "void main() {\n" +
        "  gl_FragColor = texture2D(uTexture, vTexCoord);\n" +
        "}\n"

    private fun floatBuffer(data: FloatArray): FloatBuffer {
      val fb = ByteBuffer.allocateDirect(data.size * 4)
        .order(ByteOrder.nativeOrder())
        .asFloatBuffer()
      fb.put(data)
      fb.position(0)
      return fb
    }

    private fun buildProgram(vsSource: String, fsSource: String): Int {
      val vs = compileShader(GLES20.GL_VERTEX_SHADER, vsSource)
      val fs = compileShader(GLES20.GL_FRAGMENT_SHADER, fsSource)
      val program = GLES20.glCreateProgram()
      GLES20.glAttachShader(program, vs)
      GLES20.glAttachShader(program, fs)
      GLES20.glLinkProgram(program)
      val status = IntArray(1)
      GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, status, 0)
      if (status[0] != GLES20.GL_TRUE) {
        val log = GLES20.glGetProgramInfoLog(program)
        GLES20.glDeleteProgram(program)
        throw RuntimeException("Could not link OES GL program: $log")
      }
      GLES20.glDeleteShader(vs)
      GLES20.glDeleteShader(fs)
      return program
    }

    private fun compileShader(type: Int, source: String): Int {
      val shader = GLES20.glCreateShader(type)
      GLES20.glShaderSource(shader, source)
      GLES20.glCompileShader(shader)
      val status = IntArray(1)
      GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, status, 0)
      if (status[0] == 0) {
        val log = GLES20.glGetShaderInfoLog(shader)
        GLES20.glDeleteShader(shader)
        throw RuntimeException("Could not compile OES shader ($type): $log")
      }
      return shader
    }
  }
}
