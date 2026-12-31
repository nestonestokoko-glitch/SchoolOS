package com.schoolos.mobile;

import android.app.AlertDialog;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.Base64;
import java.util.Locale;
import org.json.JSONObject;

final class RuntimeUpdater {
    private static final String MANIFEST_URL =
        "https://github.com/nestonestokoko-glitch/SchoolOS/releases/download/runtime-latest/runtime-manifest.json";
    private static final long MAX_MANIFEST_BYTES = 64 * 1024;
    private static final long MAX_ARCHIVE_BYTES = 150L * 1024L * 1024L;
    private static final int MAX_REDIRECTS = 5;

    private final MainActivity activity;
    private volatile boolean cancelled;
    private long lastCheckAt;
    private boolean checking;
    private boolean downloadStarted;
    private boolean dialogVisible;
    private AlertDialog progressDialog;
    private ProgressBar progressBar;
    private TextView progressText;

    private static final class Manifest {
        final long runtimeVersion;
        final String displayVersion;
        final long minApkVersionCode;
        final long size;
        final String sha256;
        final String url;
        final String notes;
        final String signature;

        Manifest(long runtimeVersion, String displayVersion, long minApkVersionCode, long size,
                 String sha256, String url, String notes, String signature) {
            this.runtimeVersion = runtimeVersion;
            this.displayVersion = displayVersion;
            this.minApkVersionCode = minApkVersionCode;
            this.size = size;
            this.sha256 = sha256;
            this.url = url;
            this.notes = notes;
            this.signature = signature;
        }
    }

    RuntimeUpdater(MainActivity activity) {
        this.activity = activity;
    }

    void checkForUpdates() {
        long now = System.currentTimeMillis();
        if (activity.isFinishing() || checking || downloadStarted || dialogVisible || now - lastCheckAt < 5 * 60 * 1000L) return;
        checking = true;
        lastCheckAt = now;
        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                connection = openSafeHttps(MANIFEST_URL);
                if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
                String json = readUtf8Limited(connection.getInputStream(), MAX_MANIFEST_BYTES);
                Manifest manifest = parseManifest(json);
                long apkCode = LocalServer.installedVersionCode(activity);
                long activeVersion = LocalServer.activeRuntimeVersion(activity);
                long failedVersion = LocalServer.failedOtaVersion(activity);
                if (manifest.minApkVersionCode > apkCode) return;
                if (manifest.runtimeVersion <= activeVersion || manifest.runtimeVersion == failedVersion) return;
                if (!verifyAgainstInstalledApp(manifest.runtimeVersion, manifest.minApkVersionCode, manifest.size, manifest.sha256, manifest.signature)) {
                    android.util.Log.w("SchoolOS", "Rejected OTA manifest with invalid signature.");
                    return;
                }
                activity.runOnUiThread(() -> showUpdatePrompt(manifest));
            } catch (Exception error) {
                lastCheckAt = 0;
                android.util.Log.i("SchoolOS", "OTA update check unavailable", error);
            } finally {
                checking = false;
                if (connection != null) connection.disconnect();
            }
        }, "SchoolOS OTA check").start();
    }

    private void showUpdatePrompt(Manifest manifest) {
        if (activity.isFinishing() || dialogVisible || downloadStarted) return;
        dialogVisible = true;
        String sizeText = String.format(Locale.ROOT, "%.1f MB", manifest.size / (1024.0 * 1024.0));
        StringBuilder message = new StringBuilder();
        message.append("Version ").append(manifest.displayVersion).append(" (").append(sizeText)
            .append(") updates SchoolOS inside the app. Your school data stays safe and no Android installer is needed.");
        if (!manifest.notes.isEmpty()) message.append("\n\n").append(manifest.notes);
        new AlertDialog.Builder(activity)
            .setTitle("SchoolOS update available")
            .setMessage(message.toString())
            .setPositiveButton("Update now", (dialog, which) -> {
                dialogVisible = false;
                downloadAndApply(manifest);
            })
            .setNegativeButton("Later", (dialog, which) -> dialogVisible = false)
            .setOnCancelListener(dialog -> dialogVisible = false)
            .show();
    }

    private void downloadAndApply(Manifest manifest) {
        if (downloadStarted) return;
        downloadStarted = true;
        cancelled = false;
        showProgress();
        new Thread(() -> {
            HttpURLConnection connection = null;
            File zipFile = new File(new File(activity.getFilesDir(), "ota"), "runtime-download.zip");
            String targetDirName = "ota-runtime-" + manifest.runtimeVersion;
            File targetDir = new File(activity.getFilesDir(), targetDirName);
            try {
                File otaDir = zipFile.getParentFile();
                if (otaDir == null || (!otaDir.isDirectory() && !otaDir.mkdirs())) throw new Exception("Cannot create update storage.");
                connection = openSafeHttps(manifest.url);
                if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) throw new Exception("Could not download the SchoolOS update.");
                long total = connection.getContentLengthLong() > 0 ? connection.getContentLengthLong() : manifest.size;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloaded = 0;
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(zipFile)) {
                    byte[] buffer = new byte[65536];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        if (cancelled) throw new Exception("Download cancelled.");
                        downloaded += read;
                        if (downloaded > MAX_ARCHIVE_BYTES || downloaded > manifest.size) {
                            throw new Exception("Update package size did not match the signed manifest.");
                        }
                        digest.update(buffer, 0, read);
                        output.write(buffer, 0, read);
                        if (total > 0) {
                            int progress = (int) Math.min(100, downloaded * 100 / total);
                            activity.runOnUiThread(() -> updateProgress(progress, progress + "% downloaded"));
                        }
                    }
                    output.getFD().sync();
                }
                String actualSha256 = toHex(digest.digest());
                if (downloaded != manifest.size || !actualSha256.equals(manifest.sha256)) {
                    throw new Exception("The downloaded update failed integrity verification.");
                }
                if (!verifyAgainstInstalledApp(manifest.runtimeVersion, manifest.minApkVersionCode, downloaded, actualSha256, manifest.signature)) {
                    throw new Exception("The downloaded update failed signature verification.");
                }
                activity.runOnUiThread(() -> updateProgress(100, "Installing update inside SchoolOS…"));
                if (targetDir.exists()) LocalServer.removeTree(targetDir);
                if (!targetDir.mkdirs()) throw new Exception("Cannot prepare update directory.");
                try (FileInputStream in = new FileInputStream(zipFile)) {
                    LocalServer.extractZip(in, targetDir);
                }
                if (!new File(targetDir, "launcher.cjs").isFile()
                    || !new File(targetDir, "server.js").isFile()
                    || !new File(targetDir, "database/offline-schema.sql").isFile()) {
                    throw new Exception("The update archive is incomplete.");
                }
                if (!new File(targetDir, ".complete").createNewFile()) throw new Exception("Cannot finalize update.");
                LocalServer.activateOta(activity, manifest.runtimeVersion, targetDirName, manifest.minApkVersionCode);
                if (zipFile.exists()) zipFile.delete();
                activity.runOnUiThread(() -> {
                    dismissProgress();
                    activity.restartWorkspaceForUpdate();
                });
            } catch (Exception error) {
                android.util.Log.e("SchoolOS", "OTA update failed", error);
                if (zipFile.exists()) zipFile.delete();
                if (targetDir.exists()) {
                    try { LocalServer.removeTree(targetDir); } catch (Exception ignored) { }
                }
                activity.runOnUiThread(() -> finishProgress(error.getMessage() == null ? "Could not apply the update." : error.getMessage()));
            } finally {
                if (connection != null) connection.disconnect();
            }
        }, "SchoolOS OTA download").start();
    }

    private boolean verifyAgainstInstalledApp(long runtimeVersion, long minApkVersionCode, long size, String sha256, String signatureB64) throws Exception {
        PackageManager pm = activity.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
        PackageInfo installed = pm.getPackageInfo(activity.getPackageName(), flags);
        Signature[] signers = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && installed.signingInfo != null)
            ? installed.signingInfo.getApkContentsSigners()
            : installed.signatures;
        if (signers == null || signers.length == 0) return false;
        CertificateFactory factory = CertificateFactory.getInstance("X.509");
        for (Signature signer : signers) {
            try {
                PublicKey key = factory.generateCertificate(new ByteArrayInputStream(signer.toByteArray())).getPublicKey();
                if (verifySignature(key, runtimeVersion, minApkVersionCode, size, sha256, signatureB64)) return true;
            } catch (Exception ignored) { }
        }
        return false;
    }

    static boolean verifySignature(PublicKey key, long runtimeVersion, long minApkVersionCode,
                                   long size, String sha256, String signatureB64) throws Exception {
        String alg = key.getAlgorithm();
        String sigAlg;
        if ("RSA".equalsIgnoreCase(alg)) sigAlg = "SHA256withRSA";
        else if ("EC".equalsIgnoreCase(alg)) sigAlg = "SHA256withECDSA";
        else return false;
        String payload = "SchoolOS-OTA-v1\n" + runtimeVersion + "\n" + minApkVersionCode + "\n" + size + "\n" + sha256;
        byte[] sigBytes = Base64.getDecoder().decode(signatureB64);
        java.security.Signature verifier = java.security.Signature.getInstance(sigAlg);
        verifier.initVerify(key);
        verifier.update(payload.getBytes(StandardCharsets.UTF_8));
        return verifier.verify(sigBytes);
    }

    private static Manifest parseManifest(String raw) throws Exception {
        JSONObject obj = new JSONObject(raw);
        if (obj.optInt("schemaVersion", 0) != 1) throw new Exception("Unsupported update manifest version.");
        long runtimeVersion = obj.optLong("runtimeVersion", 0L);
        long minApkVersionCode = obj.optLong("minApkVersionCode", 0L);
        long size = obj.optLong("size", 0L);
        String displayVersion = obj.optString("displayVersion", String.valueOf(runtimeVersion)).trim();
        String sha256 = obj.optString("sha256", "").trim().toLowerCase(Locale.ROOT);
        String url = obj.optString("url", "").trim();
        String notes = obj.optString("notes", "").trim();
        String signature = obj.optString("signature", "").trim();
        if (runtimeVersion <= 0L || minApkVersionCode <= 0L || size <= 0L || size > MAX_ARCHIVE_BYTES) {
            throw new Exception("Invalid update manifest bounds.");
        }
        if (!sha256.matches("[a-f0-9]{64}") || signature.isEmpty()) throw new Exception("Invalid update manifest integrity fields.");
        if (!isAllowedUrl(url)) throw new Exception("Update download host is not permitted.");
        if (notes.length() > 400) notes = notes.substring(0, 400);
        return new Manifest(runtimeVersion, displayVersion, minApkVersionCode, size, sha256, url, notes, signature);
    }

    private static HttpURLConnection openSafeHttps(String initialUrl) throws Exception {
        String current = initialUrl;
        for (int i = 0; i <= MAX_REDIRECTS; i++) {
            if (!isAllowedUrl(current)) throw new Exception("Update host is not allowed.");
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "SchoolOS-Android-Updater");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) throw new Exception("Update redirect missing target.");
                current = new URL(new URL(current), location).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Too many update redirects.");
    }

    private static boolean isAllowedUrl(String raw) {
        try {
            URL parsed = new URL(raw);
            String host = parsed.getHost().toLowerCase(Locale.ROOT);
            return "https".equalsIgnoreCase(parsed.getProtocol())
                && (host.equals("github.com") || host.endsWith(".githubusercontent.com"));
        } catch (Exception error) {
            return false;
        }
    }

    private static String readUtf8Limited(InputStream input, long limit) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        long total = 0;
        int n;
        while ((n = input.read(buf)) != -1) {
            total += n;
            if (total > limit) throw new Exception("Update manifest too large.");
            out.write(buf, 0, n);
        }
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private static String toHex(byte[] digest) {
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return sb.toString();
    }

    private void showProgress() {
        LinearLayout content = new LinearLayout(activity);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(24), dp(12), dp(24), dp(8));
        content.setGravity(Gravity.CENTER_VERTICAL);
        progressText = new TextView(activity);
        progressText.setText("Connecting to GitHub…");
        progressText.setTextSize(15);
        progressBar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setIndeterminate(true);
        LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(-1, dp(8));
        barParams.topMargin = dp(16);
        content.addView(progressText, new LinearLayout.LayoutParams(-1, -2));
        content.addView(progressBar, barParams);
        progressDialog = new AlertDialog.Builder(activity)
            .setTitle("Updating SchoolOS")
            .setView(content)
            .setNegativeButton("Cancel", (dialog, which) -> { cancelled = true; })
            .create();
        progressDialog.setCanceledOnTouchOutside(false);
        progressDialog.show();
    }

    private void updateProgress(int progress, String text) {
        if (progressDialog == null || !progressDialog.isShowing()) return;
        progressText.setText(text);
        if (progress > 0) {
            progressBar.setIndeterminate(false);
            progressBar.setProgress(progress);
        }
    }

    private void dismissProgress() {
        if (progressDialog != null && progressDialog.isShowing()) progressDialog.dismiss();
        progressDialog = null;
        downloadStarted = false;
    }

    private void finishProgress(String message) {
        dismissProgress();
        if (!activity.isFinishing() && !cancelled) {
            new AlertDialog.Builder(activity).setTitle("SchoolOS update").setMessage(message).setPositiveButton("OK", null).show();
        }
    }

    private int dp(int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }
}
