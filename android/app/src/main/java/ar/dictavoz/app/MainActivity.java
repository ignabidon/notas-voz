package ar.dictavoz.app;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    private static final String CRASH_FILE = "last_debug_crash.txt";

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

    private void showCrashDialog(final String details) {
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

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        boolean debug = isDebugBuild();
        String prevCrash = null;
        if (debug) {
            installDebugCrashHandler();
            prevCrash = consumePreviousCrash();
        }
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
        if (debug && prevCrash != null) {
            final String msg = prevCrash;
            getWindow().getDecorView().post(() -> showCrashDialog(msg));
        }
    }
}
