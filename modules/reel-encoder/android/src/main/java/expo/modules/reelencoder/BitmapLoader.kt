package expo.modules.reelencoder

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import java.io.InputStream

/**
 * Loads a photo (file:// or content:// uri), applies EXIF orientation, and
 * returns a new bitmap cover-cropped to exactly targetW x targetH.
 */
object BitmapLoader {
  fun loadCoverCropped(context: Context, uri: String, targetW: Int, targetH: Int): Bitmap {
    val parsed = Uri.parse(uri)

    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    openStream(context, parsed).use { BitmapFactory.decodeStream(it, null, bounds) }

    val decodeOpts = BitmapFactory.Options().apply {
      inSampleSize = calcInSampleSize(bounds.outWidth, bounds.outHeight, targetW, targetH)
    }
    val decoded = openStream(context, parsed).use { BitmapFactory.decodeStream(it, null, decodeOpts) }
      ?: throw RuntimeException("Failed to decode image: $uri")

    val oriented = applyExifOrientation(context, parsed, decoded)
    val cropped = coverCrop(oriented, targetW, targetH)
    if (cropped !== oriented) oriented.recycle()
    return cropped
  }

  private fun openStream(context: Context, uri: Uri): InputStream =
    context.contentResolver.openInputStream(uri) ?: throw RuntimeException("Cannot open $uri")

  private fun calcInSampleSize(w: Int, h: Int, reqW: Int, reqH: Int): Int {
    if (w <= 0 || h <= 0) return 1
    var inSample = 1
    val halfW = w / 2
    val halfH = h / 2
    while (halfW / inSample >= reqW && halfH / inSample >= reqH) {
      inSample *= 2
    }
    return inSample
  }

  private fun applyExifOrientation(context: Context, uri: Uri, bitmap: Bitmap): Bitmap {
    val orientation = try {
      openStream(context, uri).use { stream ->
        ExifInterface(stream).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL,
        )
      }
    } catch (_: Exception) {
      ExifInterface.ORIENTATION_NORMAL
    }

    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
      else -> return bitmap
    }
    val rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    if (rotated !== bitmap) bitmap.recycle()
    return rotated
  }

  private fun coverCrop(src: Bitmap, targetW: Int, targetH: Int): Bitmap {
    val out = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawColor(Color.BLACK)

    val scale = Math.max(targetW.toFloat() / src.width, targetH.toFloat() / src.height)
    val dx = (targetW - src.width * scale) / 2f
    val dy = (targetH - src.height * scale) / 2f
    val matrix = Matrix().apply {
      postScale(scale, scale)
      postTranslate(dx, dy)
    }
    val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    canvas.drawBitmap(src, matrix, paint)
    return out
  }
}
