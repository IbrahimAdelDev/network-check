package app.networkcheck.monitor

import android.net.TrafficStats
import android.os.SystemClock
import java.util.Locale

/** What the whole phone is downloading and uploading right now, in bytes per second. */
class Traffic {
  data class Speed(val down: Double, val up: Double)

  private var last = totals()
  private var at = SystemClock.elapsedRealtime()

  fun read(): Speed {
    val now = totals()
    val time = SystemClock.elapsedRealtime()
    val seconds = (time - at) / 1000.0
    val speed =
      if (seconds <= 0) Speed(0.0, 0.0)
      else Speed(
        // The counters can start again when a network goes away.
        ((now[0] - last[0]) / seconds).coerceAtLeast(0.0),
        ((now[1] - last[1]) / seconds).coerceAtLeast(0.0)
      )
    last = now
    at = time
    return speed
  }

  companion object {
    fun totals(): List<Double> = listOf(
      TrafficStats.getTotalRxBytes().coerceAtLeast(0).toDouble(),
      TrafficStats.getTotalTxBytes().coerceAtLeast(0).toDouble()
    )

    fun text(bytesPerSecond: Double): String {
      val kb = bytesPerSecond / 1000
      return when {
        kb < 1000 -> "${Math.round(kb)} KB/s"
        else -> String.format(Locale.US, "%.1f MB/s", kb / 1000)
      }
    }
  }
}
