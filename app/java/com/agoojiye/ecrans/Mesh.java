package com.agoojiye.ecrans;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.wifi.WifiManager;
import android.provider.Settings;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Lien entre les écrans d'un même véhicule : messages UDP diffusés sur le réseau local (point d'accès WiFi de la tablette
 * du conducteur, par exemple). Chaque message est signé (HMAC) avec la « clé de flotte » et le numéro de véhicule : un
 * écran d'un autre véhicule ou un message étranger est ignoré.
 */
public class Mesh {
    private static final int PORT = 47474;
    private final Context ctx;
    private final SharedPreferences sp;
    private final String me;
    private volatile boolean run = false;
    private DatagramSocket sock;
    private WifiManager.MulticastLock lock;

    Mesh(Context c) {
        ctx = c;
        sp = c.getSharedPreferences("agj", Context.MODE_PRIVATE);
        String id = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ANDROID_ID);
        me = id == null ? "x" : id;
    }

    private String sign(String v, String d, long t, String e) throws Exception {
        String key = Bridge.cfg(ctx).optString("fleetKey", "agj");
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec((key + "|" + v).getBytes("UTF-8"), "HmacSHA256"));
        byte[] r = m.doFinal((v + "|" + d + "|" + t + "|" + e).getBytes("UTF-8"));
        StringBuilder sb = new StringBuilder();
        for (byte b : r) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private String vehicle() { return Bridge.cfg(ctx).optString("vehicle", "AGJ-001"); }

    void start() {
        if (run) return;
        run = true;
        try {
            WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) { lock = wm.createMulticastLock("agj"); lock.setReferenceCounted(false); lock.acquire(); }
        } catch (Exception ignored) { }
        Thread t = new Thread(new Runnable() { @Override public void run() { loop(); } }, "mesh");
        t.setDaemon(true);
        t.start();
    }

    void stop() {
        run = false;
        try { if (sock != null) sock.close(); } catch (Exception ignored) { }
        try { if (lock != null && lock.isHeld()) lock.release(); } catch (Exception ignored) { }
    }

    void send(final String eventJson) {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    String v = vehicle();
                    long t = System.currentTimeMillis();
                    JSONObject o = new JSONObject();
                    o.put("v", v); o.put("d", me); o.put("t", t); o.put("e", eventJson); o.put("h", sign(v, me, t, eventJson));
                    byte[] b = o.toString().getBytes("UTF-8");
                    DatagramSocket s = new DatagramSocket();
                    s.setBroadcast(true);
                    try { s.send(new DatagramPacket(b, b.length, InetAddress.getByName("255.255.255.255"), PORT)); } catch (Exception ignored) { }
                    try {
                        WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                        if (wm != null && wm.getDhcpInfo() != null) {
                            int ip = wm.getDhcpInfo().ipAddress, mask = wm.getDhcpInfo().netmask;
                            int bc = (ip & mask) | ~mask;
                            byte[] q = {(byte) bc, (byte) (bc >> 8), (byte) (bc >> 16), (byte) (bc >> 24)};
                            s.send(new DatagramPacket(b, b.length, InetAddress.getByAddress(q), PORT));
                        }
                    } catch (Exception ignored) { }
                    s.close();
                } catch (Exception ignored) { }
            }
        }, "mesh-send").start();
    }

    private void loop() {
        byte[] buf = new byte[2048];
        while (run) {
            try {
                sock = new DatagramSocket(null);
                sock.setReuseAddress(true);
                sock.bind(new java.net.InetSocketAddress(PORT));
                sock.setBroadcast(true);
                while (run) {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    sock.receive(p);
                    try {
                        JSONObject o = new JSONObject(new String(p.getData(), 0, p.getLength(), "UTF-8"));
                        String v = o.getString("v"), d = o.getString("d"), e = o.getString("e");
                        long t = o.getLong("t");
                        if (d.equals(me) || !v.equals(vehicle())) continue;
                        if (Math.abs(System.currentTimeMillis() - t) > 5 * 60 * 1000L) continue;
                        if (!sign(v, d, t, e).equals(o.getString("h"))) continue;
                        if (MainActivity.inst != null) MainActivity.inst.jsCall("agjOnEvent", e);
                    } catch (Exception ignored) { }
                }
            } catch (Exception ex) {
                try { Thread.sleep(3000); } catch (InterruptedException ie) { return; }
            } finally {
                try { if (sock != null) sock.close(); } catch (Exception ignored) { }
            }
        }
    }
}
