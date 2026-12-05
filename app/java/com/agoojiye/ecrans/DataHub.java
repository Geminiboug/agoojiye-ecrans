package com.agoojiye.ecrans;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONArray;
import java.util.concurrent.ConcurrentHashMap;

import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

/**
 * Données réelles du véhicule : vitesse et position par GPS, vitesse et batterie par boîtier OBD-II (Bluetooth ELM327).
 * Les valeurs sont envoyées à l'interface chaque seconde. En mode simulation, ce bloc est arrêté.
 */
public class DataHub implements LocationListener {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final Context ctx;
    private final SharedPreferences sp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private volatile boolean run = false;
    private volatile double lat = Double.NaN, lon = Double.NaN, gpsKmh = 0, obdKmh = -1, soc = -1;
    private volatile long gpsT = 0, obdT = 0, socT = 0;
    private Thread obd;
    private LocationManager lm;
    /** Mesures supplémentaires lues sur le véhicule : clé → {valeur, heure}. */
    private final ConcurrentHashMap<String, double[]> extra = new ConcurrentHashMap<String, double[]>();

    DataHub(Context c) {
        ctx = c;
        sp = c.getSharedPreferences("agj", Context.MODE_PRIVATE);
    }

    private final Runnable push = new Runnable() {
        @Override public void run() {
            if (!run) return;
            try {
                long now = System.currentTimeMillis();
                boolean obdOk = obdT > now - 3000 && obdKmh >= 0;
                boolean gpsOk = gpsT > now - 5000 && !Double.isNaN(lat);
                double v = obdOk ? obdKmh : (gpsOk ? gpsKmh : 0);
                if (v < 1.5) v = 0;
                JSONObject o = new JSONObject();
                o.put("speed", v);
                o.put("lat", gpsOk ? lat : JSONObject.NULL);
                o.put("lon", gpsOk ? lon : JSONObject.NULL);
                o.put("soc", (socT > now - 15000 && soc >= 0) ? soc : JSONObject.NULL);
                o.put("src", obdOk ? "OBD" : "GPS");
                JSONObject x = new JSONObject(), fl = new JSONObject();
                for (java.util.Map.Entry<String, double[]> e : extra.entrySet()) {
                    if (e.getValue()[1] < now - 8000) continue;
                    String k = e.getKey();
                    if (k.startsWith("f_")) fl.put(k.substring(2), e.getValue()[0] != 0);
                    else if (k.equals("gear")) x.put("gear", gearName((int) e.getValue()[0]));
                    else x.put(k, e.getValue()[0]);
                }
                x.put("f", fl);
                o.put("x", x);
                if (MainActivity.inst != null) MainActivity.inst.jsCall("agjOnData", o.toString());
            } catch (Exception ignored) { }
            h.postDelayed(this, 1000);
        }
    };

    synchronized void start() {
        if (run) return;
        run = true;
        startGps();
        obd = new Thread(new Runnable() { @Override public void run() { obdLoop(); } }, "obd");
        obd.setDaemon(true);
        obd.start();
        h.post(push);
    }

    synchronized void stop() {
        run = false;
        h.removeCallbacks(push);
        try { if (lm != null) lm.removeUpdates(this); } catch (Exception ignored) { }
        if (obd != null) obd.interrupt();
        obd = null;
    }

    void restart() {
        if (run) { stop(); start(); }
    }

    private boolean has(String perm) {
        return Build.VERSION.SDK_INT < 23 || ctx.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    private void startGps() {
        try {
            if (!has(Manifest.permission.ACCESS_FINE_LOCATION)) return;
            lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            if (lm != null && lm.isProviderEnabled(LocationManager.GPS_PROVIDER))
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, Looper.getMainLooper());
        } catch (Exception ignored) { }
    }

    @Override public void onLocationChanged(Location l) {
        lat = l.getLatitude();
        lon = l.getLongitude();
        gpsKmh = l.hasSpeed() ? l.getSpeed() * 3.6 : 0;
        gpsT = System.currentTimeMillis();
    }
    @Override public void onStatusChanged(String p, int s, Bundle e) { }
    @Override public void onProviderEnabled(String p) { startGps(); }
    @Override public void onProviderDisabled(String p) { }

    /* ---------- OBD-II ---------- */
    private String cmd(InputStream in, OutputStream out, String c) throws Exception {
        out.write((c + "\r").getBytes());
        out.flush();
        StringBuilder sb = new StringBuilder();
        long end = System.currentTimeMillis() + 2500;
        while (System.currentTimeMillis() < end) {
            if (in.available() > 0) {
                int b = in.read();
                if (b == '>') break;
                sb.append((char) b);
            } else Thread.sleep(15);
        }
        return sb.toString().replaceAll("[\\s\\r\\n]", "").toUpperCase();
    }

    /** Cherche « tête » dans la réponse et lit n octets hexadécimaux juste après. -1 si absent. */
    private int[] bytes(String r, String head, int n) {
        int i = r.indexOf(head);
        if (i < 0 || r.length() < i + head.length() + 2 * n) return null;
        int[] v = new int[n];
        try {
            for (int k = 0; k < n; k++) v[k] = Integer.parseInt(r.substring(i + head.length() + 2 * k, i + head.length() + 2 * k + 2), 16);
        } catch (Exception e) { return null; }
        return v;
    }

    private static String gearName(int g) {
        switch (g) { case 0: return "P"; case 1: return "R"; case 2: return "N"; case 3: return "D"; default: return "—"; }
    }

    /**
     * Mesures du groupe motopropulseur, décrites par la config « obdPids » (modifiable à distance), par ex. :
     * [{"k":"volt","cmd":"220101","n":2,"s":0.1,"o":0,"p":3}] — k : clé (volt, amp, mt, rpm, cons, bt, gear, kw, f_eco…),
     * cmd : requête, n : nombre d’octets, p : position du 1er octet après l’en-tête, s : échelle, o : décalage.
     * Par défaut : régime moteur standard (010C).
     */
    private void readExtras(InputStream in, OutputStream out, JSONObject cf) {
        JSONArray a = cf.optJSONArray("obdPids");
        if (a == null) {
            try { a = new JSONArray("[{\"k\":\"rpm\",\"cmd\":\"010C\",\"n\":2,\"s\":0.25}]"); } catch (Exception e) { return; }
        }
        for (int i = 0; i < a.length(); i++) {
            try {
                JSONObject p = a.getJSONObject(i);
                String c = p.getString("cmd").toUpperCase();
                int n = p.optInt("n", 1), skip = p.optInt("p", 0);
                String head = String.format("%02X", Integer.parseInt(c.substring(0, 2), 16) + 0x40) + c.substring(2);
                int[] b = bytes(cmd(in, out, c), head, skip + n);
                if (b == null) continue;
                double v = 0;
                for (int k = 0; k < n; k++) v = v * 256 + b[skip + k];
                v = v * p.optDouble("s", 1) + p.optDouble("o", 0);
                extra.put(p.getString("k"), new double[]{v, System.currentTimeMillis()});
            } catch (Exception ignored) { }
        }
    }

    private void obdLoop() {
        while (run && !Thread.currentThread().isInterrupted()) {
            BluetoothSocket s = null;
            try {
                String addr = Bridge.cfg(ctx).optString("obd", "");
                if (addr.isEmpty() || !has(Build.VERSION.SDK_INT >= 31 ? Manifest.permission.BLUETOOTH_CONNECT : Manifest.permission.BLUETOOTH)) { Thread.sleep(5000); continue; }
                BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
                if (ad == null || !ad.isEnabled()) { Thread.sleep(5000); continue; }
                BluetoothDevice d = ad.getRemoteDevice(addr);
                ad.cancelDiscovery();
                s = d.createRfcommSocketToServiceRecord(SPP);
                s.connect();
                InputStream in = s.getInputStream();
                OutputStream out = s.getOutputStream();
                for (String c : new String[]{"ATZ", "ATE0", "ATL0", "ATS0", "ATSP0"}) cmd(in, out, c);
                int n = 0;
                while (run) {
                    JSONObject cf = Bridge.cfg(ctx);
                    String r = cmd(in, out, "010D");
                    int[] v = bytes(r, "410D", 1);
                    if (v != null) { obdKmh = v[0]; obdT = System.currentTimeMillis(); }
                    if (n++ % 4 == 0) {
                        // Niveau de batterie : la commande dépend du constructeur (réglable à distance : obdSocCmd, obdSocScale).
                        String c = cf.optString("obdSocCmd", "015B");
                        String head = "41" + c.substring(2);
                        int[] b = bytes(r = cmd(in, out, c), head, 1);
                        if (b != null) { soc = Math.min(100, b[0] * cf.optDouble("obdSocScale", 100.0 / 255.0)); socT = System.currentTimeMillis(); }
                    }
                    if (n % 4 == 2) readExtras(in, out, cf);
                    Thread.sleep(250);
                }
            } catch (InterruptedException ie) {
                break;
            } catch (Exception e) {
                try { Thread.sleep(5000); } catch (InterruptedException ie) { break; }
            } finally {
                try { if (s != null) s.close(); } catch (Exception ignored) { }
            }
        }
    }
}
