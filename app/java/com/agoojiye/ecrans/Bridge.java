package com.agoojiye.ecrans;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.provider.Settings;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Iterator;

/** Pont JavaScript : l'interface web parle à l'application par window.AGJ. */
public class Bridge {
    private final MainActivity a;
    private final SharedPreferences sp;

    Bridge(MainActivity a) {
        this.a = a;
        this.sp = a.getSharedPreferences("agj", Context.MODE_PRIVATE);
    }

    static JSONObject obj(String s) {
        try { return new JSONObject(s == null || s.isEmpty() ? "{}" : s); } catch (Exception e) { return new JSONObject(); }
    }

    /** Réglages locaux, avec par-dessus les réglages imposés à distance (« verrouillés »). */
    static JSONObject cfg(Context c) {
        return obj(mergedConfig(c));
    }

    static String mergedConfig(Context c) {
        SharedPreferences sp = c.getSharedPreferences("agj", Context.MODE_PRIVATE);
        // valeurs par défaut fixées à la fabrication de l'APK (adresse des mises à jour, numéro de véhicule…)
        JSONObject local = new JSONObject();
        try (java.io.InputStream in = c.getAssets().open("defaults.json")) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[2048]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            local = obj(o.toString("UTF-8"));
        } catch (Exception ignored) { }
        JSONObject mine = obj(sp.getString("config", "{}"));
        try {
            java.util.Iterator<String> it = mine.keys();
            while (it.hasNext()) { String k = it.next(); local.put(k, mine.get(k)); }
        } catch (Exception ignored) { }
        JSONObject remote = obj(sp.getString("remote_config", "{}"));
        JSONArray locked = new JSONArray();
        try { locked = new JSONArray(sp.getString("locked", "[]")); } catch (Exception ignored) { }
        try {
            for (int i = 0; i < locked.length(); i++) {
                String k = locked.getString(i);
                if (remote.has(k)) local.put(k, remote.get(k));
            }
            local.put("_locked", locked);
        } catch (Exception ignored) { }
        return local.toString();
    }

    @JavascriptInterface public String getConfig() { return mergedConfig(a); }

    @JavascriptInterface public void setConfig(String json) {
        JSONObject in = obj(json);
        in.remove("_locked");
        sp.edit().putString("config", in.toString()).apply();
    }

    @JavascriptInterface public String version() {
        try {
            PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), 0);
            JSONObject o = new JSONObject();
            o.put("versionName", pi.versionName);
            o.put("versionCode", Updater.versionCode(pi));
            o.put("ui", a.upd.currentUiVersion());
            o.put("deviceId", Settings.Secure.getString(a.getContentResolver(), Settings.Secure.ANDROID_ID));
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    @JavascriptInterface public void ready() { a.onUiReady(); }

    @JavascriptInterface public void startData(String mode) { a.hub.start(); }

    @JavascriptInterface public void stopData() { a.hub.stop(); }

    @JavascriptInterface public void checkUpdate() { a.upd.check(true); }

    @JavascriptInterface public void applyUi() { a.upd.applyUi(); }

    @JavascriptInterface public void installApk() { a.upd.installApk(); }

    @JavascriptInterface public void sendEvent(String json) { a.mesh.send(json); }

    @JavascriptInterface public void unlock() { a.runOnUiThread(new Runnable() { @Override public void run() { a.unlock(); } }); }

    @JavascriptInterface public void setBrightness(final float v) {
        a.runOnUiThread(new Runnable() {
            @Override public void run() {
                WindowManager.LayoutParams lp = a.getWindow().getAttributes();
                lp.screenBrightness = v;
                a.getWindow().setAttributes(lp);
            }
        });
    }

    @JavascriptInterface public String listBt() {
        JSONArray arr = new JSONArray();
        try {
            BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
            if (ad != null && ad.isEnabled()) {
                for (BluetoothDevice d : ad.getBondedDevices()) {
                    JSONObject o = new JSONObject();
                    o.put("name", d.getName() == null ? d.getAddress() : d.getName());
                    o.put("address", d.getAddress());
                    arr.put(o);
                }
            }
        } catch (Exception ignored) { }
        return arr.toString();
    }
}
