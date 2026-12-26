package com.gr3nskydragon.novelsurgeon.enginetest;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** The two files GLM-OCR is made of: fetched once, checked, and kept in the app. */
final class Models {

    interface Progress {
        /** @return false to stop */
        boolean at(String doing, long done, long all);
    }

    static final class Part {
        final String name;
        final long size;
        final String sum;

        Part(String name, long size, String sum) {
            this.name = name;
            this.size = size;
            this.sum = sum;
        }
    }

    static final class Stopped extends IOException {
        Stopped() {
            super("Stopped.");
        }
    }

    private static final String FROM = "https://huggingface.co/ggml-org/GLM-OCR-GGUF/resolve/main/";
    static final Part READER = new Part("GLM-OCR-Q8_0.gguf", 950433408L, "45bc244a6446aff850521dc41f18bc8d7105ad5f0c2c8c28af04e7cc4f4d50b1");
    static final Part EYES = new Part("mmproj-GLM-OCR-Q8_0.gguf", 484403648L, "9c4b58e33e316ed142eb5dcb41abec3844d3e6e5dc361ffb782c3fa9d175141f");
    static final Part[] ALL = { READER, EYES };

    private final File folder;

    Models(File folder) {
        this.folder = folder;
        folder.mkdirs();
    }

    /** Only a file that passed its check has its real name. */
    File file(Part part) {
        return new File(folder, part.name);
    }

    private File half(Part part) {
        return new File(folder, part.name + ".part");
    }

    private boolean has(Part part) {
        return file(part).length() == part.size;
    }

    boolean ready() {
        return missing() == 0;
    }

    long missing() {
        long bytes = 0;
        // Something fetched in full but not checked yet still counts for a byte.
        for (Part part : ALL) if (!has(part)) bytes += Math.max(1, part.size - half(part).length());
        return bytes;
    }

    void download(Progress progress) throws IOException {
        for (Part part : ALL) {
            if (has(part)) continue;
            // A dropped connection goes on from where it was.
            for (int tries = 0; half(part).length() < part.size; ) {
                long before = half(part).length();
                try {
                    fetch(part, progress);
                } catch (Stopped stop) {
                    throw stop;
                } catch (IOException problem) {
                    if (half(part).length() > before) tries = 0;
                    if (++tries >= 4) throw problem;
                    pause(2000L * tries);
                }
            }
            check(part, progress);
        }
    }

    private void fetch(Part part, Progress progress) throws IOException {
        long have = half(part).length();
        HttpURLConnection link = (HttpURLConnection) new URL(FROM + part.name).openConnection();
        link.setConnectTimeout(20000);
        link.setReadTimeout(30000);
        if (have > 0) link.setRequestProperty("Range", "bytes=" + have + "-");
        try {
            int code = link.getResponseCode();
            if (code != 200 && code != 206) throw new IOException("The download site answered " + code + ".");
            // 200 is the whole file again, from the start.
            try (InputStream in = link.getInputStream()) {
                pour(in, part, code == 206, progress, "Downloading");
            }
        } finally {
            link.disconnect();
        }
    }

    private void pour(InputStream in, Part part, boolean onward, Progress progress, String doing) throws IOException {
        long done = onward ? half(part).length() : 0;
        try (FileOutputStream out = new FileOutputStream(half(part), onward)) {
            byte[] some = new byte[1 << 18];
            for (int count; (count = in.read(some)) > 0; ) {
                if (done + count > part.size) throw new IOException(part.name + " is not the expected file.");
                out.write(some, 0, count);
                done += count;
                if (!progress.at(doing, done, part.size)) throw new Stopped();
            }
        }
    }

    /** Takes in a file that is already on the phone. It is known by its size. */
    void bringIn(InputStream in, long size, Progress progress) throws IOException {
        for (Part part : ALL) {
            if (part.size != size) continue;
            pour(in, part, false, progress, "Copying");
            check(part, progress);
            return;
        }
        throw new IOException("Not one of the two GLM-OCR files.");
    }

    private void check(Part part, Progress progress) throws IOException {
        StringBuilder hex = new StringBuilder();
        try (InputStream in = new FileInputStream(half(part))) {
            MessageDigest sum = MessageDigest.getInstance("SHA-256");
            byte[] some = new byte[1 << 18];
            long done = 0;
            for (int count; (count = in.read(some)) > 0; ) {
                sum.update(some, 0, count);
                done += count;
                if (!progress.at("Checking", done, part.size)) throw new Stopped();
            }
            for (byte one : sum.digest()) hex.append(String.format("%02x", one));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IOException(impossible);
        }
        if (!hex.toString().equals(part.sum)) {
            half(part).delete();
            throw new IOException(part.name + " arrived damaged. Try again.");
        }
        if (!half(part).renameTo(file(part))) throw new IOException("Couldn't keep " + part.name + ".");
    }

    private static void pause(long time) throws IOException {
        try {
            Thread.sleep(time);
        } catch (InterruptedException stop) {
            throw new Stopped();
        }
    }
}
