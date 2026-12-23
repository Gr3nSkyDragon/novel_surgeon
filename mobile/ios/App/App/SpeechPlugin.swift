import AVFoundation
import Capacitor
import Speech

/// What src/voice/dictation.ts calls to have speech written down. It uses the iPhone's own recognizer, and only
/// the kind that runs on the phone: sound is never sent anywhere.
@objc(SpeechPlugin)
final class SpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SpeechPlugin"
    let jsName = "Speech"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "transcribe", returnType: CAPPluginReturnPromise)
    ]

    /// One phrase at a time, so words come back in the order they were said.
    private let work = DispatchQueue(label: "apprentice.speech")
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))

    @objc func prepare(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { answer in
            if answer != .authorized {
                call.reject("Allow speech recognition for Apprentice in the phone's settings.")
            } else if self.recognizer?.supportsOnDeviceRecognition != true {
                call.reject("This phone can't write down speech by itself. Try the keyboard's microphone.")
            } else {
                call.resolve()
            }
        }
    }

    /// One phrase of 16-bit little-endian mono sound.
    @objc func transcribe(_ call: CAPPluginCall) {
        guard let pcm = Data(base64Encoded: call.getString("pcm") ?? ""), !pcm.isEmpty else {
            call.reject("No sound was given.")
            return
        }
        work.async {
            do {
                call.resolve(["text": try self.write(pcm)])
            } catch {
                call.reject("Could not write that down: \(error.localizedDescription)", nil, error)
            }
        }
    }

    private func write(_ pcm: Data) throws -> String {
        guard let recognizer, recognizer.supportsOnDeviceRecognition,
              let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false),
              let sound = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(pcm.count / 2)),
              let samples = sound.floatChannelData?[0]
        else { return "" }
        let bytes = [UInt8](pcm)
        for at in 0..<(bytes.count / 2) {
            samples[at] = Float(Int16(bitPattern: UInt16(bytes[2 * at]) | UInt16(bytes[2 * at + 1]) << 8)) / 32768
        }
        sound.frameLength = sound.frameCapacity

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = false
        request.addsPunctuation = true
        request.append(sound)
        request.endAudio()

        let answered = DispatchSemaphore(value: 0)
        let lock = NSLock()
        var over = false
        var text = ""
        var problem: Error?
        let task = recognizer.recognitionTask(with: request) { result, error in
            lock.lock()
            defer { lock.unlock() }
            guard !over, error != nil || result?.isFinal == true else { return }
            over = true
            text = result?.bestTranscription.formattedString ?? ""
            problem = error
            answered.signal()
        }
        if answered.wait(timeout: .now() + 30) == .timedOut { task.cancel() }
        lock.lock()
        defer { lock.unlock() }
        over = true
        // iOS calls a phrase without words an error. It is only a cough, or a door.
        if let found = problem as NSError?, !(found.domain == "kAFAssistantErrorDomain" && found.code == 1110) { throw found }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
