import Capacitor
import Network
import UIKit

/// Talks to the desktop app over the home network (see src/desk.ts).
@objc(DesktopPlugin)
final class DesktopPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DesktopPlugin"
    let jsName = "Desktop"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "reach", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "exchange", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "find", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hangUp", returnType: CAPPluginReturnPromise)
    ]

    /// One thing at a time.
    private let line = DispatchQueue(label: "apprentice.desktop")
    private let lock = NSLock()
    private var wire: Wire?

    @objc func reach(_ call: CAPPluginCall) {
        let hosts = call.getArray("hosts", String.self) ?? []
        let port = UInt16(clamping: call.getInt("port") ?? 0)
        line.async {
            self.hangUp()
            do {
                do {
                    self.wire = try Wire.reach(hosts, port)
                } catch {
                    // The first time, iOS asks whether the app may use the network. Once that is answered, try again.
                    guard self.waitForAnswer() else { throw error }
                    self.wire = try Wire.reach(hosts, port)
                }
                call.resolve(["hello": self.wire!.hello.base64EncodedString()])
            } catch {
                call.reject("The desktop could not be reached.", nil, error)
            }
        }
    }

    @objc func exchange(_ call: CAPPluginCall) {
        let message = Data(base64Encoded: call.getString("data") ?? "")
        line.async {
            defer { self.hangUp() }
            do {
                guard let wire = self.wire, let message else { throw Wire.Problem.closed }
                call.resolve(["data": try wire.exchange(message).base64EncodedString()])
            } catch {
                call.reject("The desktop stopped answering.", nil, error)
            }
        }
    }

    /// Computers on this network that are waiting for a phone.
    @objc func find(_ call: CAPPluginCall) {
        let port = UInt16(clamping: call.getInt("port") ?? 0)
        line.async {
            var hosts = Finder.find(port)
            // The first time, iOS asks whether the app may use the network. Once that is answered, look again.
            if hosts.isEmpty && self.waitForAnswer() { hosts = Finder.find(port) }
            call.resolve(["hosts": hosts])
        }
    }

    /// Gives up on an answer that is still being waited for.
    @objc func hangUp(_ call: CAPPluginCall) {
        lock.lock()
        let open = wire
        lock.unlock()
        open?.close()
        call.resolve()
    }

    private func hangUp() {
        wire?.close()
        lock.lock()
        wire = nil
        lock.unlock()
    }

    /// True when a question from iOS was on the screen, and has been answered.
    private func waitForAnswer() -> Bool {
        let asking = { DispatchQueue.main.sync { UIApplication.shared.applicationState == .inactive } }
        guard asking() else { return false }
        for _ in 0..<120 where asking() { Thread.sleep(forTimeInterval: 0.5) }
        return !asking()
    }
}

/// Finds the desktop by knocking on its port at every address of the home network at once.
/// Unlike a broadcast, this needs no special leave from Apple.
private enum Finder {
    static func find(_ port: UInt16) -> [String] {
        guard let mine = homeAddress(), let door = NWEndpoint.Port(rawValue: port) else { return [] }
        let network = mine.split(separator: ".").prefix(3).joined(separator: ".")
        let queue = DispatchQueue(label: "apprentice.finder")
        let answered = DispatchSemaphore(value: 0)
        var found: [String] = []
        let knocks = (1...254).map { last -> NWConnection in
            let host = "\(network).\(last)"
            let knock = NWConnection(host: NWEndpoint.Host(host), port: door, using: .tcp)
            knock.stateUpdateHandler = { state in
                guard case .ready = state else { return }
                found.append(host)
                answered.signal()
            }
            knock.start(queue: queue)
            return knock
        }
        // Once one has answered, the others get a moment longer.
        if answered.wait(timeout: .now() + 2.5) == .success { Thread.sleep(forTimeInterval: 0.4) }
        return queue.sync {
            knocks.forEach { $0.stateUpdateHandler = nil; $0.cancel() }
            return found
        }
    }

    /// The phone's own address on Wi-Fi.
    private static func homeAddress() -> String? {
        var first: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&first) == 0 else { return nil }
        defer { freeifaddrs(first) }
        var next = first
        while let face = next?.pointee {
            next = face.ifa_next
            guard let address = face.ifa_addr, address.pointee.sa_family == UInt8(AF_INET), String(cString: face.ifa_name) == "en0" else { continue }
            var text = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            guard getnameinfo(address, socklen_t(address.pointee.sa_len), &text, socklen_t(text.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
            return String(cString: text)
        }
        return nil
    }
}

/// One conversation with the desktop. It carries bytes that the page has already locked.
private final class Wire {
    enum Problem: Error { case closed, late, tooLarge }

    private static let helloSize = 16
    private static let most = 256 * 1024 * 1024
    private static let queue = DispatchQueue(label: "apprentice.wire")

    let hello: Data
    private let connection: NWConnection

    /// Tries each of the desktop's addresses, since a computer often has several and only one is on this Wi-Fi.
    static func reach(_ hosts: [String], _ port: UInt16) throws -> Wire {
        var last: Error = Problem.closed
        for host in hosts {
            do {
                return try Wire(host, port)
            } catch {
                last = error
            }
        }
        throw last
    }

    private init(_ host: String, _ port: UInt16) throws {
        let connection = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port) ?? .any, using: .tcp)
        do {
            try Wire.wait(2.5) { (done: @escaping (Result<Void, Error>) -> Void) in
                connection.stateUpdateHandler = { state in
                    switch state {
                    case .ready: done(.success(()))
                    case .failed(let error): done(.failure(error))
                    case .cancelled: done(.failure(Problem.closed))
                    default: break
                    }
                }
                connection.start(queue: Wire.queue)
            }
            hello = try Wire.read(connection, Wire.helloSize, within: 5)
        } catch {
            connection.cancel()
            throw error
        }
        self.connection = connection
    }

    func exchange(_ message: Data) throws -> Data {
        var size = UInt32(message.count).bigEndian
        let framed = Data(bytes: &size, count: 4) + message
        // The desktop may take a while over a whole book.
        try Wire.wait(90) { (done: @escaping (Result<Void, Error>) -> Void) in
            self.connection.send(content: framed, completion: .contentProcessed { error in
                if let error { done(.failure(error)) } else { done(.success(())) }
            })
        }
        let length = try Wire.read(connection, 4, within: 90).reduce(0) { $0 << 8 | Int($1) }
        guard length <= Wire.most else { throw Problem.tooLarge }
        return try Wire.read(connection, length, within: 90)
    }

    func close() {
        connection.cancel()
    }

    /// The time allowed starts over with every piece that arrives.
    private static func read(_ connection: NWConnection, _ count: Int, within seconds: Double) throws -> Data {
        var found = Data()
        while found.count < count {
            let left = count - found.count
            found += try wait(seconds) { (done: @escaping (Result<Data, Error>) -> Void) in
                connection.receive(minimumIncompleteLength: 1, maximumLength: min(left, 1 << 20)) { data, _, _, error in
                    if let data, !data.isEmpty { done(.success(data)) } else { done(.failure(error ?? Problem.closed)) }
                }
            }
        }
        return found
    }

    /// Runs something that answers later, and waits for its first answer.
    private static func wait<T>(_ seconds: Double, _ start: (@escaping (Result<T, Error>) -> Void) -> Void) throws -> T {
        let answered = DispatchSemaphore(value: 0)
        let lock = NSLock()
        var answer: Result<T, Error>?
        start { result in
            lock.lock()
            defer { lock.unlock() }
            guard answer == nil else { return }
            answer = result
            answered.signal()
        }
        _ = answered.wait(timeout: .now() + seconds)
        lock.lock()
        defer { lock.unlock() }
        guard let answer else { throw Problem.late }
        return try answer.get()
    }
}
