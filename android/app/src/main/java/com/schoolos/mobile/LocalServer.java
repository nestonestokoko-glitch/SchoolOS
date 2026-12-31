package com.schoolos.mobile;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.ServerSocket;
import java.net.InetAddress;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class LocalServer {
    private static boolean started;
    private static volatile boolean exited;
    private static volatile int port;
    private static volatile String token;

    static synchronized void prepare(Context context) throws Exception {
        if (started) return;
        File data = new File(context.getFilesDir(), "data");
        if (!data.isDirectory() && !data.mkdirs()) throw new Exception("Cannot create local storage");
        File runtime = new File(context.getFilesDir(), "runtime-11");
        File complete = new File(runtime, ".complete");
        if (!complete.exists()) {
            if (runtime.exists()) removeTree(runtime);
            if (!runtime.mkdirs()) throw new Exception("Cannot create runtime directory");
            String root = runtime.getCanonicalPath() + File.separator;
            try (ZipInputStream zip = new ZipInputStream(context.getAssets().open("schoolos-runtime.zip"))) {
                ZipEntry entry;
                byte[] buffer = new byte[65536];
                while ((entry = zip.getNextEntry()) != null) {
                    File output = new File(runtime, entry.getName());
                    if (entry.isDirectory() && output.getCanonicalFile().equals(runtime.getCanonicalFile())) continue;
                    if (!output.getCanonicalPath().startsWith(root)) throw new Exception("Invalid runtime archive");
                    if (entry.isDirectory()) { output.mkdirs(); continue; }
                    File parent = output.getParentFile();
                    if (!parent.isDirectory() && !parent.mkdirs()) throw new Exception("Cannot unpack runtime");
                    try (FileOutputStream stream = new FileOutputStream(output)) {
                        int count;
                        while ((count = zip.read(buffer)) != -1) stream.write(buffer, 0, count);
                    }
                }
            }
            if (!complete.createNewFile()) throw new Exception("Cannot finish runtime setup");
        }
        try (ServerSocket socket = new ServerSocket(0, 0, InetAddress.getByName("127.0.0.1"))) { port = socket.getLocalPort(); }
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        token = hex.toString();
        File executable = new File(context.getApplicationInfo().nativeLibraryDir, "libschoolos_node.so");
        if (!executable.isFile()) throw new Exception("The local runtime is missing for this Android device.");
        started = true;
        new Thread(() -> {
            try {
                ProcessBuilder builder = new ProcessBuilder(executable.getAbsolutePath(), new File(runtime, "launcher.cjs").getAbsolutePath());
                builder.directory(runtime);
                builder.redirectErrorStream(true);
                builder.redirectOutput(new File(data, "local-server.log"));
                java.util.Map<String, String> environment = builder.environment();
                environment.put("LD_LIBRARY_PATH", context.getApplicationInfo().nativeLibraryDir);
                environment.put("NODE_ENV", "production");
                environment.put("DB_DRIVER", "sqlite");
                environment.put("SCHOOLOS_DEVICE_MODE", "true");
                environment.put("SCHOOLOS_SQLITE_FILE", new File(data, "schoolos.sqlite").getAbsolutePath());
                environment.put("SCHOOLOS_SQLITE_SCHEMA", new File(runtime, "database/offline-schema.sql").getAbsolutePath());
                environment.put("SCHOOLOS_DEVICE_TOKEN", token);
                environment.put("PORT", String.valueOf(port));
                environment.put("HOSTNAME", "127.0.0.1");
                environment.put("NEXT_TELEMETRY_DISABLED", "1");
                environment.put("HOME", data.getAbsolutePath());
                environment.put("TMPDIR", data.getAbsolutePath());
                Process process = builder.start();
                int result = process.waitFor();
                if (result != 0) android.util.Log.e("SchoolOS", "Local Node process exited with code " + result);
            } catch (Throwable error) {
                android.util.Log.e("SchoolOS", "Local Node process could not start", error);
            } finally { exited = true; }
        }, "SchoolOS local server").start();
    }

    static String awaitUrl() throws Exception {
        String base = "http://127.0.0.1:" + port;
        for (int i = 0; i < 240 && !exited; i++) {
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

    static int port() { return port; }
    private static void removeTree(File file) throws Exception {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) removeTree(child);
        if (!file.delete()) throw new Exception("Cannot replace incomplete runtime");
    }
}
