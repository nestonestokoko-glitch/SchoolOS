package com.schoolos.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class LocalServer {
    private static final String PREFS_NAME = "schoolos_runtime";
    private static final String KEY_BUNDLED_VERSION = "bundled_runtime_version";
    private static final String KEY_BUNDLED_APK_CODE = "bundled_apk_version_code";
    private static final String KEY_ACTIVE_OTA_VERSION = "active_ota_version";
    private static final String KEY_ACTIVE_OTA_DIR = "active_ota_dir";
    private static final String KEY_ACTIVE_OTA_MIN_APK = "active_ota_min_apk";
    private static final String KEY_FAILED_OTA_VERSION = "failed_ota_version";

    private static boolean started;
    private static volatile boolean exited;
    private static volatile int port;
    private static volatile String token;
    private static volatile long activeOtaInUse;
    private static Process serverProcess;

    static synchronized void prepare(Context context) throws Exception {
        if (started) return;
        exited = false;
        File data = new File(context.getFilesDir(), "data");
        if (!data.isDirectory() && !data.mkdirs()) throw new Exception("Cannot create local storage");

        long apkCode = installedVersionCode(context);
        long bundledVersion = bundledRuntimeVersion(context);
        SharedPreferences prefs = prefs(context);
        long otaVersion = prefs.getLong(KEY_ACTIVE_OTA_VERSION, 0L);
        String otaDirName = prefs.getString(KEY_ACTIVE_OTA_DIR, null);
        long otaMinApk = prefs.getLong(KEY_ACTIVE_OTA_MIN_APK, 0L);
        long failedOta = prefs.getLong(KEY_FAILED_OTA_VERSION, 0L);

        File runtime = null;
        activeOtaInUse = 0L;
        if (otaVersion > bundledVersion && otaVersion != failedOta && otaMinApk <= apkCode && isSafeDirName(otaDirName)) {
            File candidate = new File(context.getFilesDir(), otaDirName);
            if (isValidRuntimeDir(context.getFilesDir(), candidate)) {
                runtime = candidate;
                activeOtaInUse = otaVersion;
            } else {
                clearActiveOta(context);
            }
        } else if (otaVersion > 0L && otaVersion <= bundledVersion) {
            clearActiveOta(context);
        }

        if (runtime == null) {
            String dirName = "runtime-apk-" + apkCode;
            runtime = new File(context.getFilesDir(), dirName);
            File complete = new File(runtime, ".complete");
            if (!complete.exists() || !new File(runtime, "launcher.cjs").isFile()) {
                if (runtime.exists()) removeTree(runtime);
                if (!runtime.mkdirs()) throw new Exception("Cannot create runtime directory");
                try (InputStream assetStream = context.getAssets().open("schoolos-runtime.zip")) {
                    extractZip(assetStream, runtime);
                }
                if (!new File(runtime, "launcher.cjs").isFile()) throw new Exception("Bundled runtime is incomplete");
                if (!complete.createNewFile()) throw new Exception("Cannot finish runtime setup");
            }
        }

        cleanupOldRuntimes(context.getFilesDir(), runtime.getName());

        try (ServerSocket socket = new ServerSocket(0, 0, InetAddress.getByName("127.0.0.1"))) { port = socket.getLocalPort(); }
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        token = hex.toString();
        File executable = new File(context.getApplicationInfo().nativeLibraryDir, "libschoolos_node.so");
        if (!executable.isFile()) throw new Exception("The local runtime is missing for this Android device.");
        final File activeRuntime = runtime;
        started = true;
        new Thread(() -> {
            try {
                ProcessBuilder builder = new ProcessBuilder(executable.getAbsolutePath(), new File(activeRuntime, "launcher.cjs").getAbsolutePath());
                builder.directory(activeRuntime);
                builder.redirectErrorStream(true);
                builder.redirectOutput(new File(data, "local-server.log"));
                java.util.Map<String, String> environment = builder.environment();
                environment.put("LD_LIBRARY_PATH", context.getApplicationInfo().nativeLibraryDir);
                environment.put("NODE_ENV", "production");
                environment.put("DB_DRIVER", "sqlite");
                environment.put("SCHOOLOS_DEVICE_MODE", "true");
                environment.put("SCHOOLOS_SQLITE_FILE", new File(data, "schoolos.sqlite").getAbsolutePath());
                environment.put("SCHOOLOS_SQLITE_SCHEMA", new File(activeRuntime, "database/offline-schema.sql").getAbsolutePath());
                environment.put("SCHOOLOS_DEVICE_TOKEN", token);
                environment.put("PORT", String.valueOf(port));
                environment.put("HOSTNAME", "127.0.0.1");
                environment.put("NEXT_TELEMETRY_DISABLED", "1");
                environment.put("HOME", data.getAbsolutePath());
                environment.put("TMPDIR", data.getAbsolutePath());
                Process process = builder.start();
                synchronized (LocalServer.class) {
                    if (!started) {
                        process.destroy();
                        return;
                    }
                    serverProcess = process;
                }
                int result = process.waitFor();
                if (result != 0 && started) android.util.Log.e("SchoolOS", "Local Node process exited with code " + result);
            } catch (Throwable error) {
                if (started) android.util.Log.e("SchoolOS", "Local Node process could not start", error);
            } finally {
                exited = true;
            }
        }, "SchoolOS local server").start();
    }

    static String awaitUrl() throws Exception {
        String base = "http://127.0.0.1:" + port;
        for (int i = 0; i < 240 && !exited && started; i++) {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(base + "/__ready").openConnection();
                c.setConnectTimeout(500); c.setReadTimeout(500);
                int status = c.getResponseCode(); c.disconnect();
                if (status == 204) return base + "/__open?token=" + token;
            } catch (Exception ignored) { }
            Thread.sleep(500);
        }
        throw new Exception("The local server could not start. Please restart SchoolOS.");
    }

    static synchronized void stopAndReset() {
        started = false;
        exited = true;
        Process proc = serverProcess;
        serverProcess = null;
        if (proc != null) {
            proc.destroy();
            try {
                if (!proc.waitFor(2, java.util.concurrent.TimeUnit.SECONDS)) proc.destroyForcibly();
            } catch (InterruptedException ignored) {
                proc.destroyForcibly();
                Thread.currentThread().interrupt();
            }
        }
        port = 0;
        token = null;
    }

    static long activeOtaInUse() { return activeOtaInUse; }

    static long failedOtaVersion(Context context) {
        return prefs(context).getLong(KEY_FAILED_OTA_VERSION, 0L);
    }

    static long activeRuntimeVersion(Context context) {
        long bundled = bundledRuntimeVersion(context);
        long ota = prefs(context).getLong(KEY_ACTIVE_OTA_VERSION, 0L);
        return Math.max(bundled, ota);
    }

    static long installedVersionCode(Context context) throws Exception {
        PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode;
    }

    static long bundledRuntimeVersion(Context context) {
        try {
            long apkCode = installedVersionCode(context);
            SharedPreferences p = prefs(context);
            if (p.getLong(KEY_BUNDLED_APK_CODE, -1L) == apkCode) {
                long cached = p.getLong(KEY_BUNDLED_VERSION, 0L);
                if (cached > 0L) return cached;
            }
            long detected = apkCode;
            try (ZipInputStream zip = new ZipInputStream(context.getAssets().open("schoolos-runtime.zip"))) {
                ZipEntry entry;
                while ((entry = zip.getNextEntry()) != null) {
                    String name = entry.getName().replace('\\', '/');
                    if (name.startsWith("./")) name = name.substring(2);
                    if ("runtime-version.txt".equals(name)) {
                        BufferedReader reader = new BufferedReader(new InputStreamReader(zip, StandardCharsets.UTF_8));
                        String line = reader.readLine();
                        if (line != null && line.trim().matches("\\d{1,18}")) {
                            detected = Long.parseLong(line.trim());
                        }
                        break;
                    }
                }
            } catch (Exception ignored) { }
            p.edit().putLong(KEY_BUNDLED_APK_CODE, apkCode).putLong(KEY_BUNDLED_VERSION, detected).apply();
            return detected;
        } catch (Exception error) {
            return 0L;
        }
    }

    static void activateOta(Context context, long version, String dirName, long minApkVersionCode) {
        prefs(context).edit()
            .putLong(KEY_ACTIVE_OTA_VERSION, version)
            .putString(KEY_ACTIVE_OTA_DIR, dirName)
            .putLong(KEY_ACTIVE_OTA_MIN_APK, minApkVersionCode)
            .remove(KEY_FAILED_OTA_VERSION)
            .apply();
    }

    static void markOtaFailed(Context context, long version) {
        SharedPreferences p = prefs(context);
        String dirName = p.getString(KEY_ACTIVE_OTA_DIR, null);
        p.edit()
            .putLong(KEY_FAILED_OTA_VERSION, version)
            .remove(KEY_ACTIVE_OTA_VERSION)
            .remove(KEY_ACTIVE_OTA_DIR)
            .remove(KEY_ACTIVE_OTA_MIN_APK)
            .apply();
        activeOtaInUse = 0L;
        if (isSafeDirName(dirName)) {
            try {
                File dir = new File(context.getFilesDir(), dirName);
                if (dir.exists()) removeTree(dir);
            } catch (Exception ignored) { }
        }
    }

    static void clearActiveOta(Context context) {
        prefs(context).edit()
            .remove(KEY_ACTIVE_OTA_VERSION)
            .remove(KEY_ACTIVE_OTA_DIR)
            .remove(KEY_ACTIVE_OTA_MIN_APK)
            .apply();
    }

    static void extractZip(InputStream input, File targetDir) throws Exception {
        String root = targetDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zip = new ZipInputStream(input)) {
            ZipEntry entry;
            byte[] buffer = new byte[65536];
            while ((entry = zip.getNextEntry()) != null) {
                File output = new File(targetDir, entry.getName());
                if (entry.isDirectory() && output.getCanonicalFile().equals(targetDir.getCanonicalFile())) continue;
                if (!output.getCanonicalPath().startsWith(root)) throw new Exception("Invalid runtime archive");
                if (entry.isDirectory()) {
                    if (!output.isDirectory() && !output.mkdirs()) throw new Exception("Cannot create runtime folder");
                    continue;
                }
                File parent = output.getParentFile();
                if (parent == null || (!parent.isDirectory() && !parent.mkdirs())) throw new Exception("Cannot unpack runtime");
                try (FileOutputStream stream = new FileOutputStream(output)) {
                    int count;
                    while ((count = zip.read(buffer)) != -1) stream.write(buffer, 0, count);
                }
            }
        }
    }

    static int port() { return port; }

    static void removeTree(File file) throws Exception {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) removeTree(child);
        if (!file.delete()) throw new Exception("Cannot replace incomplete runtime");
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static boolean isSafeDirName(String name) {
        return name != null && name.matches("ota-runtime-\\d{1,18}");
    }

    private static boolean isValidRuntimeDir(File filesDir, File candidate) {
        try {
            String root = filesDir.getCanonicalPath() + File.separator;
            return candidate.getCanonicalPath().startsWith(root)
                && new File(candidate, ".complete").isFile()
                && new File(candidate, "launcher.cjs").isFile()
                && new File(candidate, "server.js").isFile()
                && new File(candidate, "database/offline-schema.sql").isFile();
        } catch (Exception error) {
            return false;
        }
    }

    private static void cleanupOldRuntimes(File filesDir, String keepName) {
        File[] children = filesDir.listFiles();
        if (children == null) return;
        for (File child : children) {
            String name = child.getName();
            if (name.equals(keepName)) continue;
            if (name.startsWith("runtime-") || name.startsWith("ota-runtime-")) {
                try { removeTree(child); } catch (Exception ignored) { }
            }
        }
    }
}
