package com.gr3nskydragon.novelsurgeon.mobile;

import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.nio.channels.SelectionKey;
import java.nio.channels.Selector;
import java.nio.channels.SocketChannel;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

/**
 * Finds the desktop by knocking on its port at every address of the home network at
 * once. Unlike a broadcast, this needs no extra leave from the system, routers don't
 * filter it, and the desktop's firewall has only the one port to let through.
 */
final class Finder {
    private static final int PATIENCE = 2500;
    /** Once one has answered, how much longer others get. */
    private static final int GRACE = 400;

    /** This phone's home network addresses. Mobile data and VPNs are not home. */
    static List<byte[]> here() throws SocketException {
        List<byte[]> found = new ArrayList<>();
        for (NetworkInterface face : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!face.isUp() || face.isLoopback() || face.isPointToPoint() || face.getName().matches("(rmnet|ccmni|pdp|tun|ppp|dummy|v4-).*")) continue;
            for (InetAddress address : Collections.list(face.getInetAddresses())) {
                if (address instanceof Inet4Address && address.isSiteLocalAddress()) found.add(address.getAddress());
            }
        }
        return found.subList(0, Math.min(3, found.size()));
    }

    /** Whoever answers on this port, among the 254 addresses around each of these. */
    static List<String> find(List<byte[]> around, int port) throws IOException {
        List<String> found = new ArrayList<>();
        List<SocketChannel> knocks = new ArrayList<>();
        try (Selector selector = Selector.open()) {
            for (byte[] mine : around) {
                for (int last = 1; last < 255; last++) {
                    InetAddress address = InetAddress.getByAddress(new byte[] { mine[0], mine[1], mine[2], (byte) last });
                    SocketChannel knock = SocketChannel.open();
                    knocks.add(knock);
                    knock.configureBlocking(false);
                    try {
                        if (knock.connect(new InetSocketAddress(address, port))) found.add(address.getHostAddress());
                        else knock.register(selector, SelectionKey.OP_CONNECT, address.getHostAddress());
                    } catch (IOException nobody) {
                        // Refused at once.
                    }
                }
            }
            long end = System.nanoTime() / 1_000_000 + (found.isEmpty() ? PATIENCE : GRACE);
            for (long left; !selector.keys().isEmpty() && (left = end - System.nanoTime() / 1_000_000) > 0; ) {
                selector.select(left);
                for (Iterator<SelectionKey> keys = selector.selectedKeys().iterator(); keys.hasNext(); ) {
                    SelectionKey key = keys.next();
                    keys.remove();
                    try {
                        if (!((SocketChannel) key.channel()).finishConnect()) continue;
                        found.add((String) key.attachment());
                        end = Math.min(end, System.nanoTime() / 1_000_000 + GRACE);
                    } catch (IOException nobody) {
                        // A device that isn't waiting for a phone.
                    }
                    key.cancel();
                }
            }
        } finally {
            for (SocketChannel knock : knocks) knock.close();
        }
        return found;
    }

    private Finder() {}
}
