package com.gr3nskydragon.novelsurgeon.mobile;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** What src/voice/dictation.ts calls to have speech written down. */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    /** One phrase at a time, so words come back in the order they were said. */
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private Transcriber transcriber;

    private Transcriber ready() {
        if (transcriber == null) transcriber = new Transcriber(getContext().getAssets(), "speech");
        return transcriber;
    }

    @PluginMethod
    public void prepare(PluginCall call) {
        work.execute(() -> {
            try {
                ready();
                call.resolve();
            } catch (Throwable problem) {
                call.reject("The speech model could not start: " + problem.getMessage());
            }
        });
    }

    @PluginMethod
    public void transcribe(PluginCall call) {
        String pcm = call.getString("pcm");
        if (pcm == null) {
            call.reject("No sound was given.");
            return;
        }
        work.execute(() -> {
            try {
                JSObject reply = new JSObject();
                reply.put("text", ready().write(Base64.decode(pcm, Base64.DEFAULT)));
                call.resolve(reply);
            } catch (Throwable problem) {
                call.reject("Could not write that down: " + problem.getMessage());
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        work.shutdown();
    }
}
