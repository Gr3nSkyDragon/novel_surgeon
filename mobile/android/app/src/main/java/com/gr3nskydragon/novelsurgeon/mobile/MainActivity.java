package com.gr3nskydragon.novelsurgeon.mobile;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** When the page was last started over. */
    private static long again = -60000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpeechPlugin.class);
        registerPlugin(ReaderPlugin.class);
        registerPlugin(DesktopPlugin.class);
        registerPlugin(PagesPlugin.class);
        // Short of memory, Android can end the page and leave the app standing with nothing in it. It starts over, from what was last saved.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView page, RenderProcessGoneDetail detail) {
                long now = SystemClock.elapsedRealtime();
                // Twice in a row, starting over is not helping.
                if (now - again < 10000) return false;
                again = now;
                getWindow().getDecorView().post(MainActivity.this::recreate);
                return true;
            }
        });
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
