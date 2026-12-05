package com.agoojiye.ecrans;

import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Iterator;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Système de mise à jour. Le créateur publie un « manifest.json » signé (ECDSA P-256) à une adresse fixe.
 * L'application vérifie la signature avec la clé publique intégrée, puis peut recevoir :
 *   - une nouvelle interface (écrans, contenu, polices, vidéos) : archive zip, appliquée à l'arrêt, avec retour arrière automatique ;
 *   - de nouveaux réglages (imposés ou par défaut) ;
 *   - une nouvelle version de l'application (APK), installée à l'arrêt.
 */
public class Updater {
    private final Context ctx;
    private final SharedPreferences sp;
    private volatile boolean busy = false;

    Updater(Context c) {
        ctx = c;
        sp = c.getSharedPreferences("agj", Context.MODE_PRIVATE);
    }

    static long versionCode(PackageInfo pi) {
        return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    }

    /* ---------- interface courante ---------- */
    String uiUrl() {
        String cur = sp.getString("ui_current", "");
        if (!cur.isEmpty()) {
            File f = new File(ctx.getFilesDir(), "ui/" + cur + "/index.html");
            if (f.exists()) return "file://" + f.getAbsolutePath();
        }
        return "file:///android_asset/ui/index.html";
    }

    boolean isDownloadedCurrent() { return !sp.getString("ui_current", "").isEmpty(); }

    String currentUiVersion() {
        String cur = sp.getString("ui_current", "");
        if (!cur.isEmpty()) return cur;
        try (InputStream in = ctx.getAssets().open("ui/version.txt")) { return new String(readAll(in), "UTF-8").trim(); } catch (Exception e) { return "?"; }
    }

    void markGood() {
        sp.edit().remove("ui_pending").apply();
        if (!sp.getString("ui_staged", "").isEmpty()) report("{\"state\":\"ui_ready\"}");
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (sp.getLong("apk_staged_vc", 0) > versionCode(pi) && !sp.getString("apk_staged", "").isEmpty()) report("{\"state\":\"apk_ready\"}");
        } catch (Exception ignored) { }
    }

    void revert() {
        String bad = sp.getString("ui_current", "");
        String prev = sp.getString("ui_prev", "");
        sp.edit().putString("ui_current", prev).putString("ui_bad", bad).remove("ui_pending").apply();
        deleteDir(new File(ctx.getFilesDir(), "ui/" + bad));
        report("{\"state\":\"error\",\"msg\":\"nouvel écran refusé, retour à l'ancien\"}");
    }

    void applyUi() {
        android.util.Log.i("AGJ", "applyUi staged=" + sp.getString("ui_staged", ""));
        String st = sp.getString("ui_staged", "");
        if (st.isEmpty() || MainActivity.inst == null) return;
        sp.edit().putString("ui_prev", sp.getString("ui_current", "")).putString("ui_current", st).remove("ui_staged").putString("ui_pending", st).apply();
        MainActivity.inst.h.post(new Runnable() { @Override public void run() { if (MainActivity.inst != null) MainActivity.inst.loadUi(); } });
        cleanOld();
    }

    private void cleanOld() {
        File[] ds = new File(ctx.getFilesDir(), "ui").listFiles();
        if (ds == null) return;
        String keep1 = sp.getString("ui_current", ""), keep2 = sp.getString("ui_prev", ""), keep3 = sp.getString("ui_staged", "");
        for (File d : ds) if (!d.getName().equals(keep1) && !d.getName().equals(keep2) && !d.getName().equals(keep3)) deleteDir(d);
    }

    /* ---------- vérification ---------- */
    void report(String json) {
        android.util.Log.i("AGJ", "update: " + json);
        if (MainActivity.inst != null) MainActivity.inst.jsCall("agjOnUpdate", json);
    }

    void check(final boolean manual) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            @Override public void run() {
                try { doCheck(manual); }
                catch (Exception e) { report(state("error", e.getClass().getSimpleName() + (e.getMessage() == null ? "" : " : " + e.getMessage()))); }
                finally { busy = false; }
            }
        }, "update").start();
    }

    private String state(String s, String msg) {
        try { return new JSONObject().put("state", s).put("msg", msg).toString(); } catch (Exception e) { return "{}"; }
    }

    private void doCheck(boolean manual) throws Exception {
        String base = Bridge.cfg(ctx).optString("updateUrl", "").trim();
        if (base.isEmpty()) { if (manual) report(state("error", "adresse des mises à jour non réglée")); return; }
        byte[] man = fetch(base);
        byte[] sig = fetch(new URL(new URL(base), "manifest.sig").toString());
        if (!verify(man, Base64.decode(new String(sig, "UTF-8").trim(), Base64.DEFAULT))) { report(state("error", "signature invalide")); return; }
        JSONObject m = new JSONObject(new String(man, "UTF-8"));
        long seq = m.optLong("seq", 0);
        if (seq < sp.getLong("seq", 0)) { report(state("error", "manifeste plus ancien que le dernier reçu")); return; }
        sp.edit().putLong("seq", seq).apply();
        URL bu = new URL(base);
        boolean changed = false;

        // 1. réglages
        if (m.has("config")) {
            String cv = m.optString("config_version", String.valueOf(seq));
            JSONArray lk = m.optJSONArray("locked");
            sp.edit().putString("locked", lk == null ? "[]" : lk.toString()).putString("remote_config", m.getJSONObject("config").toString()).apply();
            if (!cv.equals(sp.getString("config_ver", ""))) {
                JSONObject local = Bridge.obj(sp.getString("config", "{}"));
                JSONObject rc = m.getJSONObject("config");
                Iterator<String> it = rc.keys();
                while (it.hasNext()) { String k = it.next(); local.put(k, rc.get(k)); }
                sp.edit().putString("config", local.toString()).putString("config_ver", cv).apply();
                report(state("config", ""));
                changed = true;
            }
        }

        PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);

        // 2. interface
        JSONObject ui = m.optJSONObject("ui");
        if (ui != null && !ui.optString("version").equals(currentUiVersion()) && !ui.optString("version").equals(sp.getString("ui_staged", "")) && !ui.optString("version").equals(sp.getString("ui_bad", ""))
                && ui.optLong("min_apk", 0) <= versionCode(pi)) {
            report(state("downloading", ""));
            File zip = new File(ctx.getCacheDir(), "ui.zip");
            String got = download(new URL(bu, ui.getString("url")).toString(), zip);
            if (!got.equalsIgnoreCase(ui.getString("sha256"))) { zip.delete(); throw new Exception("empreinte de l'écran incorrecte"); }
            String ver = ui.getString("version");
            if (!ver.matches("[A-Za-z0-9._-]{1,40}")) throw new Exception("version d'écran invalide");
            File dir = new File(ctx.getFilesDir(), "ui/" + ver);
            deleteDir(dir);
            unzip(zip, dir);
            zip.delete();
            if (!new File(dir, "index.html").exists()) { deleteDir(dir); throw new Exception("archive sans index.html"); }
            sp.edit().putString("ui_staged", ver).apply();
            report("{\"state\":\"ui_ready\",\"ui\":\"" + ver + "\"}");
            changed = true;
        }

        // 3. application
        JSONObject apk = m.optJSONObject("apk");
        if (apk != null && apk.optLong("versionCode", 0) > versionCode(pi) && apk.optLong("versionCode", 0) != sp.getLong("apk_staged_vc", 0)) {
            report(state("downloading", ""));
            File f = new File(ctx.getFilesDir(), "apk/agj-" + apk.getLong("versionCode") + ".apk");
            f.getParentFile().mkdirs();
            String got = download(new URL(bu, apk.getString("url")).toString(), f);
            if (!got.equalsIgnoreCase(apk.getString("sha256"))) { f.delete(); throw new Exception("empreinte de l'application incorrecte"); }
            PackageInfo ai = ctx.getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(), 0);
            if (ai == null || !ctx.getPackageName().equals(ai.packageName) || versionCode(ai) <= versionCode(pi)) { f.delete(); throw new Exception("APK incompatible"); }
            sp.edit().putString("apk_staged", f.getAbsolutePath()).putLong("apk_staged_vc", apk.getLong("versionCode")).apply();
            report("{\"state\":\"apk_ready\",\"apk\":\"" + apk.optString("versionName") + "\"}");
            changed = true;
        } else if (apk != null && apk.optLong("versionCode", 0) > versionCode(pi)) {
            report("{\"state\":\"apk_ready\"}");
            changed = true;
        }
        if (!changed) report(state("uptodate", m.optString("message", "")));
    }

    /* ---------- installation de l'APK ---------- */
    void installApk() {
        android.util.Log.i("AGJ", "installApk staged=" + sp.getString("apk_staged", ""));
        try {
            String path = sp.getString("apk_staged", "");
            File f = new File(path);
            if (path.isEmpty() || !f.exists()) { report(state("error", "aucun APK prêt")); return; }
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            boolean owner = dpm != null && dpm.isDeviceOwnerApp(ctx.getPackageName());
            if (!owner && Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                report(state("error", "autoriser l'installation d'applications pour AGJ Écrans"));
                return;
            }
            PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(ctx.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = pi.createSession(p);
            PackageInstaller.Session s = pi.openSession(id);
            try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("agj.apk", 0, f.length())) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            Intent it = new Intent(ctx, InstallReceiver.class).setAction("com.agoojiye.ecrans.INSTALL");
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(ctx, id, it, flags).getIntentSender());
        } catch (Exception e) {
            report(state("error", "installation : " + e.getMessage()));
        }
    }

    /* ---------- outils ---------- */
    private boolean verify(byte[] data, byte[] sig) throws Exception {
        String pub;
        try (InputStream in = ctx.getAssets().open("pubkey.txt")) { pub = new String(readAll(in), "UTF-8").trim(); }
        PublicKey pk = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(pub, Base64.DEFAULT)));
        Signature s = Signature.getInstance("SHA256withECDSA");
        s.initVerify(pk);
        s.update(data);
        return s.verify(sig);
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return o.toByteArray();
    }

    private HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setInstanceFollowRedirects(true);
        if (c.getResponseCode() / 100 != 2) throw new Exception("HTTP " + c.getResponseCode());
        return c;
    }

    private byte[] fetch(String url) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = new BufferedInputStream(c.getInputStream())) { return readAll(in); } finally { c.disconnect(); }
    }

    private String download(String url, File dest) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        HttpURLConnection c = open(url);
        try (InputStream in = new BufferedInputStream(c.getInputStream()); OutputStream out = new FileOutputStream(dest)) {
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) { md.update(b, 0, n); out.write(b, 0, n); }
        } finally { c.disconnect(); }
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private void unzip(File zip, File dir) throws Exception {
        dir.mkdirs();
        String root = dir.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                File out = new File(dir, e.getName());
                if (!out.getCanonicalPath().startsWith(root)) throw new Exception("archive dangereuse");
                if (e.isDirectory()) { out.mkdirs(); continue; }
                out.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(out)) {
                    byte[] b = new byte[65536];
                    int n;
                    while ((n = z.read(b)) > 0) o.write(b, 0, n);
                }
            }
        }
    }

    private static void deleteDir(File d) {
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) deleteDir(f);
        d.delete();
    }
}
