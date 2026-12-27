package com.gr3nskydragon.novelsurgeon.enginetest;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/** Finds out whether an installed app may use this phone's chips to read a page. */
public class MainActivity extends Activity {

    private static final int PICK_PAGE = 1;
    private static final int PICK_MODEL = 2;

    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final AtomicBoolean stop = new AtomicBoolean();
    private Models models;
    private Page page;
    private boolean busy;
    private long told;
    /** Counts the seconds, so a slow start does not look stuck. */
    private Runnable clock;
    private String report = "";

    private TextView model;
    private TextView state;
    private TextView results;
    private ProgressBar bar;
    private ImageView preview;
    private CheckBox every;
    private Button download;
    private Button bringIn;
    private Button choose;
    private Button turn;
    private Button sample;
    private Button test;
    private Button share;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        models = new Models(new File(getFilesDir(), "models"));
        page = Page.sample();
        lay();
        show();
    }

    private void lay() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        int edge = dp(16);
        column.setPadding(edge, edge, edge, edge);

        column.addView(text(phone(), 14));
        model = text("", 16);
        column.addView(model);
        download = button("Download", view -> begin(() -> models.download(this::progress)));
        bringIn = button("Import files", view -> pick(PICK_MODEL, "*/*", true));
        column.addView(row(download, bringIn));

        preview = new ImageView(this);
        preview.setContentDescription("Page to read");
        preview.setAdjustViewBounds(true);
        preview.setMaxHeight(dp(320));
        column.addView(preview, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        choose = button("Choose photo", view -> pick(PICK_PAGE, "image/*", false));
        turn = button("Rotate", view -> put(page.turned()));
        sample = button("Sample", view -> put(Page.sample()));
        column.addView(row(choose, turn, sample));

        every = new CheckBox(this);
        every.setText("Try every chip (slow)");
        column.addView(every);
        test = button("Run test", view -> {
            if (busy) {
                stop.set(true);
                state.setText("Stopping…");
            } else {
                boolean all = every.isChecked();
                Page now = page;
                begin(() -> run(now, all));
            }
        });
        column.addView(test);
        state = text("", 16);
        column.addView(state);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        column.addView(bar);

        results = text("", 16);
        results.setTextIsSelectable(true);
        column.addView(results);
        share = button("Share report", view -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, report), null)));
        column.addView(share);

        ScrollView all = new ScrollView(this);
        all.setBackgroundColor(Color.rgb(250, 248, 244));
        all.addView(column);
        all.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(all);
    }

    private void show() {
        boolean ready = models.ready();
        model.setText(ready ? "Model ready" : "GLM-OCR model: " + gigabytes(models.missing()) + " to download");
        download.setVisibility(ready ? View.GONE : View.VISIBLE);
        bringIn.setVisibility(ready ? View.GONE : View.VISIBLE);
        for (View one : new View[] { download, bringIn, choose, turn, sample, every }) one.setEnabled(!busy);
        test.setText(busy ? "Stop" : "Run test");
        test.setEnabled(busy || ready);
        bar.setVisibility(busy ? View.VISIBLE : View.GONE);
        share.setVisibility(!busy && !report.isEmpty() ? View.VISIBLE : View.GONE);
        preview.setImageBitmap(page.picture);
    }

    private void put(Page next) {
        page = next;
        show();
    }

    private interface Job {
        void run() throws Exception;
    }

    private void begin(Job job) {
        if (busy) return;
        busy = true;
        stop.set(false);
        state.setText("");
        bar.setIndeterminate(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        show();
        work.execute(() -> {
            String end = "";
            try {
                job.run();
            } catch (Throwable problem) {
                end = why(problem);
            }
            String said = end;
            runOnUiThread(() -> {
                busy = false;
                state.removeCallbacks(clock);
                state.setText(said);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                show();
            });
        });
    }

    private boolean progress(String doing, long done, long all) {
        long now = SystemClock.elapsedRealtime();
        if (now - told > 200 || done == all) {
            told = now;
            runOnUiThread(() -> {
                bar.setIndeterminate(false);
                bar.setProgress((int) (1000 * done / all));
                if (!stop.get()) state.setText(doing + " " + gigabytes(done) + " of " + gigabytes(all));
            });
        }
        return !stop.get();
    }

    private void tell(String doing) {
        long begun = SystemClock.elapsedRealtime();
        runOnUiThread(() -> {
            bar.setIndeterminate(true);
            state.removeCallbacks(clock);
            clock = new Runnable() {
                @Override
                public void run() {
                    if (!busy || stop.get()) return;
                    state.setText(doing + " " + (SystemClock.elapsedRealtime() - begun) / 1000 + " s");
                    state.postDelayed(this, 1000);
                }
            };
            clock.run();
        });
    }

    /** Stops at the first chip that works, unless all are wanted. Each is tried inside the app, then as a separate program if that fails. */
    private void run(Page now, boolean all) throws Exception {
        StringBuilder seen = new StringBuilder();
        StringBuilder sent = new StringBuilder("Scribe Test 2\n" + phone() + "\n" + (now.words == null ? "Own photo" : "Sample page") + "\n");
        publish(seen, sent);
        byte[] jpeg = now.jpeg();
        for (Engine.Chip chip : Engine.Chip.values()) {
            if (chip == Engine.Chip.CPU && !all) continue;
            boolean worked = false;
            for (Engine.Way way : Engine.Way.values()) {
                worked = attempt(chip, way, now, jpeg, seen, sent);
                if (worked) break;
            }
            if (worked && !all) return;
        }
    }

    private boolean attempt(Engine.Chip chip, Engine.Way way, Page now, byte[] jpeg, StringBuilder seen, StringBuilder sent) throws Exception {
        String name = chip.label + ", " + way.label;
        try (Engine engine = new Engine(this, stop::get)) {
            try {
                tell(name + ": starting" + (chip == Engine.Chip.GRAPHICS ? " (can take 2 minutes)…" : "…"));
                long free = free();
                long begun = SystemClock.elapsedRealtime();
                engine.start(chip, way, models);
                engine.ready(300000);
                double start = since(begun);
                tell(name + ": reading…");
                begun = SystemClock.elapsedRealtime();
                JSONObject answer = engine.read(jpeg, 600000);
                double read = since(begun);
                long used = Math.max(0, free - free());
                JSONObject choice = answer.getJSONArray("choices").getJSONObject(0);
                String words = choice.getJSONObject("message").getString("content").trim();
                int wrong = now.wrong(words);
                String line = String.format(Locale.ROOT, "✓ %s\nStart %.1f s, page %.1f s, about %s memory%s%s", name, start, read, gigabytes(used),
                    wrong < 0 ? "" : ", " + wrong + "% wrong", "length".equals(choice.optString("finish_reason")) ? ", ran on too long" : "");
                seen.append(line).append("\n\n").append(words).append("\n\n");
                sent.append('\n').append(line).append('\n');
                // Someone's own page stays out of the report.
                if (now.words != null) sent.append(words).append('\n');
                sent.append(telling(engine.said(), 25)).append('\n');
                return true;
            } catch (Models.Stopped stopped) {
                throw stopped;
            } catch (Exception problem) {
                String line = "✗ " + name + "\n" + why(problem);
                seen.append(line).append("\n\n");
                sent.append('\n').append(line).append('\n').append(telling(engine.said(), 40)).append('\n');
                return false;
            }
        } finally {
            publish(seen, sent);
        }
    }

    private void publish(StringBuilder seen, StringBuilder sent) {
        String shown = seen.toString().trim();
        String shared = seen.length() == 0 ? "" : sent.toString();
        runOnUiThread(() -> {
            report = shared;
            results.setText(shown);
        });
    }

    /** The lines of the engine's log that say which chip it found, what went wrong, and how it ended. */
    private static String telling(String log, int last) {
        String[] lines = log.split("\n");
        List<String> kept = new ArrayList<>();
        for (int at = 0; at < lines.length; at++) {
            String line = lines[at];
            boolean marked = line.matches("(?i).*(\\berror\\b|fail|cannot|not found|ggml-hex|opencl|\\bHTP|denied|offload|buffer size).*");
            if (at >= lines.length - last || (marked && kept.size() < 60)) kept.add("  " + (line.length() > 240 ? line.substring(0, 240) + "…" : line));
        }
        return String.join("\n", kept);
    }

    private void pick(int what, String type, boolean many) {
        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many), what);
    }

    @Override
    protected void onActivityResult(int what, int result, Intent data) {
        super.onActivityResult(what, result, data);
        if (result != RESULT_OK || data == null) return;
        List<Uri> picked = new ArrayList<>();
        if (data.getClipData() != null) for (int at = 0; at < data.getClipData().getItemCount(); at++) picked.add(data.getClipData().getItemAt(at).getUri());
        else if (data.getData() != null) picked.add(data.getData());
        if (picked.isEmpty()) return;
        begin(() -> {
            if (what == PICK_PAGE) {
                Page next = Page.from(getContentResolver(), picked.get(0));
                runOnUiThread(() -> put(next));
                return;
            }
            for (Uri uri : picked) {
                long size;
                try (AssetFileDescriptor about = getContentResolver().openAssetFileDescriptor(uri, "r")) {
                    size = about.getLength();
                }
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    models.bringIn(in, size, this::progress);
                }
            }
        });
    }

    @Override
    protected void onDestroy() {
        stop.set(true);
        work.shutdown();
        super.onDestroy();
    }

    private ActivityManager.MemoryInfo memory() {
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        getSystemService(ActivityManager.class).getMemoryInfo(memory);
        return memory;
    }

    private long free() {
        return memory().availMem;
    }

    private String phone() {
        String chip = Build.VERSION.SDK_INT >= 31 ? Build.SOC_MANUFACTURER + " " + Build.SOC_MODEL : Build.HARDWARE;
        return Build.MANUFACTURER + " " + Build.MODEL + ", " + chip + ", Android " + Build.VERSION.RELEASE + ", " + gigabytes(memory().totalMem) + " memory";
    }

    private static String why(Throwable problem) {
        return problem.getMessage() == null ? problem.toString() : problem.getMessage();
    }

    private static double since(long begun) {
        return (SystemClock.elapsedRealtime() - begun) / 1000.0;
    }

    private static String gigabytes(long bytes) {
        return String.format(Locale.ROOT, "%.2f GB", bytes / 1e9);
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }

    private TextView text(String said, int size) {
        TextView view = new TextView(this);
        view.setText(said);
        view.setTextSize(size);
        view.setTextColor(Color.rgb(40, 34, 28));
        view.setPadding(0, dp(6), 0, dp(6));
        return view;
    }

    private Button button(String said, View.OnClickListener act) {
        Button view = new Button(this);
        view.setText(said);
        view.setAllCaps(false);
        view.setMinHeight(dp(48));
        view.setOnClickListener(act);
        return view;
    }

    private LinearLayout row(View... views) {
        LinearLayout line = new LinearLayout(this);
        for (View one : views) line.addView(one, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return line;
    }
}
