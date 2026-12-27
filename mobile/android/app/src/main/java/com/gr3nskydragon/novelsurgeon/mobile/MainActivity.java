package com.gr3nskydragon.novelsurgeon.mobile;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpeechPlugin.class);
        registerPlugin(ReaderPlugin.class);
        registerPlugin(DesktopPlugin.class);
        registerPlugin(PagesPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Back closes whatever is open on top, as Escape does. With nothing open, it leaves the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript(
                    "!window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))",
                    closed -> {
                        if (!"true".equals(closed)) moveTaskToBack(true);
                    }
                );
            }
        });
    }
}
