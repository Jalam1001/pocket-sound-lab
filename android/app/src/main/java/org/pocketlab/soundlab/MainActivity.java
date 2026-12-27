package org.pocketlab.soundlab;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Debug;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pocket Sound Lab for Android: the same interface as the web app, shown in a
 * WebView from the app's own files (no network access at all), with the
 * shared C engine, the microphone and file saving provided by this class.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    private static final int REQ_FILES = 1, REQ_SAVE = 2, REQ_PERM_MIC = 10, REQ_PERM_STORAGE = 11;

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Map<String, java.io.ByteArrayOutputStream> uploads = new ConcurrentHashMap<>();
    private final Map<Integer, String> results = new ConcurrentHashMap<>();
    private final Map<String, Exporter.Pending> exports = new ConcurrentHashMap<>();
    private ValueCallback<Uri[]> fileCallback;
    private String pickExportId;
    private MicEngine mic;
    private volatile int currentCall;
    private long lastProgress;
    private Intent pendingOpen;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        int major = webViewMajor();
        if (major >= 0 && major < 80) { showWebViewTooOld(major); return; }
        if (isEmulator() && getIntent().getBooleanExtra("ci_debug", false)) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#05080c"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        web.addJavascriptInterface(new Bridge(), "PSLNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) { return serve(req.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                // Links in the knowledge database open in the phone's browser.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { if (pendingOpen != null) { handleIncoming(pendingOpen); pendingOpen = null; } }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String acc = String.join(",", p.getAcceptTypes()).toLowerCase();
                String[] types = acc.contains("zip") ? new String[]{"application/zip", "application/x-zip-compressed", "application/octet-stream"}
                        : acc.contains("csv") ? new String[]{"text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel", "application/octet-stream"}
                        : new String[]{"audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"};
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, types);
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, REQ_FILES); } catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
            @Override public boolean onConsoleMessage(ConsoleMessage m) { android.util.Log.i("PSL", m.message() + " @" + m.sourceId() + ":" + m.lineNumber()); return true; }
        });
        setContentView(web);
        setDarkBars(true);
        Engine.get();
        Engine.setProgress(f -> {
            long now = System.currentTimeMillis();
            if (now - lastProgress < 120) return;
            lastProgress = now;
            int id = currentCall;
            ui.post(() -> js("window.__pslNativeProgress && __pslNativeProgress(" + id + "," + f + ")"));
        });
        if (isIncoming(getIntent())) pendingOpen = getIntent();
        web.loadUrl(ORIGIN + "/app/index.html" + (getIntent().getStringExtra("hash") != null ? "#" + getIntent().getStringExtra("hash") : ""));
    }

    // ---------- local files served to the WebView ----------
    private WebResourceResponse serve(Uri u) {
        if (!HOST.equals(u.getHost())) return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", new HashMap<>(), null);
        String path = u.getPath() == null ? "" : u.getPath();
        try {
            InputStream in;
            if (path.startsWith("/app/")) in = getAssets().open(path.substring(1));
            else if (path.startsWith("/rec/") || path.startsWith("/in/")) {
                File f = new File(new File(getCacheDir(), path.startsWith("/rec/") ? "rec" : "in"), new File(path).getName());
                in = new FileInputStream(f);
            } else return notFound();
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-cache");
            h.put("Access-Control-Allow-Origin", ORIGIN);
            return new WebResourceResponse(mime(path), mime(path).startsWith("text") || path.endsWith(".js") || path.endsWith(".json") ? "utf-8" : null, 200, "OK", h, in);
        } catch (Exception e) { return notFound(); }
    }
    private static WebResourceResponse notFound() { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), null); }
    private static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "text/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".json") || l.endsWith(".webmanifest")) return "application/json";
        if (l.endsWith(".wasm")) return "application/wasm";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    /** Methods the page calls as window.PSLNative.* */
    final class Bridge {
        @JavascriptInterface public void dataBegin(String id) { uploads.put(id, new java.io.ByteArrayOutputStream()); }
        @JavascriptInterface public void dataAppend(String id, String b64) {
            java.io.ByteArrayOutputStream o = uploads.get(id);
            if (o != null) { byte[] d = Base64.decode(b64, Base64.DEFAULT); o.write(d, 0, d.length); }
        }
        @JavascriptInterface public void callAsync(final int id, final int op, final String handle, final String argsJson, final String dataId) {
            final java.io.ByteArrayOutputStream up = dataId == null || dataId.isEmpty() ? null : uploads.remove(dataId);
            work.execute(() -> {
                String out;
                try {
                    JSONArray a = new JSONArray(argsJson);
                    double[] args = new double[a.length()];
                    for (int i = 0; i < args.length; i++) args[i] = a.isNull(i) ? Double.NaN : a.getDouble(i);
                    currentCall = id;
                    out = Engine.dispatch(op, Long.parseLong(handle), args, up == null ? null : up.toByteArray());
                } catch (Throwable t) {
                    out = "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(t.getMessage())) + "}";
                }
                results.put(id, out);
                ui.post(() -> js("__pslNativeResolve(" + id + ")"));
            });
        }
        @JavascriptInterface public String take(int id) { String r = results.remove(id); return r == null ? "{\"ok\":false,\"error\":\"result missing\"}" : r; }
        @JavascriptInterface public void cancel() { Engine.cancel(true); }

        @JavascriptInterface public String deviceInfo() {
            try {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);
                return new JSONObject().put("manufacturer", Build.MANUFACTURER).put("model", Build.MODEL).put("device", Build.DEVICE)
                        .put("android", Build.VERSION.RELEASE).put("sdk", Build.VERSION.SDK_INT).put("abi", Build.SUPPORTED_ABIS[0])
                        .put("cores", Runtime.getRuntime().availableProcessors()).put("memory_gb", Math.round(mi.totalMem / 1e8) / 10.0)
                        .put("webview", webViewVersion()).put("app_version", appVersion()).put("emulator", isEmulator()).toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public String perfStats() {
            try {
                BatteryManager bm = (BatteryManager) getSystemService(BATTERY_SERVICE);
                int charge = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
                JSONObject o = new JSONObject().put("cpu_ms", Process.getElapsedCpuTime())
                        .put("native_heap_mb", Debug.getNativeHeapAllocatedSize() / 1048576.0)
                        .put("java_heap_mb", (Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory()) / 1048576.0)
                        .put("battery_pct", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY));
                if (charge > 0 && charge != Integer.MIN_VALUE) o.put("charge_uah", charge);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void setDarkBars(boolean dark) { ui.post(() -> MainActivity.this.setDarkBars(dark)); }
        @JavascriptInterface public void keepScreenOn(boolean on) { ui.post(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }
        @JavascriptInterface public void requestPermission(String kind) {
            ui.post(() -> {
                String p = "mic".equals(kind) ? Manifest.permission.RECORD_AUDIO : Manifest.permission.WRITE_EXTERNAL_STORAGE;
                if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) { js("__pslPermission('" + kind + "',true)"); return; }
                requestPermissions(new String[]{p}, "mic".equals(kind) ? REQ_PERM_MIC : REQ_PERM_STORAGE);
            });
        }

        // ---- microphone ----
        @JavascriptInterface public String micStart(String json) {
            try {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return "{\"ok\":false,\"needPermission\":true}";
                if (mic != null && mic.isRunning()) mic.stop();
                mic = new MicEngine(MainActivity.this, new MicEngine.Sink() {
                    @Override public void snapshot(String s) { ui.post(() -> js("window.__pslLive && __pslLive(" + s + ")")); }
                    @Override public void stopped(String s) { ui.post(() -> js("window.__pslLiveStopped && __pslLiveStopped(" + s + ")")); }
                });
                JSONObject cfg = mic.start(new JSONObject(json), new File(getCacheDir(), "rec"));
                ui.post(() -> getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
                return new JSONObject().put("ok", true).put("config", cfg).toString();
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }
        @JavascriptInterface public void micPause(boolean on) { if (mic != null) mic.pause(on); }
        @JavascriptInterface public void micReset() { if (mic != null) mic.reset(); }
        @JavascriptInterface public String micStop() {
            ui.post(() -> getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
            try {
                if (mic == null) return "{\"ok\":true}";
                JSONObject r = mic.stop(); mic = null;
                if (r.has("file")) r.put("url", ORIGIN + "/rec/" + r.getString("file"));
                return r.toString();
            } catch (Exception e) { return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
        }

        // ---- saving files ----
        @JavascriptInterface public String exportBegin(String name, String mime) {
            String id = "x" + System.nanoTime();
            exports.put(id, new Exporter.Pending(name.replaceAll("[\\\\/:*?\"<>|]", "_"), mime));
            return id;
        }
        @JavascriptInterface public void exportAppend(String id, String b64) {
            Exporter.Pending p = exports.get(id);
            if (p != null) { byte[] d = Base64.decode(b64, Base64.DEFAULT); p.buf.write(d, 0, d.length); }
        }
        @JavascriptInterface public String exportFinish(String id, boolean overwrite) {
            Exporter.Pending p = exports.get(id);
            if (p == null) return "{\"ok\":false,\"error\":\"nothing to save\"}";
            try {
                if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
                    return "{\"ok\":false,\"needPermission\":true}";
                JSONObject r = Exporter.saveToDownloads(MainActivity.this, p, overwrite);
                if (r.optBoolean("ok")) exports.remove(id);
                return r.toString();
            } catch (Exception e) { exports.remove(id); return "{\"ok\":false,\"error\":" + JSONObject.quote("Could not save: " + e.getMessage()) + "}"; }
        }
        @JavascriptInterface public void exportFinishPick(String id) {
            Exporter.Pending p = exports.get(id);
            if (p == null) return;
            ui.post(() -> {
                pickExportId = id;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(p.mime);
                i.putExtra(Intent.EXTRA_TITLE, p.name);
                startActivityForResult(i, REQ_SAVE);
            });
        }
        @JavascriptInterface public void exportDiscard(String id) { exports.remove(id); }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILES) {
            if (fileCallback == null) return;
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    out = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < out.length; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) out = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(out);
            fileCallback = null;
        } else if (req == REQ_SAVE) {
            String id = pickExportId; pickExportId = null;
            Exporter.Pending p = id == null ? null : exports.remove(id);
            String r;
            if (res != RESULT_OK || data == null || data.getData() == null || p == null) r = "{\"ok\":false,\"error\":\"Not saved\"}";
            else {
                try { r = Exporter.saveToUri(this, p, data.getData()).toString(); }
                catch (Exception e) { r = "{\"ok\":false,\"error\":" + JSONObject.quote("Could not save: " + e.getMessage()) + "}"; }
            }
            js("window.__pslExportDone && __pslExportDone(" + JSONObject.quote(r) + ")");
        }
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
        js("__pslPermission('" + (req == REQ_PERM_MIC ? "mic" : "storage") + "'," + ok + ")");
    }

    // ---------- opening a file shared from another app ----------
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (isIncoming(i)) handleIncoming(i); }
    private static boolean isIncoming(Intent i) { return i != null && (Intent.ACTION_VIEW.equals(i.getAction()) || Intent.ACTION_SEND.equals(i.getAction())); }
    private void handleIncoming(Intent i) {
        Uri u = Intent.ACTION_SEND.equals(i.getAction()) ? i.getParcelableExtra(Intent.EXTRA_STREAM) : i.getData();
        if (u == null) return;
        work.execute(() -> {
            try {
                String name = "shared.wav";
                try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) name = c.getString(0); }
                File dir = new File(getCacheDir(), "in"); dir.mkdirs();
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                File f = new File(dir, safe);
                try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) {
                    byte[] buf = new byte[1 << 16]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                }
                String url = ORIGIN + "/in/" + safe, shown = name;
                ui.post(() -> js("window.__pslOpenUrl && __pslOpenUrl(" + JSONObject.quote(url) + "," + JSONObject.quote(shown) + ")"));
            } catch (Exception ignored) { }
        });
    }

    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.__pslBack ? window.__pslBack() : false", v -> { if (!"true".equals(v)) MainActivity.super.onBackPressed(); });
    }
    @Override protected void onDestroy() {
        try { if (mic != null) mic.stop(); } catch (Exception ignored) { }
        if (web != null) web.destroy();
        work.shutdownNow();
        super.onDestroy();
    }

    // ---------- helpers ----------
    void setDarkBars(boolean dark) {
        Window w = getWindow();
        int bg = dark ? Color.parseColor("#05080c") : Color.WHITE;
        w.setStatusBarColor(bg); w.setNavigationBarColor(bg);
        int f = 0;
        if (!dark) { f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR; if (Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; }
        w.getDecorView().setSystemUiVisibility(f);
        if (web != null) web.setBackgroundColor(bg);
    }
    private String appVersion() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; } }
    private static String webViewVersion() {
        try { PackageInfo p = WebView.getCurrentWebViewPackage(); return p == null ? "unknown" : p.packageName + " " + p.versionName; } catch (Throwable t) { return "unknown"; }
    }
    private static int webViewMajor() {
        try { PackageInfo p = WebView.getCurrentWebViewPackage(); return p == null ? 0 : Integer.parseInt(p.versionName.split("\\.")[0]); } catch (Throwable t) { return 999; }
    }
    static boolean isEmulator() {
        return Build.FINGERPRINT.startsWith("generic") || Build.FINGERPRINT.contains("emulator") || Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish") || Build.PRODUCT.contains("sdk");
    }
    private void showWebViewTooOld(int major) {
        TextView t = new TextView(this);
        t.setBackgroundColor(Color.parseColor("#05080c")); t.setTextColor(Color.WHITE); t.setTextSize(20); t.setPadding(48, 96, 48, 48);
        t.setText(major == 0
            ? "Pocket Sound Lab needs Android System WebView, and this phone has none switched on.\n\nInstall or turn on \"Android System WebView\" or \"Google Chrome\" (Play Store, or Settings > Apps), then open the app again."
            : "Pocket Sound Lab needs a newer Android System WebView (version 80 or later; this phone has version " + major + ").\n\nUpdate \"Android System WebView\" or \"Google Chrome\" in the Play Store, then open the app again.");
        setContentView(t);
    }
}
