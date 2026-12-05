package com.agoojiye.ecrans;

import android.Manifest;
import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Coque native : plein écran, WebView locale, données, mises à jour, réseau entre écrans. */
public class MainActivity extends Activity {
    static MainActivity inst;
    WebView web;
    final Handler h = new Handler(Looper.getMainLooper());
    Bridge bridge;
    DataHub hub;
    Updater upd;
    Mesh mesh;
    volatile boolean uiReady = false;

    private final Runnable guard = new Runnable() {
        @Override public void run() {
            // Une interface téléchargée qui ne démarre pas est abandonnée : retour à la précédente.
            if (!uiReady && upd.isDownloadedCurrent()) {
                upd.revert();
                loadUi();
            }
        }
    };
    private final Runnable periodic = new Runnable() {
        @Override public void run() {
            upd.check(false);
            h.postDelayed(this, 15 * 60 * 1000L);
        }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        inst = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070d28"));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                android.util.Log.i("AGJ", "js: " + m.message() + " (" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !"file".equals(r.getUrl().getScheme());
            }
        });
        upd = new Updater(this);
        hub = new DataHub(this);
        mesh = new Mesh(this);
        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "AGJ");
        hideBars();
        kiosk();
        askPermissions();
        loadUi();
        mesh.start();
        h.postDelayed(periodic, 30 * 1000L);
    }

    void loadUi() {
        uiReady = false;
        web.loadUrl(upd.uiUrl());
        h.removeCallbacks(guard);
        h.postDelayed(guard, 12000);
    }

    void onUiReady() {
        uiReady = true;
        h.removeCallbacks(guard);
        upd.markGood();
    }

    void js(final String code) {
        h.post(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    void jsCall(String fn, String json) {
        js("window." + fn + " && window." + fn + "(" + JSONObject.quote(json) + ")");
    }

    void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    /** Mode kiosque si l'application est « propriétaire de l'appareil ». */
    void kiosk() {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
                dpm.setLockTaskPackages(new ComponentName(this, AdminReceiver.class), new String[]{getPackageName()});
                startLockTask();
            }
        } catch (Exception ignored) { }
    }

    void unlock() {
        try { stopLockTask(); } catch (Exception ignored) { }
    }

    void askPermissions() {
        if (Build.VERSION.SDK_INT < 23) return;
        List<String> need = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) need.add(Manifest.permission.ACCESS_FINE_LOCATION);
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) need.add(Manifest.permission.BLUETOOTH_CONNECT);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 7);
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        hub.restart();
    }

    @Override public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) hideBars();
    }

    @Override public void onBackPressed() { /* bloqué : écran dédié */ }

    @Override protected void onDestroy() {
        super.onDestroy();
        hub.stop();
        mesh.stop();
        h.removeCallbacksAndMessages(null);
        inst = null;
    }
}
