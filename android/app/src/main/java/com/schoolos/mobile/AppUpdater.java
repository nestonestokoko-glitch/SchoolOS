package com.schoolos.mobile;

import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.provider.Settings;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class AppUpdater {
    static final int INSTALL_PERMISSION_REQUEST = 44;
    private static final String RELEASES_URL = "https://github.com/nestonestokoko-glitch/SchoolOS/releases/latest";
    private static final String APK_BASE = "https://github.com/nestonestokoko-glitch/SchoolOS/releases/download/";
    private static final Pattern TAG_PATTERN = Pattern.compile("/releases/tag/(v\\d+(?:\\.\\d+){1,3})/?$");
    private final MainActivity activity;
    private volatile boolean cancelled;
    private long lastCheckAt;
    private boolean downloadStarted;
    private String pendingUrl;
    private String pendingVersion;
    private AlertDialog progressDialog;
    private ProgressBar progressBar;
    private TextView progressText;

    AppUpdater(MainActivity activity) {
        this.activity = activity;
    }

    void checkForUpdates() {
        checkForUpdates(null);
    }

    void checkForUpdates(Runnable onNoUpdate) {
        long now = System.currentTimeMillis();
        if (activity.isFinishing() || pendingUrl != null || downloadStarted) return;
        if (now - lastCheckAt < 5 * 60 * 1000L) {
            if (onNoUpdate != null) onNoUpdate.run();
            return;
        }
        lastCheckAt = now;
        new Thread(() -> {
            HttpURLConnection connection = null;
            boolean newerApkFound = false;
            try {
                connection = (HttpURLConnection) new URL(RELEASES_URL).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setRequestMethod("GET");
                connection.setRequestProperty("User-Agent", "SchoolOS-Android-Updater");
                connection.setConnectTimeout(7000);
                connection.setReadTimeout(7000);
                int status = connection.getResponseCode();
                String location = connection.getHeaderField("Location");
                if (location == null || !(status == 301 || status == 302 || status == 303 || status == 307 || status == 308)) return;
                URL release = new URL(new URL(RELEASES_URL), location);
                if (!"https".equalsIgnoreCase(release.getProtocol()) || !"github.com".equalsIgnoreCase(release.getHost())) return;
                Matcher matcher = TAG_PATTERN.matcher(release.getPath());
                if (!matcher.find()) return;
                String version = matcher.group(1);
                PackageInfo installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                if (compareVersions(version, installed.versionName) <= 0) return;
                newerApkFound = true;
                String apkUrl = APK_BASE + version + "/SchoolOS-Android.apk";
                activity.runOnUiThread(() -> showUpdate(version, apkUrl));
            } catch (Exception error) {
                lastCheckAt = 0;
                android.util.Log.i("SchoolOS", "Update check unavailable", error);
            } finally {
                if (connection != null) connection.disconnect();
                if (!newerApkFound && onNoUpdate != null) activity.runOnUiThread(onNoUpdate);
            }
        }, "SchoolOS update check").start();
    }

    private void showUpdate(String version, String url) {
        if (activity.isFinishing()) return;
        new AlertDialog.Builder(activity)
            .setTitle("SchoolOS update available")
            .setMessage("Version " + version + " can update the SchoolOS app already on this device. Your school data stays in place.")
            .setPositiveButton("Update now", (dialog, which) -> beginUpdate(version, url))
            .setNegativeButton("Later", null)
            .show();
    }

    private void beginUpdate(String version, String url) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.getPackageManager().canRequestPackageInstalls()) {
            pendingUrl = url;
            pendingVersion = version;
            new AlertDialog.Builder(activity)
                .setTitle("Allow SchoolOS updates")
                .setMessage("Android requires one-time permission for SchoolOS to hand signed updates to the system installer. Android will still ask you to confirm each update.")
                .setPositiveButton("Open Android settings", (dialog, which) -> {
                    try {
                        Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName()));
                        activity.startActivityForResult(settings, INSTALL_PERMISSION_REQUEST);
                    } catch (Exception error) {
                        pendingUrl = null;
                        pendingVersion = null;
                    }
                })
                .setNegativeButton("Later", (dialog, which) -> { pendingUrl = null; pendingVersion = null; })
                .show();
            return;
        }
        downloadAndInstall(version, url);
    }

    void onInstallPermissionResult() {
        if (pendingUrl == null || pendingVersion == null) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.getPackageManager().canRequestPackageInstalls()) {
            String url = pendingUrl;
            String version = pendingVersion;
            pendingUrl = null;
            pendingVersion = null;
            downloadAndInstall(version, url);
        } else {
            pendingUrl = null;
            pendingVersion = null;
        }
    }

    private void downloadAndInstall(String version, String url) {
        if (downloadStarted) return;
        downloadStarted = true;
        cancelled = false;
        showProgress();
        new Thread(() -> {
            HttpURLConnection connection = null;
            File apk = new File(new File(activity.getFilesDir(), "updates"), "SchoolOS-update.apk");
            try {
                File directory = apk.getParentFile();
                if (directory == null || (!directory.isDirectory() && !directory.mkdirs())) throw new Exception("Cannot create update storage.");
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                connection.setRequestProperty("User-Agent", "SchoolOS-Android-Updater");
                int status = connection.getResponseCode();
                String host = connection.getURL().getHost().toLowerCase(java.util.Locale.ROOT);
                if (status != HttpURLConnection.HTTP_OK || !(host.equals("github.com") || host.endsWith(".githubusercontent.com"))) {
                    throw new Exception("Could not download the signed SchoolOS update.");
                }
                long total = connection.getContentLengthLong();
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(apk)) {
                    byte[] buffer = new byte[65536];
                    long downloaded = 0;
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        if (cancelled) throw new Exception("Download cancelled.");
                        output.write(buffer, 0, read);
                        downloaded += read;
                        if (total > 0) {
                            int progress = (int) Math.min(100, downloaded * 100 / total);
                            activity.runOnUiThread(() -> updateProgress(progress, progress + "% downloaded"));
                        } else if (downloaded % (1024 * 1024) < buffer.length) {
                            String text = String.format(java.util.Locale.ROOT, "%.1f MB downloaded", downloaded / (1024.0 * 1024.0));
                            activity.runOnUiThread(() -> updateProgress(0, text));
                        }
                    }
                    output.getFD().sync();
                }
                verifyUpdate(apk, version);
                activity.runOnUiThread(() -> install(apk));
            } catch (Exception error) {
                android.util.Log.e("SchoolOS", "Update download failed", error);
                if (apk.exists()) apk.delete();
                activity.runOnUiThread(() -> finishProgress(error.getMessage() == null ? "Could not prepare the update." : error.getMessage()));
            } finally {
                if (connection != null) connection.disconnect();
            }
        }, "SchoolOS update download").start();
    }

    private void verifyUpdate(File apk, String version) throws Exception {
        PackageManager packages = activity.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo update = packages.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        PackageInfo installed = packages.getPackageInfo(activity.getPackageName(), flags);
        if (update == null || !activity.getPackageName().equals(update.packageName)) throw new Exception("This file is not a SchoolOS update.");
        if (compareVersions(update.versionName, version) != 0) throw new Exception("The downloaded update version did not match the release.");
        long updateCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? update.getLongVersionCode() : update.versionCode;
        long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? installed.getLongVersionCode() : installed.versionCode;
        if (updateCode <= installedCode) throw new Exception("This SchoolOS version is already installed.");
        Signature[] updateSignatures = signatures(update);
        Signature[] installedSignatures = signatures(installed);
        if (updateSignatures.length == 0 || updateSignatures.length != installedSignatures.length) throw new Exception("The SchoolOS update signature could not be verified.");
        for (Signature signature : installedSignatures) {
            boolean match = false;
            for (Signature candidate : updateSignatures) {
                if (java.security.MessageDigest.isEqual(signature.toByteArray(), candidate.toByteArray())) { match = true; break; }
            }
            if (!match) throw new Exception("This update was signed by a different key and cannot replace SchoolOS.");
        }
    }

    private static Signature[] signatures(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) return info.signingInfo.getApkContentsSigners();
        return info.signatures == null ? new Signature[0] : info.signatures;
    }

    private void install(File apk) {
        try {
            PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(activity.getPackageName());
            params.setSize(apk.length());
            int sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId);
                 FileInputStream input = new FileInputStream(apk);
                 OutputStream output = session.openWrite("schoolos.apk", 0, apk.length())) {
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
                session.fsync(output);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
                Intent result = new Intent(activity, InstallStatusReceiver.class).setAction("com.schoolos.mobile.UPDATE_INSTALL_STATUS");
                PendingIntent pending = PendingIntent.getBroadcast(activity, sessionId, result, flags);
                session.commit(pending.getIntentSender());
            }
            dismissProgress();
            android.widget.Toast.makeText(activity, "Opening Android's installer to update SchoolOS", android.widget.Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            android.util.Log.e("SchoolOS", "Could not start update installer", error);
            finishProgress("Android could not start the SchoolOS installer.");
        }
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
            .setTitle("Preparing update")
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

    private static int compareVersions(String first, String second) {
        int[] left = parseVersion(first);
        int[] right = parseVersion(second);
        if (left == null || right == null) return 0;
        for (int i = 0; i < Math.max(left.length, right.length); i++) {
            int a = i < left.length ? left[i] : 0;
            int b = i < right.length ? right[i] : 0;
            if (a != b) return Integer.compare(a, b);
        }
        return 0;
    }

    private static int[] parseVersion(String value) {
        if (value == null) return null;
        String normalized = value.startsWith("v") || value.startsWith("V") ? value.substring(1) : value;
        if (!normalized.matches("\\d+(?:\\.\\d+){1,3}")) return null;
        String[] pieces = normalized.split("\\.");
        int[] result = new int[pieces.length];
        try {
            for (int i = 0; i < pieces.length; i++) result[i] = Integer.parseInt(pieces[i]);
            return result;
        } catch (NumberFormatException error) {
            return null;
        }
    }
}
