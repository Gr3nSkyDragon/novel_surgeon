package com.gr3nskydragon.novelsurgeon.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** What src/transcribe/reader.ts calls to have a handwritten page read on the phone itself. */
@CapacitorPlugin(name = "Pages")
public class PagesPlugin extends Plugin {

    private static final String CHIP = "chip";
    private static final String TRIED = "tried";

    /** One thing at a time: a check, the download, or a page. */
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final AtomicBoolean stop = new AtomicBoolean();
    /** Out of sight, Android may freeze the app before it can put the engine away, so the engine is only used on screen. */
    private volatile boolean away;
    private PageModel model;
    private long told;
    /** What the engine said about the last page it failed at. */
    private String heard = "";

    @Override
    public void load() {
        // Not among what Android backs up: at this size it would push the writing out.
        model = new PageModel(new File(getContext().getNoBackupFilesDir(), "pages"));
    }

    @Override
    protected void handleOnStart() {
        away = false;
    }

    @Override
    protected void handleOnStop() {
        away = true;
    }

    private PageEngine engine() {
        return new PageEngine(getContext(), () -> stop.get() || away);
    }

    /** The screen going dark would stop the page being read. */
    private void stayLit(boolean lit) {
        getActivity().runOnUiThread(() -> {
            if (lit) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    private SharedPreferences kept() {
        return getContext().getSharedPreferences("pages", Context.MODE_PRIVATE);
    }

    /** A check holds until the app or the phone's system changes. */
    private String now() {
        String version = "";
        try {
            version += getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).lastUpdateTime;
        } catch (Exception unknown) {
            // Then only the system counts.
        }
        return version + " " + Build.FINGERPRINT;
    }

    private boolean checked() {
        return now().equals(kept().getString(TRIED, ""));
    }

    /** Whether it is worth asking the engine at all. It is built for Snapdragons, and crashes on processors older than about 2022. */
    private static boolean likely() {
        if (Build.VERSION.SDK_INT < 31 || !Build.SOC_MANUFACTURER.matches("(?i)QTI|Qualcomm.*")) return false;
        try (BufferedReader about = new BufferedReader(new FileReader("/proc/cpuinfo"))) {
            for (String line; (line = about.readLine()) != null; ) if (line.startsWith("Features") && (line + " ").contains(" i8mm ")) return true;
        } catch (IOException unknown) {
            // Not known to work.
        }
        return false;
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject reply = new JSObject();
        reply.put("able", likely() && !(checked() && kept().getString(CHIP, "").isEmpty()));
        reply.put("ready", model.ready());
        reply.put("missing", model.missing());
        call.resolve(reply);
    }

    /** The chip to use, or empty when there is none. A check that comes to nothing rules nothing out: then both are tried. */
    private String chip() throws IOException {
        if (!checked()) {
            List<String> found;
            try (PageEngine look = engine()) {
                found = look.chips(120000);
            }
            if (found == null) return PageEngine.CHIPS[0];
            kept().edit().putString(TRIED, now()).putString(CHIP, found.isEmpty() ? "" : found.get(0)).apply();
        }
        return kept().getString(CHIP, "");
    }

    /** Asks the engine which chips it can use, so nobody downloads a model for nothing. */
    @PluginMethod
    public void download(PluginCall call) {
        stop.set(false);
        work.execute(() -> {
            try {
                if (chip().isEmpty()) {
                    call.reject("This phone can't read pages.", "UNABLE");
                    return;
                }
                if (getContext().getNoBackupFilesDir().getUsableSpace() < model.missing() + 200_000_000L) {
                    call.reject("Not enough room on this phone.");
                    return;
                }
                model.download(missing -> {
                    long time = SystemClock.elapsedRealtime();
                    if (time - told > 250) {
                        told = time;
                        JSObject news = new JSObject();
                        news.put("missing", missing);
                        notifyListeners("progress", news);
                    }
                    return !stop.get();
                });
                call.resolve();
            } catch (PageModel.Stopped stopped) {
                if (stop.get()) call.reject("Stopped.", "STOPPED");
                else call.reject("Keep the app open, then try again.");
            } catch (Throwable problem) {
                call.reject("The download stopped. Try again to go on from there.");
            }
        });
    }

    @PluginMethod
    public void read(PluginCall call) {
        String jpeg = call.getString("jpeg");
        if (jpeg == null) {
            call.reject("No page was given.");
            return;
        }
        stop.set(false);
        work.execute(() -> {
            heard = "";
            stayLit(true);
            try {
                if (chip().equals(PageEngine.CHIPS[0])) {
                    try {
                        read(PageEngine.CHIPS[0], jpeg, call);
                        return;
                    } catch (PageModel.Stopped stopped) {
                        throw stopped;
                    } catch (Exception refused) {
                        // The graphics chip may still do it.
                    }
                }
                read(PageEngine.CHIPS[1], jpeg, call);
            } catch (PageModel.Stopped stopped) {
                if (stop.get()) call.reject("Stopped.", "STOPPED");
                else call.reject("Reading stops when you leave the app. Try again.");
            } catch (Throwable problem) {
                JSObject more = new JSObject();
                more.put("details", Build.MODEL + ", " + Build.SOC_MODEL + ", Android " + Build.VERSION.RELEASE + "\n" + heard + problem);
                call.reject("Couldn't read that missive. Close other apps and try again.", null, null, more);
            } finally {
                stayLit(false);
            }
        });
    }

    /** The model takes about 2 GB of memory and starts in seconds, so it is let go after each page. */
    private void read(String chip, String jpeg, PluginCall call) throws Exception {
        try (PageEngine engine = engine()) {
            try {
                engine.start(chip, model, 300000);
                JSObject reply = new JSObject();
                reply.put("text", engine.read(jpeg, 120000));
                call.resolve(reply);
            } catch (Exception problem) {
                heard += chip + ": " + problem + "\n" + engine.said() + "\n";
                throw problem;
            }
        }
    }

    /** Stops the download or the page being read. */
    @PluginMethod
    public void stop(PluginCall call) {
        stop.set(true);
        call.resolve();
    }

    @PluginMethod
    public void remove(PluginCall call) {
        stop.set(true);
        work.execute(() -> {
            model.delete();
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        stop.set(true);
        work.shutdown();
    }
}
