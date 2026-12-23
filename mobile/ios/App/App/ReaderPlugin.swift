import AVFoundation
import Capacitor

/// What src/voice/reading.ts calls to read aloud. Every voice here is on the phone, so the words stay on it.
@objc(ReaderPlugin)
final class ReaderPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    let identifier = "ReaderPlugin"
    let jsName = "Reader"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "voices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    /// Everything here runs on the main thread, one thing at a time.
    private let voice = AVSpeechSynthesizer()
    private var speaking: (call: CAPPluginCall, words: AVSpeechUtterance)?

    override func load() {
        voice.delegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    }

    @objc private func interrupted(_ note: Notification) {
        guard let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, kind == AVAudioSession.InterruptionType.began.rawValue else { return }
        notifyListeners("interrupted", data: [:])
    }

    @objc func voices(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let list: [[String: Any]] = AVSpeechSynthesisVoice.speechVoices().map { ["id": $0.identifier, "lang": $0.language] }
            call.resolve(["voices": list])
        }
    }

    /// Answers when the words have been said, or were stopped.
    @objc func speak(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.hush()
            let words = AVSpeechUtterance(string: call.getString("text") ?? "")
            let chosen = call.getString("voice") ?? ""
            words.voice = (chosen.isEmpty ? nil : AVSpeechSynthesisVoice(identifier: chosen))
                ?? AVSpeechSynthesisVoice(language: AVSpeechSynthesisVoice.currentLanguageCode())
            words.rate = Self.rate(call.getFloat("speed") ?? 1)
            let sound = AVAudioSession.sharedInstance()
            try? sound.setCategory(.playback, mode: .spokenAudio)
            try? sound.setActive(true)
            self.speaking = (call, words)
            self.voice.speak(words)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.hush()
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            call.resolve()
        }
    }

    /// iOS counts speed from 0 to 1, with 0.5 as usual and the upper half much steeper.
    private static func rate(_ speed: Float) -> Float {
        let usual = AVSpeechUtteranceDefaultSpeechRate
        return speed <= 1 ? usual * speed : min(AVSpeechUtteranceMaximumSpeechRate, usual + (speed - 1) * 0.12)
    }

    /// Lets go of the line being said.
    private func hush() {
        let call = speaking?.call
        speaking = nil
        voice.stopSpeaking(at: .immediate)
        call?.resolve()
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard let now = self.speaking, now.words === utterance else { return }
            self.speaking = nil
            now.call.resolve()
        }
    }
}
