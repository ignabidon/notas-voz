package ar.dictavoz.app;

import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.ApplicationExitInfo;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    private static final String CRASH_FILE = "last_debug_crash.txt";
    private static final String DEBUG_PREFS = "dictavoz_debug_diag";
    private static final String KEY_LAST_EXIT_TS = "last_exit_ts";

    private boolean isDebugBuild() {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private void installDebugCrashHandler() {
        final File crashFile = new File(getFilesDir(), CRASH_FILE);
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            writeCrashReport(crashFile, throwable);
            if (prev != null) {
                prev.uncaughtException(thread, throwable);
            }
        });
    }

    private void writeCrashReport(File crashFile, Throwable t) {
        try {
            StringWriter sw = new StringWriter();
            PrintWriter pw = new PrintWriter(sw);
            pw.println("Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ") · " + Build.MANUFACTURER + " " + Build.MODEL);
            t.printStackTrace(pw);
            pw.flush();
            String report = sw.toString();
            if (report.length() > 4000) report = report.substring(0, 4000);
            try (FileOutputStream fos = new FileOutputStream(crashFile)) {
                fos.write(report.getBytes(StandardCharsets.UTF_8));
            }
        } catch (Throwable ignored) {}
    }

    private String consumePreviousCrash() {
        File crashFile = new File(getFilesDir(), CRASH_FILE);
        if (!crashFile.exists()) return null;
        try (FileInputStream fis = new FileInputStream(crashFile)) {
            byte[] buf = new byte[(int) Math.min(crashFile.length(), 4096)];
            int n = fis.read(buf);
            crashFile.delete();
            return n > 0 ? new String(buf, 0, n, StandardCharsets.UTF_8) : null;
        } catch (Throwable ignored) {
            crashFile.delete();
            return null;
        }
    }

    private String consumeNativeExitReason() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null;
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return null;
            List<ApplicationExitInfo> exits = am.getHistoricalProcessExitReasons(getPackageName(), 0, 1);
            if (exits == null || exits.isEmpty()) return null;
            ApplicationExitInfo info = exits.get(0);
            long ts = info.getTimestamp();
            SharedPreferences prefs = getSharedPreferences(DEBUG_PREFS, Context.MODE_PRIVATE);
            long seenTs = prefs.getLong(KEY_LAST_EXIT_TS, 0L);
            prefs.edit().putLong(KEY_LAST_EXIT_TS, ts).apply();
            int reason = info.getReason();
            if (ts <= seenTs) return null;
            if (reason != ApplicationExitInfo.REASON_CRASH_NATIVE
                && reason != ApplicationExitInfo.REASON_CRASH
                && reason != ApplicationExitInfo.REASON_ANR) {
                return null;
            }
            StringBuilder sb = new StringBuilder();
            sb.append("Cierre previo detectado por Android (")
              .append(Build.MANUFACTURER).append(" ").append(Build.MODEL)
              .append(", API ").append(Build.VERSION.SDK_INT).append(")\n")
              .append("reason=").append(reason)
              .append(" status=").append(info.getStatus())
              .append(" pss=").append(info.getPss() / 1024).append("MB")
              .append("\ndesc=").append(info.getDescription()).append("\n");
            try (InputStream is = info.getTraceInputStream()) {
                if (is != null) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] chunk = new byte[1024];
                    int total = 0, read;
                    while (total < 3000 && (read = is.read(chunk, 0, Math.min(chunk.length, 3000 - total))) > 0) {
                        bos.write(chunk, 0, read);
                        total += read;
                    }
                    sb.append("\ntrace:\n").append(bos.toString(StandardCharsets.UTF_8.name()));
                }
            } catch (Throwable ignored) {}
            return sb.toString();
        } catch (Throwable ignored) {
            return null;
        }
    }

    private void showCrashDialog(final String details) {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
            .setTitle("Diagnóstico técnico (Prueba)")
            .setMessage(details)
            .setPositiveButton("Copiar error", (d, w) -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("DictaVoz error", details));
            })
            .setNegativeButton("Cerrar", null)
            .show();
    }

    private void registerSafeRendererRecovery(final boolean debug) {
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                boolean crashed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail != null && detail.didCrash();
                int prio = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail != null ? detail.rendererPriorityAtExit() : -1;
                if (webView != null) {
                    ViewParent parent = webView.getParent();
                    if (parent instanceof ViewGroup) {
                        ((ViewGroup) parent).removeView(webView);
                    }
                    try { webView.destroy(); } catch (Throwable ignored) {}
                }
                if (debug) {
                    final String msg = "El proceso WebView se detuvo (didCrash=" + crashed + ", priority=" + prio
                        + ", " + Build.MANUFACTURER + " " + Build.MODEL + ", API " + Build.VERSION.SDK_INT + ").";
                    runOnUiThread(() -> showCrashDialog(msg));
                } else {
                    runOnUiThread(() -> recreate());
                }
                return true;
            }
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        final boolean debug = isDebugBuild();
        String prevCrash = null;
        if (debug) {
            installDebugCrashHandler();
            prevCrash = consumePreviousCrash();
            if (prevCrash == null) {
                prevCrash = consumeNativeExitReason();
            }
        }
        registerSafeRendererRecovery(debug);
        registerPlugin(PrivateStore.class);
        registerPlugin(BiometricVault.class);
        registerPlugin(FileExporter.class);
        registerPlugin(ModelManager.class);
        registerPlugin(NativeWhisper.class);
        registerPlugin(Navigation.class);
        registerPlugin(Recording.class);
        registerPlugin(Playback.class);
        registerPlugin(DisabledHttp.class);
        try {
            super.onCreate(savedInstanceState);
        } catch (Throwable t) {
            if (!debug) throw t;
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            String report = "Error en onCreate (" + Build.MANUFACTURER + " " + Build.MODEL + ", API " + Build.VERSION.SDK_INT + "):\n" + sw;
            ScrollView scroll = new ScrollView(this);
            TextView tv = new TextView(this);
            tv.setPadding(36, 48, 36, 36);
            tv.setTextIsSelectable(true);
            tv.setText(report);
            scroll.addView(tv);
            setContentView(scroll);
            return;
        }
        // Impedir capturas de pantalla y miniaturas sin cifrar en Recientes (notas clínicas).
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        // Respetar barra de estado (hora, Wi-Fi, batería) y barra de navegación en Android 15 edge-to-edge.
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (getBridge() == null) { finish(); return; }
                getBridge().triggerWindowJSEvent("dictavozBack");
            }
        });
        View root = findViewById(android.R.id.content);
        if (root != null) {
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom));
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(root);
        }
        if (getBridge() != null) {
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse res = null;
                    // Capacitor atiende esta ruta como proxy HTTP aunque su plugin esté apagado.
                    if (request != null && request.getUrl() != null && request.getUrl().getPath() != null
                            && request.getUrl().getPath().startsWith(Bridge.CAPACITOR_HTTP_INTERCEPTOR_START)) {
                        return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                                new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                    }
                    if (request != null) {
                        res = ModelManager.serveLocalModelFile(MainActivity.this, request.getUrl());
                    }
                    if (res == null) {
                        res = super.shouldInterceptRequest(view, request);
                    }
                    // Habilitar página aislada (COOP/COEP) en https://localhost para WASM multi-hilo (Whisper).
                    if (res != null && request != null && request.getUrl() != null
                            && "https".equals(request.getUrl().getScheme())
                            && "localhost".equals(request.getUrl().getHost())) {
                        Map<String, String> existing = res.getResponseHeaders();
                        Map<String, String> headers = existing != null ? new HashMap<>(existing) : new HashMap<>();
                        headers.put("Cross-Origin-Opener-Policy", "same-origin");
                        headers.put("Cross-Origin-Embedder-Policy", "require-corp");
                        headers.put("Cross-Origin-Resource-Policy", "same-origin");
                        res.setResponseHeaders(headers);
                    }
                    return res;
                }
            });
        }
        if (debug && prevCrash != null) {
            final String msg = prevCrash;
            getWindow().getDecorView().post(() -> showCrashDialog(msg));
        }
    }
}
