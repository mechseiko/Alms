package expo.modules.almocr

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.InputStream

class AlmsOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AlmsOcr")

    AsyncFunction("recognize") { uri: String ->
      try {
        val context = appContext.reactContext
          ?: throw Exception("The Android context is unavailable.")

        val parsed = Uri.parse(uri)
        val stream: InputStream = try {
          if (parsed.scheme == "content") {
            context.contentResolver.openInputStream(parsed)
              ?: throw Exception("Could not open $uri")
          } else {
            FileInputStream(File(parsed.path ?: throw Exception("Invalid path: $uri")))
          }
        } catch (error: Exception) {
          throw Exception("Could not open the status file: ${error.message}")
        }

        val bitmap: Bitmap? = stream.use { BitmapFactory.decodeStream(it) }
        if (bitmap == null) {
          throw Exception("Could not decode an image from this status.")
        }

        val prepared = scaleDown(bitmap, MAX_SIDE)
        val image = InputImage.fromBitmap(prepared, 0)
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

        val result = Tasks.await(recognizer.process(image))
          ?: throw Exception("Text recognition returned no result.")

        result.text ?: ""
      } catch (error: Throwable) {
        val frames = error.stackTrace.take(3).joinToString(" | ") {
          "${it.className}.${it.methodName}(${it.fileName}:${it.lineNumber})"
        }
        throw Exception(
          "OCR ${error.javaClass.simpleName}: ${error.message} @ $frames"
        )
      }
    }

    AsyncFunction("getInstallSource") {
      val context = appContext.reactContext
      if (context == null) {
        ""
      } else {
        try {
          val pm = context.packageManager
          val pkg = context.packageName
          if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            pm.getInstallSourceInfo(pkg).installingPackageName ?: ""
          } else {
            pm.getInstallerPackageName(pkg) ?: ""
          }
        } catch (error: Throwable) {
          ""
        }
      }
    }
  }

  private fun scaleDown(bitmap: Bitmap, maxSide: Int): Bitmap {
    val width = bitmap.width
    val height = bitmap.height
    val largest = maxOf(width, height)
    if (largest <= maxSide || largest == 0) {
      return bitmap
    }
    val ratio = maxSide.toFloat() / largest
    return Bitmap.createScaledBitmap(
      bitmap,
      maxOf(1, (width * ratio).toInt()),
      maxOf(1, (height * ratio).toInt()),
      true
    )
  }

  private companion object {
    const val MAX_SIDE = 2048
  }
}
