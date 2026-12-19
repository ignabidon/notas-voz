package ar.dictavoz.app;

import androidx.webkit.WebViewFeature;
import java.util.Collections;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.core.view.WindowCompat;

@CapacitorPlugin(name = "DictaVozNavigation")
public class Navigation extends Plugin {
    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }


    @PluginMethod public void appearance(PluginCall call) {
        try {
            assertOrigin();
            android.app.Activity act = getActivity();
            if (act == null || act.isFinishing() || act.isDestroyed()) {
                call.reject("Pantalla no disponible.");
                return;
            }
            act.runOnUiThread(() -> {
                if (act.isFinishing() || act.isDestroyed()) { call.reject("Pantalla no disponible."); return; }
                android.view.Window window = act.getWindow();
                if (window == null) { call.reject("Ventana no disponible."); return; }
                boolean light = call.getBoolean("light", true);
                WindowCompat.getInsetsController(window, window.getDecorView()).setAppearanceLightStatusBars(light);
                window.setStatusBarColor(android.graphics.Color.TRANSPARENT);
                window.getDecorView().setBackgroundColor(light ? 0xfffffaf6 : 0xff171622);
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo actualizar la apariencia.");
        }
    }

    /** Al bloquear la bóveda: borra la caché de recursos de la WebView (no toca notas, audios ni modelos). */
    @PluginMethod public void clearCache(PluginCall call) {
        try {
            assertOrigin();
            android.app.Activity act = getActivity();
            if (act == null || act.isDestroyed()) { call.resolve(); return; }
            act.runOnUiThread(() -> {
                getBridge().getWebView().clearCache(true);
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo limpiar la caché.");
        }
    }

    @PluginMethod public void exit(PluginCall call) {
        try {
            assertOrigin();
            android.app.Activity act = getActivity();
            if (act == null || act.isFinishing() || act.isDestroyed()) {
                call.resolve();
                return;
            }
            act.runOnUiThread(() -> {
                if (!act.isFinishing() && !act.isDestroyed()) act.finishAndRemoveTask();
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo cerrar la aplicación.");
        }
    }
}
