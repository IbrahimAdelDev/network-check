package app.networkcheck.monitor

import android.content.Context
import java.io.File
import java.io.RandomAccessFile

/**
 * Plain text log that the service writes and the app collects when it opens.
 * One line per measurement: time,ping,link,cause,network. The network comes last because its name may hold commas.
 */
object SampleLog {
  private const val MAX_BYTES = 8L * 1024 * 1024

  private fun file(context: Context) = File(context.filesDir, "netcheck-samples.log")

  @Synchronized
  fun append(context: Context, time: Long, ping: Double, link: Int, cause: Int, net: String) {
    try {
      val log = file(context)
      if (log.length() > MAX_BYTES) keepNewestHalf(log)
      log.appendText("$time,$ping,$link,$cause,$net\n")
    } catch (e: Exception) {
      // A full disk must not stop the monitoring itself.
    }
  }

  @Synchronized
  fun drain(context: Context): String =
    try {
      val log = file(context)
      if (!log.exists()) {
        ""
      } else {
        val text = log.readText()
        log.delete()
        text
      }
    } catch (e: Exception) {
      ""
    }

  private fun keepNewestHalf(log: File) {
    val half = ByteArray((MAX_BYTES / 2).toInt())
    RandomAccessFile(log, "r").use {
      it.seek(it.length() - half.size)
      it.readFully(half)
    }
    val firstLine = half.indexOf('\n'.code.toByte()) + 1
    log.writeBytes(half.copyOfRange(firstLine, half.size))
  }
}
