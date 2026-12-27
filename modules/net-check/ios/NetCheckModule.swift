import ExpoModulesCore
import Network

/// iOS does not let an app measure in the background without end, so this module only offers the
/// probes. The measuring loop runs in src/core/store.ts while the app is open.
public class NetCheckModule: Module {
  private let monitor = NWPathMonitor()
  private let queue = DispatchQueue(label: "netcheck.path")

  public func definition() -> ModuleDefinition {
    Name("NetCheck")

    OnCreate {
      self.monitor.start(queue: self.queue)
    }

    OnDestroy {
      self.monitor.cancel()
    }

    AsyncFunction("tcpPing") { (host: String, port: Int, timeoutMs: Int, promise: Promise) in
      TcpProbe(host: NWEndpoint.Host(host), port: port, timeoutMs: timeoutMs) { ms in
        promise.resolve(ms)
      }.start()
    }

    AsyncFunction("gatewayPing") { (timeoutMs: Int, promise: Promise) in
      guard let host = self.gateway() else {
        promise.resolve(-1.0)
        return
      }
      TcpProbe(host: host, port: 53, timeoutMs: timeoutMs) { first in
        if first >= 0 {
          promise.resolve(first)
          return
        }
        TcpProbe(host: host, port: 80, timeoutMs: timeoutMs) { second in
          promise.resolve(second)
        }.start()
      }.start()
    }

    AsyncFunction("dnsPing") { (_: Int, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        var result: UnsafeMutablePointer<addrinfo>?
        let start = DispatchTime.now()
        let code = getaddrinfo("www.google.com", nil, nil, &result)
        let ms = elapsed(since: start)
        if let result = result {
          freeaddrinfo(result)
        }
        promise.resolve(code == 0 ? ms : -1.0)
      }
    }

    Function("netInfo") { () -> [String: Any] in
      let path = self.monitor.currentPath
      var link = 0
      if path.status == .satisfied {
        if path.usesInterfaceType(.wifi) {
          link = 1
        } else if path.usesInterfaceType(.cellular) {
          link = 2
        } else if path.usesInterfaceType(.wiredEthernet) {
          link = 3
        } else {
          link = 4
        }
      }
      return ["link": link, "gateway": self.gateway().map { "\($0)" } ?? ""]
    }
  }

  private func gateway() -> NWEndpoint.Host? {
    let path = monitor.currentPath
    guard path.usesInterfaceType(.wifi) || path.usesInterfaceType(.wiredEthernet) else {
      return nil
    }
    for endpoint in path.gateways {
      if case let .hostPort(host, _) = endpoint {
        return host
      }
    }
    return nil
  }
}

private func elapsed(since start: DispatchTime) -> Double {
  let ns = DispatchTime.now().uptimeNanoseconds - start.uptimeNanoseconds
  return (Double(ns) / 100_000).rounded() / 10
}

/// Times one TCP handshake: a single round trip.
private final class TcpProbe {
  private let connection: NWConnection
  private let timeoutMs: Int
  private let queue = DispatchQueue(label: "netcheck.probe")
  private var completion: ((Double) -> Void)?

  init(host: NWEndpoint.Host, port: Int, timeoutMs: Int, completion: @escaping (Double) -> Void) {
    self.connection = NWConnection(
      host: host,
      port: NWEndpoint.Port(rawValue: UInt16(clamping: port)) ?? 443,
      using: .tcp
    )
    self.timeoutMs = timeoutMs
    self.completion = completion
  }

  func start() {
    let begin = DispatchTime.now()
    // The handler holds self until finish() clears it.
    connection.stateUpdateHandler = { state in
      switch state {
      case .ready:
        self.finish(elapsed(since: begin))
      case .waiting(let error), .failed(let error):
        if case .posix(let code) = error, code == .ECONNREFUSED {
          self.finish(elapsed(since: begin))
        } else {
          self.finish(-1)
        }
      default:
        break
      }
    }
    connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) {
      self.finish(-1)
    }
  }

  private func finish(_ ms: Double) {
    guard let done = completion else { return }
    completion = nil
    connection.stateUpdateHandler = nil
    connection.cancel()
    done(ms)
  }
}
