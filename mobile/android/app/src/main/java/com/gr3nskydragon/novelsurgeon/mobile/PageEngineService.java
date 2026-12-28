package com.gr3nskydragon.novelsurgeon.mobile;

import android.app.Service;
import android.content.Intent;
import android.os.Binder;
import android.os.IBinder;
import android.os.Process;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** Runs the engine inside the app, in a process that can be thrown away. */
public class PageEngineService extends Service {

    static final String ARGS = "args";
    static final String PID = "pid";

    private static native int run(String[] args);

    @Override
    public IBinder onBind(Intent intent) {
        String[] args = intent.getStringArrayExtra(ARGS);
        String pid = intent.getStringExtra(PID);
        // Android starts a crashed service again. It is started anew when it is next needed.
        if (new File(pid).exists()) Process.killProcess(Process.myPid());
        write(pid, String.valueOf(Process.myPid()), false);
        new Thread(null, () -> {
            String end;
            try {
                System.loadLibrary("inside");
                end = "ended with code " + run(args);
            } catch (Throwable problem) {
                end = "error: " + problem;
            }
            write(args[0], "\n" + end + "\n", true);
            Process.killProcess(Process.myPid());
        }, "engine", 8 << 20).start();
        return new Binder();
    }

    /**
     * Nobody is waiting for a page any more: the app closed the engine, or was closed itself.
     * The engine holds the AI chip awake for as long as it is loaded, which heats the phone, so it must never outlive the app.
     */
    @Override
    public boolean onUnbind(Intent intent) {
        Process.killProcess(Process.myPid());
        return false;
    }

    private static void write(String path, String text, boolean add) {
        try (FileOutputStream out = new FileOutputStream(path, add)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            // PageEngine notices that nothing answers.
        }
    }
}
