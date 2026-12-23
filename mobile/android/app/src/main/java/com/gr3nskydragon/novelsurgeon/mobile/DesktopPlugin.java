package com.gr3nskydragon.novelsurgeon.mobile;

import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Talks to the desktop app over the home network (see src/desk.ts). */
@CapacitorPlugin(name = "Desktop")
public class DesktopPlugin extends Plugin {

    private final ExecutorService line = Executors.newSingleThreadExecutor();
    private Wire wire;

    @PluginMethod
    public void reach(PluginCall call) {
        JSArray hosts = call.getArray("hosts");
        int port = call.getInt("port", 0);
        line.execute(() -> {
            hangUp();
            try {
                wire = Wire.reach(hosts.<String>toList().toArray(new String[0]), port);
                call.resolve(new JSObject().put("hello", Base64.encodeToString(wire.hello, Base64.NO_WRAP)));
            } catch (Exception error) {
                call.reject("The desktop could not be reached.", error);
            }
        });
    }

    @PluginMethod
    public void exchange(PluginCall call) {
        String data = call.getString("data", "");
        line.execute(() -> {
            try {
                byte[] answer = wire.exchange(Base64.decode(data, Base64.DEFAULT));
                call.resolve(new JSObject().put("data", Base64.encodeToString(answer, Base64.NO_WRAP)));
            } catch (Exception error) {
                call.reject("The desktop stopped answering.", error);
            } finally {
                hangUp();
            }
        });
    }

    private void hangUp() {
        if (wire != null) wire.close();
        wire = null;
    }

    @Override
    protected void handleOnDestroy() {
        line.execute(this::hangUp);
        line.shutdown();
    }
}
