package com.gr3nskydragon.novelsurgeon.mobile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Just enough HTTP to read the engine's own replies. */
final class EngineReply {

    final int code;
    final String body;

    private EngineReply(int code, String body) {
        this.code = code;
        this.body = body;
    }

    static byte[] request(String method, String path, int length) {
        return (method + " " + path + " HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: " + length + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
    }

    static EngineReply parse(byte[] raw) throws IOException {
        String all = new String(raw, StandardCharsets.ISO_8859_1);
        int split = all.indexOf("\r\n\r\n");
        if (split < 0 || !all.startsWith("HTTP/1.")) throw cut();
        String head = all.substring(0, split).toLowerCase(Locale.ROOT);
        String rest = all.substring(split + 4);
        if (head.contains("transfer-encoding: chunked")) {
            StringBuilder whole = new StringBuilder();
            for (int at = 0; ; ) {
                int line = rest.indexOf("\r\n", at);
                if (line < 0) throw cut();
                int size = Integer.parseInt(rest.substring(at, line).split(";")[0].trim(), 16);
                if (size == 0) break;
                if (line + 2 + size > rest.length()) throw cut();
                whole.append(rest, line + 2, line + 2 + size);
                at = line + 4 + size;
            }
            rest = whole.toString();
        }
        return new EngineReply(Integer.parseInt(all.substring(9, 12)), new String(rest.getBytes(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8));
    }

    private static IOException cut() {
        return new IOException("The engine's answer was cut off.");
    }
}
