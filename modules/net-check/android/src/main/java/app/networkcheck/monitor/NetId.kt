package app.networkcheck.monitor

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Build
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import java.net.InetAddress

/**
 * Names the network a measurement belongs to:
 * "w:Home" Wi-Fi by name, "g:192.168.1.1" Wi-Fi by router when the name is hidden,
 * "c:Vodafone" mobile data, "e:" cable, "v:" VPN.
 */
object NetId {
  fun canReadWifi(context: Context): Boolean =
    context.checkPermission(
      Manifest.permission.ACCESS_FINE_LOCATION, android.os.Process.myPid(), android.os.Process.myUid()
    ) == PackageManager.PERMISSION_GRANTED

  fun of(context: Context, link: Int, gateway: InetAddress?): String =
    when (link) {
      Link.WIFI -> wifi(context, gateway?.hostAddress ?: "")
      Link.CELLULAR -> "c:" + clean(operator(context))
      Link.ETHERNET -> "e:"
      Link.VPN -> "v:"
      else -> ""
    }

  /** The company behind the SIM that carries the data, which may not be the SIM used for calls. */
  private fun operator(context: Context): String =
    try {
      val phone = dataSim(context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager)
      val code = phone.simOperator ?: ""
      val known = context.getSharedPreferences("netcheck-sims", Context.MODE_PRIVATE)
      // The first name seen stays, because without coverage the phone reports none, and one line
      // would then be recorded as two networks.
      known.getString(code, null) ?: run {
        val name = clean(phone.networkOperatorName ?: "")
        val home = code.isNotEmpty() && phone.networkOperator == code
        if (name.isNotEmpty() && home) {
          known.edit().putString(code, name).apply()
          name
        } else {
          clean(phone.simOperatorName ?: "").ifEmpty { name }
        }
      }
    } catch (e: Exception) {
      ""
    }

  private fun dataSim(phone: TelephonyManager): TelephonyManager {
    val none = SubscriptionManager.INVALID_SUBSCRIPTION_ID
    // The active one differs from the chosen one while the phone switches data by itself.
    val active = if (Build.VERSION.SDK_INT >= 30) SubscriptionManager.getActiveDataSubscriptionId() else none
    val id = if (active != none) active else SubscriptionManager.getDefaultDataSubscriptionId()
    return if (id != none) phone.createForSubscriptionId(id) else phone
  }

  private fun wifi(context: Context, router: String): String {
    val known = context.getSharedPreferences("netcheck-wifi", Context.MODE_PRIVATE)
    val seen = known.getStringSet(router, null) ?: emptySet<String>()
    val name = wifiName(context)
    if (name != null) {
      if (name !in seen) known.edit().putStringSet(router, seen + name).apply()
      return "w:$name"
    }
    // Hidden, as after a reboot. A router address that only ever had one name still tells it.
    return if (seen.size == 1) "w:" + seen.first() else "g:$router"
  }

  @Suppress("DEPRECATION")
  private fun wifiName(context: Context): String? {
    if (!canReadWifi(context)) return null
    return try {
      val manager =
        context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
      val name = clean(manager.connectionInfo?.ssid ?: "").removeSurrounding("\"")
      if (name.isEmpty() || name == "<unknown ssid>") null else name
    } catch (e: Exception) {
      null
    }
  }

  private fun clean(text: String) = text.replace(Regex("[\\r\\n]"), " ").trim()
}
