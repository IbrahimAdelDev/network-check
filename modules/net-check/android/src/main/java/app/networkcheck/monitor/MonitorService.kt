package app.networkcheck.monitor

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Keeps measuring while the app is closed. Started and stopped only by the user. */
class MonitorService : Service() {
  private var worker: Thread? = null
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      shutDown()
      return START_NOT_STICKY
    }
    try {
      createChannels()
      ServiceCompat.startForeground(
        this, ID_STATUS, statusNotification("بدأنا القياس"), TYPE_SPECIAL_USE
      )
    } catch (e: Exception) {
      // Android can refuse a restart from the background. The app offers to start it again.
      shutDown()
      return START_NOT_STICKY
    }
    if (worker == null) {
      isRunning = true
      acquireWakeLock()
      worker = Thread({ loop() }, "netcheck-monitor").also { it.start() }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    release()
    super.onDestroy()
  }

  private fun shutDown() {
    release()
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun release() {
    isRunning = false
    worker?.interrupt()
    worker = null
    try {
      wakeLock?.let { if (it.isHeld) it.release() }
    } catch (e: Exception) {
    }
    wakeLock = null
  }

  private fun acquireWakeLock() {
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NetworkCheck:monitor").also {
      it.setReferenceCounted(false)
      it.acquire()
    }
  }

  private fun loop() {
    val me = Thread.currentThread()
    var gatewayAnswers = false
    var count = 0
    var failures = 0
    var offlineSince = 0L
    var alerted = false

    while (isRunning && !me.isInterrupted) {
      val config = prefs(this)
      val interval = config.getInt("interval", 5000).coerceAtLeast(1000)
      val host = config.getString("host", null) ?: "1.1.1.1"
      val backup = if (host == "8.8.8.8") "1.1.1.1" else "8.8.8.8"
      val time = System.currentTimeMillis()
      val info = Prober.netInfo(this)

      // Learn whether this router answers at all, so that silence later means something.
      if (count % 60 == 0) gatewayAnswers = Prober.gatewayPing(info, 700) >= 0
      count++

      var cause = Cause.ONLINE
      val ping = if (info.link == Link.NONE) -1.0 else Prober.tcpPing(host, 443, TIMEOUT)
      if (ping < 0) {
        cause = when {
          info.link == Link.NONE -> Cause.NO_NETWORK
          // One lost packet is not an outage: the internet still answers elsewhere.
          Prober.tcpPing(backup, 443, TIMEOUT) >= 0 -> Cause.ONLINE
          info.link != Link.WIFI && info.link != Link.ETHERNET -> Cause.UNKNOWN
          Prober.gatewayPing(info, 700) >= 0 -> Cause.ISP
          gatewayAnswers -> Cause.ROUTER
          else -> Cause.UNKNOWN
        }
      }
      if (!isRunning || me.isInterrupted) return
      SampleLog.append(this, time, ping, info.link, cause)

      if (cause == Cause.ONLINE) {
        if (alerted) {
          alert("النت رجع", "كان قاطع ${duration(time - offlineSince)}")
          alerted = false
        }
        failures = 0
        notifySafely(
          ID_STATUS,
          statusNotification(if (ping >= 0) "متصل · Ping ${Math.round(ping)} ms" else "متصل · فيه حزمة ضاعت")
        )
      } else {
        if (failures == 0) offlineSince = time
        failures++
        if (failures == 2) {
          notifySafely(ID_STATUS, statusNotification("النت قاطع"))
          if (config.getBoolean("alerts", true) && cause != Cause.NO_NETWORK) {
            alert("النت قطع", causeText(cause))
            alerted = true
          }
        }
      }

      try {
        Thread.sleep(if (failures in 1..10) 1000L else interval.toLong())
      } catch (e: InterruptedException) {
        return
      }
    }
  }

  private fun causeText(cause: Int) = when (cause) {
    Cause.ISP -> "الراوتر شغال، والمشكلة من شركة النت"
    Cause.ROUTER -> "الموبايل مش واصل للراوتر"
    else -> "مفيش رد من الإنترنت"
  }

  private fun duration(ms: Long): String {
    val s = ms / 1000
    return if (s < 60) "$s ث" else "${s / 60} د ${s % 60} ث"
  }

  private fun createChannels() {
    val manager = NotificationManagerCompat.from(this)
    manager.createNotificationChannel(
      NotificationChannelCompat.Builder(CH_STATUS, NotificationManagerCompat.IMPORTANCE_LOW)
        .setName("المراقبة المستمرة").setShowBadge(false).build()
    )
    manager.createNotificationChannel(
      NotificationChannelCompat.Builder(CH_ALERTS, NotificationManagerCompat.IMPORTANCE_HIGH)
        .setName("تنبيه انقطاع النت").build()
    )
  }

  private fun openApp(): PendingIntent? {
    val intent = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    return PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE)
  }

  private fun statusNotification(text: String): Notification {
    val stop = PendingIntent.getService(
      this, 1, Intent(this, MonitorService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Builder(this, CH_STATUS)
      .setSmallIcon(R.drawable.nc_pulse)
      .setContentTitle("Network Check")
      .setContentText(text)
      .setContentIntent(openApp())
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .addAction(0, "إيقاف المراقبة", stop)
      .build()
  }

  private fun alert(title: String, text: String) {
    notifySafely(
      ID_ALERT,
      NotificationCompat.Builder(this, CH_ALERTS)
        .setSmallIcon(R.drawable.nc_pulse)
        .setContentTitle(title)
        .setContentText(text)
        .setContentIntent(openApp())
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
    )
  }

  private fun notifySafely(id: Int, notification: Notification) {
    if (!isRunning) return
    try {
      NotificationManagerCompat.from(this).notify(id, notification)
    } catch (e: SecurityException) {
      // Notifications are not allowed. Measuring goes on without them.
    }
  }

  companion object {
    private const val ACTION_STOP = "app.networkcheck.monitor.STOP"
    private const val CH_STATUS = "status"
    private const val CH_ALERTS = "alerts"
    private const val ID_STATUS = 4101
    private const val ID_ALERT = 4102
    private const val TIMEOUT = 2000
    // ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    private const val TYPE_SPECIAL_USE = 1 shl 30

    @Volatile
    var isRunning = false
      private set

    fun prefs(context: Context) =
      context.getSharedPreferences("netcheck", Context.MODE_PRIVATE)

    fun configure(context: Context, host: String, interval: Int, alerts: Boolean) {
      prefs(context).edit()
        .putString("host", host)
        .putInt("interval", interval)
        .putBoolean("alerts", alerts)
        .apply()
    }

    fun start(context: Context) {
      ContextCompat.startForegroundService(context, Intent(context, MonitorService::class.java))
    }

    fun stop(context: Context) {
      isRunning = false
      context.stopService(Intent(context, MonitorService::class.java))
    }
  }
}
