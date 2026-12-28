package com.gr3nskydragon.novelsurgeon.mobile;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.os.IBinder;
import android.os.SystemClock;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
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
import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** One start of the engine that reads pages, in a process of its own: a crash there is only a page not read. */
final class PageEngine implements AutoCloseable {

    /** The AI chip and the graphics chip, by the engine's names for them, the faster first. */
    static final String[] CHIPS = { "HTP0", "GPUOpenCL" };

    private final Context context;
    private final BooleanSupplier stop;
    private final File log;
    private final File socket;
    private final File pid;
    private ServiceConnection link;
    private volatile boolean gone;

    PageEngine(Context context, BooleanSupplier stop) {
        this.context = context;
        this.stop = stop;
        File home = context.getNoBackupFilesDir();
        log = new File(home, "engine.log");
        // Only this app can reach a socket in its own folder, so there is no port to guard.
        socket = new File(home, "e.sock");
        pid = new File(home, "engine.pid");
    }

    private void run(String... command) throws IOException {
        for (File old : new File[] { log, socket, pid }) old.delete();
        String libraries = context.getApplicationInfo().nativeLibraryDir;
        String cache = context.getCacheDir().getPath();
        List<String> all = new ArrayList<>(Arrays.asList(
            log.getPath(),
            "ADSP_LIBRARY_PATH", libraries,
            "GGML_HEXAGON_LIBHTP_DIR", libraries,
            // Left alone, the engine holds the AI chip at its very top speed the whole time, even between steps.
            "GGML_HEXAGON_POWER_MODE", "sustained_high_performance",
            "HOME", cache,
            // What the graphics chip compiles the first time is kept here.
            "TMPDIR", cache));
        int device = Arrays.asList(command).indexOf("--device");
        if (device >= 0) all.addAll(Arrays.asList("MTMD_BACKEND_DEVICE", command[device + 1]));
        all.addAll(Arrays.asList("", "llama-server"));
        all.addAll(Arrays.asList(command));
        link = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder service) {}

            @Override
            public void onServiceDisconnected(ComponentName name) {
                gone = true;
            }
        };
        Intent service = new Intent(context, PageEngineService.class).putExtra(PageEngineService.ARGS, all.toArray(new String[0])).putExtra(PageEngineService.PID, pid.getPath());
        if (!context.bindService(service, link, Context.BIND_AUTO_CREATE | Context.BIND_IMPORTANT)) throw new IOException("The page reader did not start.");
    }

    /** Which chips the engine can use on this phone. Needs no model. Null if it never said. */
    List<String> chips(long limit) throws IOException {
        run("--list-devices");
        long until = SystemClock.elapsedRealtime() + limit;
        while (!dead() && SystemClock.elapsedRealtime() < until) {
            if (stop.getAsBoolean()) throw new PageModel.Stopped();
            SystemClock.sleep(100);
        }
        String said = tail(log, 100000);
        if (!said.contains("Available devices:")) return null;
        List<String> found = new ArrayList<>();
        for (String chip : CHIPS) if (Pattern.compile("(?m)^\\s*" + chip + ":").matcher(said).find()) found.add(chip);
        return found;
    }

    /** Loads the model. Settles once it can read. */
    void start(String chip, PageModel model, long limit) throws IOException {
        run("-m", model.file(PageModel.READER).getPath(), "--mmproj", model.file(PageModel.EYES).getPath(),
            "--host", socket.getPath(), "-c", "8192", "-np", "1", "-t", "6", "--no-ui", "--offline",
            "--device", chip, "-ngl", "99");
        long until = SystemClock.elapsedRealtime() + limit;
        while (true) {
            going();
            try {
                if (ask("GET", "/health", "", 5000).code == 200) return;
            } catch (PageModel.Stopped stopped) {
                throw stopped;
            } catch (IOException notYet) {
                // Nothing answers until it has started.
            }
            if (SystemClock.elapsedRealtime() > until) throw new IOException("The page reader took too long to start.");
            SystemClock.sleep(100);
        }
    }

    /** The words on a page, given as a JPEG in base64. */
    String read(String jpeg, long limit) throws Exception {
        JSONArray parts = new JSONArray()
            .put(new JSONObject().put("type", "image_url").put("image_url", new JSONObject().put("url", "data:image/jpeg;base64," + jpeg)))
            .put(new JSONObject().put("type", "text").put("text", "Text Recognition:"));
        String body = new JSONObject()
            .put("messages", new JSONArray().put(new JSONObject().put("role", "user").put("content", parts)))
            .put("temperature", 0)
            .put("max_tokens", 2048)
            .toString();
        EngineReply answer = ask("POST", "/v1/chat/completions", body, limit);
        if (answer.code != 200) throw new IOException("The page reader answered " + answer.code + ".");
        return new JSONObject(answer.body).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
    }

    private int number() {
        try {
            return Integer.parseInt(tail(pid, 20).trim());
        } catch (NumberFormatException notYet) {
            return 0;
        }
    }

    /** Asked with a signal that does nothing. Outside debug builds, /proc shows an app none of its other processes. */
    private static boolean alive(int process) {
        try {
            Os.kill(process, 0);
            return true;
        } catch (ErrnoException problem) {
            return problem.errno != OsConstants.ESRCH;
        }
    }

    /** The end of what the engine said, for finding out what went wrong. It never has the words of a page in it. */
    String said() {
        return tail(log, 3000);
    }

    boolean dead() {
        int inside = number();
        // Android does not always say so when it ends early.
        return gone || (inside > 0 && !alive(inside));
    }

    private void going() throws IOException {
        if (stop.getAsBoolean()) throw new PageModel.Stopped();
        if (dead()) throw new IOException("The page reader ended.");
    }

    private EngineReply ask(String method, String path, String body, long limit) throws IOException {
        byte[] sent = body.getBytes(StandardCharsets.UTF_8);
        try (LocalSocket line = new LocalSocket()) {
            line.connect(new LocalSocketAddress(socket.getPath(), LocalSocketAddress.Namespace.FILESYSTEM));
            line.setSoTimeout(500);
            OutputStream out = line.getOutputStream();
            out.write(EngineReply.request(method, path, sent.length));
            out.write(sent);
            out.flush();
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            InputStream in = line.getInputStream();
            byte[] some = new byte[8192];
            long until = SystemClock.elapsedRealtime() + limit;
            while (true) {
                try {
                    int count = in.read(some);
                    if (count < 0) return EngineReply.parse(all.toByteArray());
                    all.write(some, 0, count);
                } catch (IOException quiet) {
                    // Nothing for a moment: look whether it is worth waiting on.
                    going();
                    if (!(quiet instanceof InterruptedIOException) && !String.valueOf(quiet.getMessage()).contains("Try again")) throw quiet;
                    if (SystemClock.elapsedRealtime() > until) throw new IOException("The page reader took too long.");
                }
            }
        }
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
        if (link == null) return;
        // Stopped at once, it may not have said its number yet.
        for (int wait = 0; wait < 20 && !gone && number() == 0; wait++) SystemClock.sleep(100);
        context.unbindService(link);
        link = null;
        int inside = number();
        if (inside > 0 && alive(inside)) android.os.Process.killProcess(inside);
        // Its memory has to be back before another one starts.
        for (int wait = 0; wait < 30 && inside > 0 && alive(inside); wait++) SystemClock.sleep(100);
        socket.delete();
    }
}
