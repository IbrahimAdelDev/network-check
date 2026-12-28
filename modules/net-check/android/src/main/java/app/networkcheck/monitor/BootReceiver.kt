package app.networkcheck.monitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Picks monitoring up again after a reboot or an app update, if it was on before. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    val prefs = MonitorService.prefs(context)
    if (!prefs.getBoolean("wanted", false) || !prefs.getBoolean("autoStart", true)) return
    try {
      MonitorService.start(context)
    } catch (e: Exception) {
      // Refused by the system. The app offers to start again when it opens.
    }
  }
}
