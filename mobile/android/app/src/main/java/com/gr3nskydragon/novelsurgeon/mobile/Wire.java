package com.gr3nskydragon.novelsurgeon.mobile;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;

/** One conversation with the desktop. It carries bytes that the page has already locked. */
final class Wire implements AutoCloseable {
    static final int HELLO = 16;
    private static final int MOST = 256 * 1024 * 1024;

    final byte[] hello = new byte[HELLO];
    private final Socket socket;
    private final DataInputStream in;
    private final DataOutputStream out;

    /** Tries each of the desktop's addresses, since a computer often has several and only one is on this Wi-Fi. */
    static Wire reach(String[] hosts, int port) throws IOException {
        IOException told = null;
        IOException last = new IOException("no address");
        for (String host : hosts) {
            Socket socket = new Socket();
            try {
                socket.connect(new InetSocketAddress(host, port), 2500);
                return new Wire(socket);
            } catch (IOException error) {
                last = error;
                if (String.valueOf(error.getMessage()).contains("ECONNREFUSED")) told = error;
                socket.close();
            }
        }
        // A refusal says more than another address that never answered.
        throw told != null ? told : last;
    }

    private Wire(Socket socket) throws IOException {
        this.socket = socket;
        socket.setSoTimeout(5000);
        in = new DataInputStream(socket.getInputStream());
        out = new DataOutputStream(socket.getOutputStream());
        in.readFully(hello);
    }

    byte[] exchange(byte[] message) throws IOException {
        // The desktop may take a while over a whole book.
        socket.setSoTimeout(90000);
        out.writeInt(message.length);
        out.write(message);
        out.flush();
        int size = in.readInt();
        if (size < 0 || size > MOST) throw new IOException("too large");
        byte[] answer = new byte[size];
        in.readFully(answer);
        return answer;
    }

    @Override
    public void close() {
        try {
            socket.close();
        } catch (IOException ignored) {
            // Already gone.
        }
    }
}
