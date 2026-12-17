package ar.dictavoz.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

/**
 * Enciende y apaga el servicio de reproducción. El audio lo reproduce la WebView, que además pide y
 * abandona el AudioFocus por su cuenta: pedirlo también desde acá le quitaría el foco y lo pausaría.
 */
@CapacitorPlugin(name = "DictaVozPlayback")
public class Playback extends Plugin {
    private static volatile Playback current;
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override public void load() { current = this; }

    /** Órdenes de la notificación o del sistema (auriculares desconectados). Nombres de evento fijos. */
    static void send(String event) {
        Playback plugin = current;
        if (plugin != null && plugin.getBridge() != null) plugin.getBridge().triggerWindowJSEvent(event);
    }

    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }

    @PluginMethod public void start(PluginCall call) {
        try {
            assertOrigin();
            boolean paused = Boolean.TRUE.equals(call.getBoolean("paused", false));
            if (Build.VERSION.SDK_INT >= 33 && getActivity() != null && !paused
                    && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(), new String[] {Manifest.permission.POST_NOTIFICATIONS}, 4102);
            }
            main.post(() -> {
                try {
                    PlaybackService.show(getContext(), paused);
                    call.resolve();
                } catch (RuntimeException e) {
                    call.reject("No se pudo activar la reproducción en segundo plano.");
                }
            });
        } catch (Exception e) {
            call.reject("No se pudo activar la reproducción en segundo plano.");
        }
    }

    @PluginMethod public void stop(PluginCall call) {
        try {
            assertOrigin();
            main.post(() -> {
                PlaybackService.hide(getContext());
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo detener el servicio de reproducción.");
        }
    }

    @Override protected void handleOnDestroy() {
        PlaybackService.hide(getContext());
        if (current == this) current = null;
    }
}
