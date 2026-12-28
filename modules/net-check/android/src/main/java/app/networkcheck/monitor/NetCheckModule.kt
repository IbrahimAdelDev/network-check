package app.networkcheck.monitor

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class NetCheckModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val pool = Executors.newCachedThreadPool()

  override fun definition() = ModuleDefinition {
    Name("NetCheck")

    AsyncFunction("tcpPing") { host: String, port: Int, timeoutMs: Int, promise: Promise ->
      pool.execute { promise.resolve(Prober.tcpPing(host, port, timeoutMs)) }
    }

    AsyncFunction("gatewayPing") { timeoutMs: Int, promise: Promise ->
      val app = context
      pool.execute { promise.resolve(Prober.gatewayPing(Prober.netInfo(app), timeoutMs)) }
    }

    AsyncFunction("dnsPing") { timeoutMs: Int, promise: Promise ->
      val app = context
      pool.execute { promise.resolve(Prober.dnsPing(Prober.netInfo(app), timeoutMs)) }
    }

    Function("netInfo") {
      val info = Prober.netInfo(context)
      mapOf(
        "link" to info.link,
        "gateway" to (info.gateway?.hostAddress ?: ""),
        "net" to info.id
      )
    }

    Function("configure") { host: String, intervalMs: Int, alerts: Boolean, pingLimit: Int, autoStart: Boolean ->
      MonitorService.configure(context, host, intervalMs, alerts, pingLimit, autoStart)
    }

    Function("startMonitor") { MonitorService.start(context) }

    Function("stopMonitor") { MonitorService.stop(context) }

    Function("isMonitoring") { MonitorService.isRunning }

    // Bytes received and sent by the whole phone since it was switched on.
    Function("traffic") { Traffic.totals() }

    Function("canReadWifi") { NetId.canReadWifi(context) }

    Function("pinWidget") { StatusWidget.pin(context) }

    Function("drain") { SampleLog.drain(context) }

    OnDestroy { pool.shutdown() }
  }
}
