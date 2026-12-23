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
        CAPPluginMethod(name: "exchange", returnType: CAPPluginReturnPromise)
    ]

    /// One thing at a time.
    private let line = DispatchQueue(label: "apprentice.desktop")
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

    private func hangUp() {
        wire?.close()
        wire = nil
    }

    /// True when a question from iOS was on the screen, and has been answered.
    private func waitForAnswer() -> Bool {
        let asking = { DispatchQueue.main.sync { UIApplication.shared.applicationState == .inactive } }
        guard asking() else { return false }
        for _ in 0..<120 where asking() { Thread.sleep(forTimeInterval: 0.5) }
        return !asking()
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
