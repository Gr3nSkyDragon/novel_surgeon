import SwiftUI
import Capacitor

/// The page, with the app's own plugins. MainActivity.java is the same thing on Android.
final class ApprenticeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SpeechPlugin())
        bridge?.registerPluginInstance(ReaderPlugin())
        bridge?.registerPluginInstance(DesktopPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ApprenticeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
