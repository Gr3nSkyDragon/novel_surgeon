package com.gr3nskydragon.novelsurgeon.mobile;

import android.Manifest;
import android.os.Build;
import android.util.AtomicFile;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.ConnectException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Talks to the desktop app over the home network (see src/desk.ts). */
@CapacitorPlugin(name = "Desktop", permissions = @Permission(alias = DesktopPlugin.NETWORK, strings = { Manifest.permission.ACCESS_LOCAL_NETWORK }))
public class DesktopPlugin extends Plugin {

    static final String NETWORK = "network";

    private final ExecutorService line = Executors.newSingleThreadExecutor();
    /** Closed from another thread when the person gives up waiting. */
    private volatile Wire wire;

    @PluginMethod
    public void reach(PluginCall call) {
        withLeave(call);
    }

    /** Computers on this network that are waiting for a phone. */
    @PluginMethod
    public void find(PluginCall call) {
        withLeave(call);
    }

    /** Gives up on an answer that is still being waited for. */
    @PluginMethod
    public void hangUp(PluginCall call) {
        Wire open = wire;
        if (open != null) open.close();
        call.resolve();
    }

    /** The code that pairs this phone with the desktop, where Android's backups don't go. */
    private AtomicFile code() {
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "desk"));
    }

    @PluginMethod
    public void keep(PluginCall call) {
        AtomicFile file = code();
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(call.getString("code", "").getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
            call.resolve();
        } catch (IOException error) {
            file.failWrite(out);
            call.reject("The pairing could not be kept.", error);
        }
    }

    @PluginMethod
    public void kept(PluginCall call) {
        try {
            call.resolve(new JSObject().put("code", new String(code().readFully(), StandardCharsets.UTF_8)));
        } catch (FileNotFoundException none) {
            call.resolve(new JSObject().put("code", ""));
        } catch (IOException error) {
            call.reject("The pairing could not be read.", error);
        }
    }

    private void withLeave(PluginCall call) {
        // Without leave, Android 17 drops the connection in silence, as if the desktop weren't there.
        if (Build.VERSION.SDK_INT >= 37 && getPermissionState(NETWORK) != PermissionState.GRANTED) requestPermissionForAlias(NETWORK, call, "asked");
        else go(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        if (getPermissionState(NETWORK) == PermissionState.GRANTED) go(call);
        else call.reject("The app may not use the home network.", "DENIED");
    }

    private void go(PluginCall call) {
        if (call.getMethodName().equals("find")) search(call);
        else connect(call);
    }

    private void search(PluginCall call) {
        int port = call.getInt("port", 0);
        line.execute(() -> {
            try {
                call.resolve(new JSObject().put("hosts", new JSArray(Finder.find(Finder.here(), port))));
            } catch (Exception error) {
                call.reject("Could not look around the network.", "SILENT", error);
            }
        });
    }

    private void connect(PluginCall call) {
        JSArray hosts = call.getArray("hosts");
        int port = call.getInt("port", 0);
        line.execute(() -> {
            hangUp();
            try {
                wire = Wire.reach(hosts.<String>toList().toArray(new String[0]), port);
                call.resolve(new JSObject().put("hello", Base64.encodeToString(wire.hello, Base64.NO_WRAP)));
            } catch (Exception error) {
                // Refused: the computer is there, but its window is closed.
                call.reject("The desktop could not be reached.", error instanceof ConnectException && String.valueOf(error.getMessage()).contains("ECONNREFUSED") ? "CLOSED" : "SILENT", error);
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
