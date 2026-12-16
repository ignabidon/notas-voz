package ar.dictavoz.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

/** Puente mínimo para encender y apagar el servicio de grabación. */
@CapacitorPlugin(name = "DictaVozRecording")
public class Recording extends Plugin {
    private static volatile Recording current;

    @Override public void load() { current = this; }

    static void requestStop() {
        Recording plugin = current;
        if (plugin != null && plugin.getBridge() != null) plugin.getBridge().triggerWindowJSEvent("dictavozStopRecording");
    }

    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }

    /** Enciende el servicio, o actualiza la notificación (en pausa / grabando). */
    @PluginMethod public void start(PluginCall call) {
        try {
            assertOrigin();
            if (Build.VERSION.SDK_INT >= 33 && getActivity() != null && !call.getBoolean("paused", false)
                    && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(), new String[] {Manifest.permission.POST_NOTIFICATIONS}, 4101);
            }
            Intent intent = new Intent(getContext(), RecordingService.class)
                    .setAction(RecordingService.ACTION_START)
                    .putExtra(RecordingService.EXTRA_PAUSED, call.getBoolean("paused", false));
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve(new JSObject());
        } catch (Exception e) {
            call.reject("No se pudo activar la grabación en segundo plano.");
        }
    }

    @PluginMethod public void stop(PluginCall call) {
        try {
            assertOrigin();
            getContext().stopService(new Intent(getContext(), RecordingService.class));
            call.resolve(new JSObject());
        } catch (Exception e) {
            call.reject("No se pudo detener el servicio de grabación.");
        }
    }

    @Override protected void handleOnDestroy() {
        getContext().stopService(new Intent(getContext(), RecordingService.class));
        if (current == this) current = null;
    }
}
