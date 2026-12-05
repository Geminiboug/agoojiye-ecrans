import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.spec.*;
import java.util.*;
import java.util.zip.*;

/**
 * Outil du créateur : génère la clé de signature et prépare les paquets de mise à jour.
 *
 *   java tools/Fleet.java genkey
 *   java tools/Fleet.java pack ui=ui uiversion=1.0.1 [apk=build/agj.apk apkcode=2 apkname=1.1.0]
 *                              [config=config.json locked=fn,ligne] [message="texte"] [min_apk=1] [out=dist]
 *
 * Le dossier "dist" obtenu (manifest.json, manifest.sig, ui-X.zip, agj-N.apk) se publie tel quel sur n'importe quel hébergement web.
 */
public class Fleet {
    public static void main(String[] a) throws Exception {
        if (a.length == 0) { System.out.println("commandes : genkey | pack"); return; }
        Map<String, String> o = new HashMap<>();
        for (int i = 1; i < a.length; i++) { int e = a[i].indexOf('='); if (e > 0) o.put(a[i].substring(0, e), a[i].substring(e + 1)); }
        if (a[0].equals("genkey")) genkey(); else if (a[0].equals("pack")) pack(o); else System.out.println("commande inconnue");
    }

    static void genkey() throws Exception {
        Path dir = Paths.get("keys"); Files.createDirectories(dir);
        if (Files.exists(dir.resolve("fleet.key"))) { System.out.println("keys/fleet.key existe déjà : rien changé."); return; }
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair kp = g.generateKeyPair();
        Files.write(dir.resolve("fleet.key"), Base64.getEncoder().encode(kp.getPrivate().getEncoded()));
        Files.write(dir.resolve("fleet.pub"), Base64.getEncoder().encode(kp.getPublic().getEncoded()));
        System.out.println("Clé créée dans keys/. SAUVEGARDEZ keys/fleet.key (clé privée) : sans elle plus aucune mise à jour n'est possible.");
        System.out.println("Reconstruisez l'APK pour y intégrer keys/fleet.pub.");
    }

    static String sha(Path p) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = Files.newInputStream(p)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        StringBuilder sb = new StringBuilder(); for (byte x : md.digest()) sb.append(String.format("%02x", x)); return sb.toString();
    }

    static String q(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }

    static void pack(Map<String, String> o) throws Exception {
        Path out = Paths.get(o.getOrDefault("out", "dist")); Files.createDirectories(out);
        List<String> parts = new ArrayList<>();
        parts.add("\"seq\":" + (System.currentTimeMillis() / 1000));
        if (o.containsKey("message")) parts.add("\"message\":" + q(o.get("message")));
        if (o.containsKey("uiversion")) {
            Path ui = Paths.get(o.getOrDefault("ui", "ui")); String v = o.get("uiversion");
            Files.write(ui.resolve("version.txt"), v.getBytes(StandardCharsets.UTF_8));
            Path zip = out.resolve("ui-" + v + ".zip");
            try (ZipOutputStream z = new ZipOutputStream(Files.newOutputStream(zip)); java.util.stream.Stream<Path> w = Files.walk(ui)) {
                for (Path p : (Iterable<Path>) w.filter(Files::isRegularFile)::iterator) {
                    z.putNextEntry(new ZipEntry(ui.relativize(p).toString().replace('\\', '/'))); Files.copy(p, z); z.closeEntry();
                }
            }
            parts.add("\"ui\":{\"version\":" + q(v) + ",\"url\":" + q("ui-" + v + ".zip") + ",\"sha256\":" + q(sha(zip)) + ",\"min_apk\":" + o.getOrDefault("min_apk", "1") + "}");
        }
        if (o.containsKey("apk")) {
            String code = o.get("apkcode"); Path f = out.resolve("agj-" + code + ".apk");
            Files.copy(Paths.get(o.get("apk")), f, StandardCopyOption.REPLACE_EXISTING);
            parts.add("\"apk\":{\"versionCode\":" + code + ",\"versionName\":" + q(o.getOrDefault("apkname", code)) + ",\"url\":" + q(f.getFileName().toString()) + ",\"sha256\":" + q(sha(f)) + "}");
        }
        if (o.containsKey("config")) {
            String c = new String(Files.readAllBytes(Paths.get(o.get("config"))), StandardCharsets.UTF_8).trim();
            parts.add("\"config\":" + c + ",\"config_version\":" + q(String.valueOf(System.currentTimeMillis() / 1000)));
            StringBuilder l = new StringBuilder();
            for (String k : o.getOrDefault("locked", "").split(",")) if (!k.isEmpty()) l.append(l.length() > 0 ? "," : "").append(q(k.trim()));
            parts.add("\"locked\":[" + l + "]");
        }
        byte[] man = ("{" + String.join(",", parts) + "}").getBytes(StandardCharsets.UTF_8);
        Files.write(out.resolve("manifest.json"), man);
        byte[] kb = Base64.getDecoder().decode(new String(Files.readAllBytes(Paths.get("keys/fleet.key")), StandardCharsets.UTF_8).trim());
        PrivateKey pk = KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(kb));
        Signature s = Signature.getInstance("SHA256withECDSA"); s.initSign(pk); s.update(man);
        Files.write(out.resolve("manifest.sig"), Base64.getEncoder().encode(s.sign()));
        System.out.println("Paquet prêt dans " + out + " : publiez tout le dossier à l'adresse de mise à jour des écrans.");
        System.out.println(new String(man, StandardCharsets.UTF_8));
    }
}
