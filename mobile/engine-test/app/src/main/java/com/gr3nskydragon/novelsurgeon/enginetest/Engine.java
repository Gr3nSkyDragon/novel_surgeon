package com.gr3nskydragon.novelsurgeon.enginetest;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;
import org.json.JSONArray;
import org.json.JSONObject;

/** One start of the engine, on one chip, in one of the two ways an app might be allowed to. */
final class Engine implements AutoCloseable {

    enum Chip {
        AI("AI chip", "HTP0"),
        GRAPHICS("Graphics chip", "GPUOpenCL"),
        CPU("CPU", "none");

        final String label;
        final String device;

        Chip(String label, String device) {
            this.label = label;
            this.device = device;
        }
    }

    enum Way {
        INSIDE("inside the app"),
        APART("as a separate program");

        final String label;

        Way(String label) {
            this.label = label;
        }
    }

    private final Context context;
    private final BooleanSupplier stopped;
    private final File log;
    private final File socket;
    private final File pid;
    private Process program;
    private ServiceConnection link;
    private volatile boolean gone;

    Engine(Context context, BooleanSupplier stopped) {
        this.context = context;
        this.stopped = stopped;
        log = new File(context.getFilesDir(), "engine.log");
        // Only this app can reach a socket in its own folder, so there is no port to guard.
        socket = new File(context.getFilesDir(), "e.sock");
        pid = new File(context.getFilesDir(), "engine.pid");
    }

    void start(Chip chip, Way way, Models models) throws IOException {
        for (File old : new File[] { log, socket, pid }) old.delete();
        String libraries = context.getApplicationInfo().nativeLibraryDir;
        List<String> command = new ArrayList<>(Arrays.asList(
            libraries + "/libllama-server.so",
            "-m", models.file(Models.READER).getPath(), "--mmproj", models.file(Models.EYES).getPath(),
            "--host", socket.getPath(), "-c", "8192", "-np", "1", "-t", "6", "--no-ui", "--offline",
            "--device", chip.device));
        Collections.addAll(command, chip == Chip.CPU ? new String[] { "--no-mmproj-offload", "-ngl", "0" } : new String[] { "-ngl", "99" });
        List<String> settings = new ArrayList<>(Arrays.asList(
            "ADSP_LIBRARY_PATH", libraries,
            "GGML_HEXAGON_LIBHTP_DIR", libraries,
            "HOME", context.getCacheDir().getPath(),
            "TMPDIR", context.getCacheDir().getPath()));
        if (chip != Chip.CPU) Collections.addAll(settings, "MTMD_BACKEND_DEVICE", chip.device);

        if (way == Way.APART) {
            ProcessBuilder builder = new ProcessBuilder(command).directory(context.getFilesDir()).redirectErrorStream(true).redirectOutput(log);
            Map<String, String> around = builder.environment();
            for (int at = 0; at < settings.size(); at += 2) around.put(settings.get(at), settings.get(at + 1));
            around.put("LD_LIBRARY_PATH", libraries);
            program = builder.start();
            return;
        }
        List<String> all = new ArrayList<>();
        all.add(log.getPath());
        all.addAll(settings);
        all.add("");
        all.addAll(command);
        link = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder service) {}

            @Override
            public void onServiceDisconnected(ComponentName name) {
                gone = true;
            }
        };
        Intent service = new Intent(context, EngineService.class).putExtra(EngineService.ARGS, all.toArray(new String[0])).putExtra(EngineService.PID, pid.getPath());
        if (!context.bindService(service, link, Context.BIND_AUTO_CREATE | Context.BIND_IMPORTANT)) throw new IOException("The engine's service did not start.");
    }

    private int number() {
        try {
            return Integer.parseInt(tail(pid, 20).trim());
        } catch (NumberFormatException notYet) {
            return 0;
        }
    }

    private boolean dead() {
        if (program != null) return !program.isAlive();
        int inside = number();
        // Android does not always say so when it ends early.
        return gone || (inside > 0 && !new File("/proc/" + inside).exists());
    }

    private void going() throws IOException {
        if (stopped.getAsBoolean()) throw new Models.Stopped();
        if (dead()) throw new IOException(program == null ? "The engine ended." : "The engine ended with code " + program.exitValue() + ".");
    }

    /** Waits until the model is loaded. */
    void ready(long limit) throws IOException {
        long until = SystemClock.elapsedRealtime() + limit;
        while (true) {
            going();
            try {
                if (ask("GET", "/health", null, 5000).code == 200) return;
            } catch (Models.Stopped stop) {
                throw stop;
            } catch (IOException notYet) {
                // Nothing answers until it has started.
            }
            if (SystemClock.elapsedRealtime() > until) throw new IOException("The engine took too long to start.");
            SystemClock.sleep(100);
        }
    }

    /** The words on a page. */
    JSONObject read(byte[] jpeg, long limit) throws Exception {
        JSONArray parts = new JSONArray()
            .put(new JSONObject().put("type", "image_url").put("image_url", new JSONObject().put("url", "data:image/jpeg;base64," + Base64.encodeToString(jpeg, Base64.NO_WRAP))))
            .put(new JSONObject().put("type", "text").put("text", "Text Recognition:"));
        String body = new JSONObject()
            .put("messages", new JSONArray().put(new JSONObject().put("role", "user").put("content", parts)))
            .put("temperature", 0)
            .put("max_tokens", 2048)
            .toString();
        Http answer;
        try {
            answer = ask("POST", "/v1/chat/completions", body, limit);
        } catch (Models.Stopped stop) {
            throw stop;
        } catch (IOException problem) {
            // Its end is seen a moment after the connection drops.
            SystemClock.sleep(500);
            going();
            throw problem;
        }
        if (answer.code != 200) throw new IOException("The engine answered " + answer.code + ": " + answer.body);
        return new JSONObject(answer.body);
    }

    private Http ask(String method, String path, String body, long limit) throws IOException {
        byte[] sent = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        try (LocalSocket line = new LocalSocket()) {
            line.connect(new LocalSocketAddress(socket.getPath(), LocalSocketAddress.Namespace.FILESYSTEM));
            line.setSoTimeout(1000);
            OutputStream out = line.getOutputStream();
            out.write(Http.request(method, path, sent.length));
            out.write(sent);
            out.flush();
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            InputStream in = line.getInputStream();
            byte[] some = new byte[8192];
            long until = SystemClock.elapsedRealtime() + limit;
            while (true) {
                try {
                    int count = in.read(some);
                    if (count < 0) return Http.parse(all.toByteArray());
                    all.write(some, 0, count);
                } catch (IOException quiet) {
                    // Nothing for a second: look whether it is worth waiting on.
                    going();
                    if (!(quiet instanceof InterruptedIOException) && !String.valueOf(quiet.getMessage()).contains("Try again")) throw quiet;
                    if (SystemClock.elapsedRealtime() > until) throw new IOException("The engine took too long to answer.");
                }
            }
        }
    }

    /** What the engine wrote about itself. */
    String said() {
        return tail(log, 200000);
    }

    private static String tail(File from, int most) {
        try (RandomAccessFile file = new RandomAccessFile(from, "r")) {
            long start = Math.max(0, file.length() - most);
            file.seek(start);
            byte[] end = new byte[(int) (file.length() - start)];
            file.readFully(end);
            return new String(end, StandardCharsets.UTF_8);
        } catch (IOException nothing) {
            return "";
        }
    }

    @Override
    public void close() {
        if (link != null) {
            context.unbindService(link);
            int inside = number();
            if (inside > 0) android.os.Process.killProcess(inside);
        }
        if (program != null) program.destroyForcibly();
        // Its memory has to be back before the next one starts.
        SystemClock.sleep(1500);
        socket.delete();
    }
}
