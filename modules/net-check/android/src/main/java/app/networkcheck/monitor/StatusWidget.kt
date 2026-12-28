package app.networkcheck.monitor

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.view.View
import android.widget.RemoteViews

/** Home screen widget: state of the line, ping, and current speed. */
class StatusWidget : AppWidgetProvider() {
  data class Status(
    val ping: Double,
    val offline: Boolean,
    val noNetwork: Boolean,
    val down: Double,
    val up: Double
  )

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    manager.updateAppWidget(ids, views(context, if (MonitorService.isRunning) last else null))
  }

  companion object {
    @Volatile
    private var last: Status? = null

    fun refresh(context: Context, status: Status?) {
      last = status
      try {
        val manager = AppWidgetManager.getInstance(context) ?: return
        val ids = manager.getAppWidgetIds(ComponentName(context, StatusWidget::class.java))
        if (ids.isNotEmpty()) manager.updateAppWidget(ids, views(context, status))
      } catch (e: Exception) {
        // A launcher problem must not stop the monitoring.
      }
    }

    /** Asks the launcher to add the widget. False when it cannot be asked. */
    fun pin(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < 26) return false
      val manager = AppWidgetManager.getInstance(context) ?: return false
      if (!manager.isRequestPinAppWidgetSupported) return false
      return manager.requestPinAppWidget(ComponentName(context, StatusWidget::class.java), null, null)
    }

    private fun views(context: Context, s: Status?): RemoteViews {
      val v = RemoteViews(context.packageName, R.layout.nc_widget)
      val online = s != null && !s.offline
      v.setTextViewText(
        R.id.nc_state,
        when {
          s == null -> "المراقبة متوقفة"
          s.offline && s.noNetwork -> "مفيش شبكة"
          s.offline -> "النت قاطع"
          s.ping > 250 -> "الخط ضعيف"
          s.ping > 100 -> "الخط بطيء"
          else -> "الخط تمام"
        }
      )
      v.setImageViewResource(
        R.id.nc_dot,
        when {
          s == null -> R.drawable.nc_dot_idle
          s.offline || s.ping > 250 -> R.drawable.nc_dot_bad
          s.ping > 100 -> R.drawable.nc_dot_fair
          else -> R.drawable.nc_dot_good
        }
      )
      v.setTextViewText(R.id.nc_ping, if (online && s!!.ping >= 0) "${Math.round(s.ping)}" else "–")
      v.setTextViewText(R.id.nc_down, if (online) Traffic.text(s!!.down) else "–")
      v.setTextViewText(R.id.nc_up, if (online) Traffic.text(s!!.up) else "–")
      v.setViewVisibility(R.id.nc_unit, if (online) View.VISIBLE else View.GONE)
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        v.setOnClickPendingIntent(
          R.id.nc_root, PendingIntent.getActivity(context, 2, it, PendingIntent.FLAG_IMMUTABLE)
        )
      }
      return v
    }
  }
}
