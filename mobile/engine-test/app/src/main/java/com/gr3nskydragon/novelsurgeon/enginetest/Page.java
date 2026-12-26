package com.gr3nskydragon.novelsurgeon.enginetest;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.media.ExifInterface;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** The picture to be read. */
final class Page {

    private static final int LONGEST = 1600;
    private static final String[] SAMPLE = {
        "The Lantern Keepers",
        "- Maren finds the brass key",
        "- it opens nothing in the house",
        "   - her brother knows why",
        "- storm on the third night",
        "Ask: who lit the far tower?",
        "Tobin lies about the boat.",
        "He was never at the harbor.",
    };

    final Bitmap picture;
    /** What it says, when that is known. */
    final String words;

    private Page(Bitmap picture, String words) {
        this.picture = picture;
        this.words = words;
    }

    /** The same page on every phone, so their results can be compared. */
    static Page sample() {
        Bitmap sheet = Bitmap.createBitmap(1200, 1600, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(sheet);
        canvas.drawColor(Color.rgb(250, 247, 238));
        Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
        pen.setColor(Color.rgb(190, 205, 220));
        pen.setStrokeWidth(2);
        for (int y = 200; y < 1560; y += 80) canvas.drawLine(0, y, 1200, y, pen);
        pen.setColor(Color.rgb(30, 35, 70));
        pen.setTypeface(Typeface.create("casual", Typeface.NORMAL));
        pen.setTextSize(62);
        for (int at = 0; at < SAMPLE.length; at++) {
            int y = 190 + at * 160;
            canvas.save();
            canvas.rotate(at % 2 == 0 ? -0.6f : 0.5f, 100, y);
            canvas.drawText(SAMPLE[at], 100, y, pen);
            canvas.restore();
        }
        return new Page(sheet, String.join("\n", SAMPLE));
    }

    static Page from(ContentResolver files, Uri uri) throws IOException {
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        try (InputStream in = files.openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, size);
        }
        BitmapFactory.Options smaller = new BitmapFactory.Options();
        smaller.inSampleSize = 1;
        while (Math.max(size.outWidth, size.outHeight) / (smaller.inSampleSize * 2) >= LONGEST) smaller.inSampleSize *= 2;
        Bitmap found;
        try (InputStream in = files.openInputStream(uri)) {
            found = BitmapFactory.decodeStream(in, null, smaller);
        }
        if (found == null) throw new IOException("Couldn't read that picture.");
        int turn = 0;
        try (InputStream in = files.openInputStream(uri)) {
            int way = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            turn = way == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : way == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : way == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        } catch (IOException untagged) {
            // It can be turned by hand.
        }
        return new Page(changed(found, turn), null);
    }

    Page turned() {
        return new Page(changed(picture, 90), words);
    }

    private static Bitmap changed(Bitmap from, int turn) {
        float scale = Math.min(1f, (float) LONGEST / Math.max(from.getWidth(), from.getHeight()));
        Matrix change = new Matrix();
        change.postScale(scale, scale);
        change.postRotate(turn);
        return Bitmap.createBitmap(from, 0, 0, from.getWidth(), from.getHeight(), change, true);
    }

    byte[] jpeg() {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        picture.compress(Bitmap.CompressFormat.JPEG, 90, out);
        return out.toByteArray();
    }

    /** How many of the known characters came back wrong, in percent, or -1 if they aren't known. */
    int wrong(String read) {
        return words == null ? -1 : wrong(words, read);
    }

    static int wrong(String known, String read) {
        String want = plain(known);
        String got = plain(read);
        int[] row = new int[got.length() + 1];
        for (int at = 0; at <= got.length(); at++) row[at] = at;
        for (int y = 1; y <= want.length(); y++) {
            int corner = row[0];
            row[0] = y;
            for (int x = 1; x <= got.length(); x++) {
                int above = row[x];
                row[x] = Math.min(Math.min(row[x], row[x - 1]) + 1, corner + (want.charAt(y - 1) == got.charAt(x - 1) ? 0 : 1));
                corner = above;
            }
        }
        return Math.round(100f * row[got.length()] / want.length());
    }

    /** Bullets and line breaks don't count as mistakes. */
    private static String plain(String text) {
        return text.replaceAll("[-•*#·]", " ").replaceAll("\\s+", " ").trim();
    }
}
