package com.schoolos.mobile;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private static final int PICK_FILE = 42, SAVE_FILE = 43;
    private LinearLayout root;
    private WebView web;
    private AppUpdater appUpdater;
    private RuntimeUpdater runtimeUpdater;
    private android.webkit.ValueCallback<Uri[]> fileCallback;
    private String pendingDownload, pendingCookie;
    private boolean destroyed;
    private int startupGeneration;

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xfff8f5ff);
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        appUpdater = new AppUpdater(this);
        runtimeUpdater = new RuntimeUpdater(this);
        startWorkspace("Opening SchoolOS");
    }

    void restartWorkspaceForUpdate() {
        if (destroyed) return;
        CookieManager.getInstance().flush();
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        startWorkspace("Applying update…");
    }

    private void startWorkspace(String label) {
        final int generation = ++startupGeneration;
        showLoading(label, false);
        new Thread(() -> {
            try {
                LocalServer.stopAndReset();
                LocalServer.prepare(getApplicationContext());
                String url = LocalServer.awaitUrl();
                runOnUiThread(() -> { if (!destroyed && generation == startupGeneration) openWorkspace(url); });
            } catch (Throwable error) {
                long failedOta = LocalServer.activeOtaInUse();
                if (failedOta > 0L) {
                    android.util.Log.w("SchoolOS", "OTA runtime v" + failedOta + " failed to start; falling back to bundled runtime.", error);
                    LocalServer.markOtaFailed(getApplicationContext(), failedOta);
                    LocalServer.stopAndReset();
                    try {
                        LocalServer.prepare(getApplicationContext());
                        String url = LocalServer.awaitUrl();
                        runOnUiThread(() -> { if (!destroyed && generation == startupGeneration) openWorkspace(url); });
                        return;
                    } catch (Throwable fallbackError) {
                        error = fallbackError;
                    }
                }
                android.util.Log.e("SchoolOS", "Local startup failed", error);
                runOnUiThread(() -> {
                    if (!destroyed && generation == startupGeneration) {
                        showLoading("SchoolOS could not start its local workspace. Close the app and try again.", true);
                    }
                });
            }
        }, "SchoolOS startup").start();
    }

    private void showLoading(String message, boolean isError) {
        root.removeAllViews();
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(24), dp(24), dp(24), dp(24));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.school_logo);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        root.addView(logo, dp(144), dp(144));
        TextView text = new TextView(this);
        text.setText(message);
        text.setTextColor(0xff271c42);
        text.setTextSize(18);
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, dp(16), 0, dp(16));
        root.addView(text);
        if (!isError) root.addView(new ProgressBar(this), dp(32), dp(32));
        else {
            Button close = new Button(this);
            close.setText("Close app");
            close.setOnClickListener(v -> finish());
            root.addView(close);
        }
    }

    private void checkForAllUpdates() {
        if (appUpdater == null) return;
        appUpdater.checkForUpdates(() -> {
            if (!destroyed && runtimeUpdater != null) runtimeUpdater.checkForUpdates();
        });
    }

    private boolean local(Uri uri) {
        return "http".equals(uri.getScheme()) && "127.0.0.1".equals(uri.getHost()) && uri.getPort() == LocalServer.port();
    }

    private void openWorkspace(String url) {
        root.removeAllViews();
        root.setPadding(0, 0, 0, 0);
        root.setGravity(Gravity.FILL);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !local(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (local(uri) || "data".equals(uri.getScheme()) || "blob".equals(uri.getScheme())) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", java.util.Collections.emptyMap(),
                    new java.io.ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String page) {
                if (!page.contains("/__open")) view.clearHistory();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try { startActivityForResult(params.createIntent(), PICK_FILE); }
                catch (Exception error) { fileCallback.onReceiveValue(null); fileCallback = null; }
                return true;
            }
        });
        web.setDownloadListener((address, agent, disposition, mime, length) -> {
            if (!local(Uri.parse(address))) return;
            pendingDownload = address;
            pendingCookie = CookieManager.getInstance().getCookie(address);
            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime == null ? "application/octet-stream" : mime)
                .putExtra(Intent.EXTRA_TITLE, android.webkit.URLUtil.guessFileName(address, disposition, mime));
            try { startActivityForResult(save, SAVE_FILE); }
            catch (Exception error) { Toast.makeText(this, "Could not open file picker", Toast.LENGTH_LONG).show(); }
        });
        root.addView(web, new LinearLayout.LayoutParams(-1, -1));
        web.loadUrl(url);
        checkForAllUpdates();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        }
        if (request == AppUpdater.INSTALL_PERMISSION_REQUEST && appUpdater != null) appUpdater.onInstallPermissionResult();
        if (request == SAVE_FILE && result == RESULT_OK && data != null && data.getData() != null && pendingDownload != null) {
            String address = pendingDownload, cookie = pendingCookie;
            Uri destination = data.getData();
            pendingDownload = null; pendingCookie = null;
            new Thread(() -> {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(address).openConnection();
                    connection.setInstanceFollowRedirects(false);
                    if (cookie != null) connection.setRequestProperty("Cookie", cookie);
                    if (connection.getResponseCode() != 200) throw new Exception("Download failed");
                    try (InputStream in = connection.getInputStream(); OutputStream out = getContentResolver().openOutputStream(destination)) {
                        byte[] buffer = new byte[65536]; int n;
                        while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                    }
                    runOnUiThread(() -> Toast.makeText(this, "File saved", Toast.LENGTH_SHORT).show());
                } catch (Exception error) { runOnUiThread(() -> Toast.makeText(this, "Could not save file", Toast.LENGTH_LONG).show()); }
                finally { if (connection != null) connection.disconnect(); }
            }).start();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) checkForAllUpdates();
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onStop() {
        CookieManager.getInstance().flush();
        super.onStop();
    }

    @Override protected void onDestroy() {
        destroyed = true;
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
}
