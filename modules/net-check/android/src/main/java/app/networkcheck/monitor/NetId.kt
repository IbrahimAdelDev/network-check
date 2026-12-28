package app.networkcheck.monitor

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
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

  private fun operator(context: Context): String =
    try {
      (context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager).networkOperatorName ?: ""
    } catch (e: Exception) {
      ""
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
