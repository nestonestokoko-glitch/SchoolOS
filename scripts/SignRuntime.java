import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.Certificate;
import java.util.Base64;
import java.util.Locale;

/**
 * Signs an OTA schoolos-runtime.zip bundle using the same Android release keystore
 * (SCHOOLOS_KEYSTORE_PATH / SCHOOLOS_KEYSTORE_PASSWORD / SCHOOLOS_KEY_PASSWORD / SCHOOLOS_KEY_ALIAS)
 * and writes runtime-manifest.json for RuntimeUpdater.java.
 *
 * Usage:
 *   java scripts/SignRuntime.java <runtime.zip> <manifest.json> <runtimeVersion> <displayVersion> <minApkVersionCode> <downloadUrl> [notes]
 */
public class SignRuntime {
    public static void main(String[] args) throws Exception {
        if (args.length < 6) {
            throw new IllegalArgumentException(
                "Usage: java scripts/SignRuntime.java <runtime.zip> <manifest.json> <runtimeVersion> <displayVersion> <minApkVersionCode> <downloadUrl> [notes]"
            );
        }
        File zipFile = new File(args[0]);
        File manifestFile = new File(args[1]);
        long runtimeVersion = Long.parseLong(args[2].trim());
        String displayVersion = args[3].trim();
        int minApkVersionCode = Integer.parseInt(args[4].trim());
        String downloadUrl = args[5].trim();
        String notes = args.length >= 7 ? args[6].trim() : "SchoolOS app update";

        if (!zipFile.isFile()) throw new IllegalArgumentException("Runtime zip not found: " + zipFile);
        if (runtimeVersion <= 0) throw new IllegalArgumentException("runtimeVersion must be positive.");
        if (minApkVersionCode <= 0) throw new IllegalArgumentException("minApkVersionCode must be positive.");
        if (!downloadUrl.startsWith("https://")) throw new IllegalArgumentException("downloadUrl must use https://");

        String keystorePath = requiredEnv("SCHOOLOS_KEYSTORE_PATH");
        String storePassword = requiredEnv("SCHOOLOS_KEYSTORE_PASSWORD");
        String keyPassword = System.getenv("SCHOOLOS_KEY_PASSWORD");
        if (keyPassword == null || keyPassword.isEmpty()) keyPassword = storePassword;
        String alias = System.getenv("SCHOOLOS_KEY_ALIAS");
        if (alias == null || alias.trim().isEmpty()) alias = "schoolos-release";

        KeyStore keyStore = loadKeyStore(new File(keystorePath), storePassword.toCharArray());
        Key key = keyStore.getKey(alias, keyPassword.toCharArray());
        if (!(key instanceof PrivateKey)) {
            throw new IllegalStateException("Alias '" + alias + "' does not contain a private key.");
        }
        Certificate cert = keyStore.getCertificate(alias);
        if (cert == null) {
            throw new IllegalStateException("Alias '" + alias + "' does not contain a certificate.");
        }
        PrivateKey privateKey = (PrivateKey) key;
        PublicKey publicKey = cert.getPublicKey();
        String sigAlgorithm = signatureAlgorithm(publicKey.getAlgorithm());

        long size = zipFile.length();
        String sha256 = sha256Hex(zipFile);
        String payload = "SchoolOS-OTA-v1\n" + runtimeVersion + "\n" + minApkVersionCode + "\n" + size + "\n" + sha256;
        byte[] payloadBytes = payload.getBytes(StandardCharsets.UTF_8);

        Signature signer = Signature.getInstance(sigAlgorithm);
        signer.initSign(privateKey);
        signer.update(payloadBytes);
        byte[] signatureBytes = signer.sign();

        // Self-verify against the keystore certificate before publishing.
        Signature verifier = Signature.getInstance(sigAlgorithm);
        verifier.initVerify(publicKey);
        verifier.update(payloadBytes);
        if (!verifier.verify(signatureBytes)) {
            throw new IllegalStateException("Generated OTA signature failed self-verification.");
        }

        String signatureB64 = Base64.getEncoder().encodeToString(signatureBytes);
        String certSha256 = sha256Hex(cert.getEncoded());

        String json = "{\n"
            + "  \"schemaVersion\": 1,\n"
            + "  \"runtimeVersion\": " + runtimeVersion + ",\n"
            + "  \"displayVersion\": \"" + escapeJson(displayVersion) + "\",\n"
            + "  \"minApkVersionCode\": " + minApkVersionCode + ",\n"
            + "  \"size\": " + size + ",\n"
            + "  \"sha256\": \"" + sha256 + "\",\n"
            + "  \"url\": \"" + escapeJson(downloadUrl) + "\",\n"
            + "  \"notes\": \"" + escapeJson(notes) + "\",\n"
            + "  \"algorithm\": \"" + sigAlgorithm + "\",\n"
            + "  \"signature\": \"" + signatureB64 + "\"\n"
            + "}\n";

        File parent = manifestFile.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IllegalStateException("Cannot create manifest output directory: " + parent);
        }
        try (FileOutputStream out = new FileOutputStream(manifestFile)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
        }

        System.out.println("Signed runtime v" + runtimeVersion + " (" + size + " bytes, " + sigAlgorithm + ")");
        System.out.println("ZIP SHA-256: " + sha256);
        System.out.println("Cert SHA-256: " + certSha256);
        System.out.println("Manifest: " + manifestFile.getPath());
    }

    private static KeyStore loadKeyStore(File file, char[] password) throws Exception {
        String[] types = new String[] { "PKCS12", "JKS" };
        Exception last = null;
        for (String type : types) {
            try (FileInputStream in = new FileInputStream(file)) {
                KeyStore ks = KeyStore.getInstance(type);
                ks.load(in, password);
                return ks;
            } catch (Exception e) {
                last = e;
            }
        }
        throw new IllegalStateException("Could not load keystore " + file.getPath(), last);
    }

    private static String signatureAlgorithm(String keyAlg) {
        if ("RSA".equalsIgnoreCase(keyAlg)) return "SHA256withRSA";
        if ("EC".equalsIgnoreCase(keyAlg)) return "SHA256withECDSA";
        throw new IllegalArgumentException("Unsupported signing key algorithm: " + keyAlg);
    }

    private static String sha256Hex(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) md.update(buf, 0, n);
        }
        return toHex(md.digest());
    }

    private static String sha256Hex(byte[] bytes) throws Exception {
        return toHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    private static String toHex(byte[] digest) {
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return sb.toString();
    }

    private static String requiredEnv(String name) {
        String val = System.getenv(name);
        if (val == null || val.isEmpty()) throw new IllegalStateException("Missing environment variable: " + name);
        return val;
    }

    private static String escapeJson(String value) {
        StringBuilder sb = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.toString();
    }
}
