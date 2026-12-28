package app.networkcheck.monitor

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.net.ConnectException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.util.Random

/** Kind of network the phone is using. Values are shared with src/core/types.ts. */
object Link {
  const val NONE = 0
  const val WIFI = 1
  const val CELLULAR = 2
  const val ETHERNET = 3
  const val VPN = 4
}

/** Where an outage happened. Values are shared with src/core/types.ts. */
object Cause {
  const val ONLINE = 0
  const val NO_NETWORK = 1
  const val ROUTER = 2
  const val ISP = 3
  const val UNKNOWN = 4
}

/** [id] tells networks apart in the record: see netName() in src/core/format.ts. */
data class NetInfo(
  val link: Int,
  val gateway: InetAddress?,
  val dns: List<InetAddress>,
  val id: String
)

object Prober {
  /**
   * Time of a TCP handshake in milliseconds, or -1 when nothing answered. Android apps have no
   * raw ICMP sockets, and a handshake is exactly one round trip, so it is an honest ping.
   */
  fun tcpPing(host: String, port: Int, timeoutMs: Int): Double =
    try {
      // Resolve first, so that DNS time is not counted as latency.
      tcpPing(InetAddress.getByName(host), port, timeoutMs)
    } catch (e: Exception) {
      -1.0
    }

  fun tcpPing(address: InetAddress, port: Int, timeoutMs: Int): Double {
    val socket = Socket()
    val start = System.nanoTime()
    return try {
      socket.connect(InetSocketAddress(address, port), timeoutMs)
      elapsed(start)
    } catch (e: ConnectException) {
      // A refused connection is still an answer from the other side: one full round trip.
      if (isRefused(e)) elapsed(start) else -1.0
    } catch (e: Exception) {
      -1.0
    } finally {
      try {
        socket.close()
      } catch (e: Exception) {
      }
    }
  }

  private fun isRefused(e: ConnectException): Boolean {
    val text = (e.message ?: "") + (e.cause?.message ?: "")
    return text.contains("refused", ignoreCase = true)
  }

  fun netInfo(context: Context): NetInfo {
    val none = NetInfo(Link.NONE, null, emptyList(), "")
    return try {
      val manager =
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val network = manager.activeNetwork ?: return none
      val caps = manager.getNetworkCapabilities(network) ?: return none
      val link = when {
        caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> Link.VPN
        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> Link.WIFI
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> Link.CELLULAR
        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> Link.ETHERNET
        else -> Link.NONE
      }
      val props = manager.getLinkProperties(network)
      val gateways = props?.routes
        ?.filter { it.isDefaultRoute }
        ?.mapNotNull { it.gateway }
        ?.filter { !it.isAnyLocalAddress }
        ?: emptyList()
      val gateway = gateways.firstOrNull { it is Inet4Address } ?: gateways.firstOrNull()
      NetInfo(link, gateway, props?.dnsServers ?: emptyList(), NetId.of(context, link, gateway))
    } catch (e: Exception) {
      none
    }
  }

  /** Round trip to the router. Home routers differ in which ports they answer on. */
  fun gatewayPing(info: NetInfo, timeoutMs: Int): Double {
    val gateway = info.gateway ?: return -1.0
    if (info.link != Link.WIFI && info.link != Link.ETHERNET) return -1.0
    for (port in intArrayOf(53, 80, 443)) {
      val ms = tcpPing(gateway, port, timeoutMs)
      if (ms >= 0) return ms
    }
    val start = System.nanoTime()
    return try {
      if (gateway.isReachable(timeoutMs)) elapsed(start) else -1.0
    } catch (e: Exception) {
      -1.0
    }
  }

  /** Asks the network's own DNS server a question it cannot have cached, and times the answer. */
  fun dnsPing(info: NetInfo, timeoutMs: Int): Double {
    for (server in info.dns.take(2)) {
      val ms = dnsQuery(server, timeoutMs)
      if (ms >= 0) return ms
    }
    return -1.0
  }

  private fun dnsQuery(server: InetAddress, timeoutMs: Int): Double {
    val random = Random()
    val id = random.nextInt(0xFFFF)
    val name = "nc" + random.nextInt(1_000_000) + ".google.com"
    val query = java.io.ByteArrayOutputStream()
    query.write(byteArrayOf((id shr 8).toByte(), id.toByte(), 1, 0, 0, 1, 0, 0, 0, 0, 0, 0))
    for (label in name.split(".")) {
      query.write(label.length)
      query.write(label.toByteArray(Charsets.US_ASCII))
    }
    query.write(byteArrayOf(0, 0, 1, 0, 1))
    val data = query.toByteArray()
    var socket: DatagramSocket? = null
    return try {
      socket = DatagramSocket()
      socket.soTimeout = timeoutMs
      val start = System.nanoTime()
      socket.send(DatagramPacket(data, data.size, server, 53))
      val reply = DatagramPacket(ByteArray(512), 512)
      socket.receive(reply)
      val sameId = reply.length > 2 && reply.data[0] == data[0] && reply.data[1] == data[1]
      if (sameId) elapsed(start) else -1.0
    } catch (e: Exception) {
      -1.0
    } finally {
      socket?.close()
    }
  }

  private fun elapsed(startNanos: Long): Double =
    Math.round((System.nanoTime() - startNanos) / 100_000.0) / 10.0
}
