package ar.dictavoz.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Enciende y apaga el servicio de grabación y vigila si Android silenció el micrófono.
 * El audio lo capta la WebView, no esta clase: las capturas propias se reconocen porque aparecen
 * entre {@code prepare} (antes de pedir el micrófono) y los primeros segundos de {@code start}.
 */
@CapacitorPlugin(name = "DictaVozRecording")
public class Recording extends Plugin {
    private static final long ADOPT_MS = 3000;
    private static volatile Recording current;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Set<Integer> before = new HashSet<>();
    private final Set<Integer> ours = new HashSet<>();
    private AudioManager.AudioRecordingCallback monitor;
    private long adoptUntil;
    private boolean silenced;
    private boolean paused;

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

    private AudioManager audio() { return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE); }

    /** Anota las capturas que ya existían, para no confundirlas con la propia. */
    @PluginMethod public void prepare(PluginCall call) {
        try {
            assertOrigin();
            main.post(() -> {
                stopMonitor();
                if (Build.VERSION.SDK_INT >= 29) {
                    for (AudioRecordingConfiguration c : audio().getActiveRecordingConfigurations()) before.add(c.getClientAudioSessionId());
                }
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo preparar la grabación.");
        }
    }

    /** Enciende el servicio, o actualiza la notificación (en pausa / grabando). */
    @PluginMethod public void start(PluginCall call) {
        try {
            assertOrigin();
            boolean nowPaused = Boolean.TRUE.equals(call.getBoolean("paused", false));
            if (Build.VERSION.SDK_INT >= 33 && getActivity() != null && !nowPaused
                    && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(), new String[] {Manifest.permission.POST_NOTIFICATIONS}, 4101);
            }
            main.post(() -> {
                try {
                    paused = nowPaused;
                    startMonitor();
                    RecordingService.show(getContext(), paused, silenced);
                    call.resolve();
                } catch (RuntimeException e) {
                    call.reject("No se pudo activar la grabación en segundo plano.");
                }
            });
        } catch (Exception e) {
            call.reject("No se pudo activar la grabación en segundo plano.");
        }
    }

    @PluginMethod public void stop(PluginCall call) {
        try {
            assertOrigin();
            main.post(() -> {
                stopMonitor();
                RecordingService.hide(getContext());
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("No se pudo detener el servicio de grabación.");
        }
    }

    /** AudioRecordingCallback: Android avisa cada vez que cambian las capturas activas. */
    private void startMonitor() {
        if (Build.VERSION.SDK_INT < 29 || monitor != null) return;
        adoptUntil = SystemClock.elapsedRealtime() + ADOPT_MS;
        monitor = new AudioManager.AudioRecordingCallback() {
            @Override public void onRecordingConfigChanged(List<AudioRecordingConfiguration> configs) { evaluate(configs); }
        };
        audio().registerAudioRecordingCallback(monitor, main);
        // El registro no informa el estado inicial.
        for (long delay : new long[] {0, 800, ADOPT_MS - 200}) main.postDelayed(this::check, delay);
    }

    private void check() {
        if (monitor != null && Build.VERSION.SDK_INT >= 29) evaluate(audio().getActiveRecordingConfigurations());
    }

    private void evaluate(List<AudioRecordingConfiguration> configs) {
        if (monitor == null || Build.VERSION.SDK_INT < 29) return;
        boolean adopting = SystemClock.elapsedRealtime() <= adoptUntil;
        boolean now = false;
        for (AudioRecordingConfiguration c : configs) {
            int id = c.getClientAudioSessionId();
            if (adopting && !before.contains(id)) ours.add(id);
            if (ours.contains(id) && c.isClientSilenced()) now = true;
        }
        if (now == silenced) return;
        silenced = now;
        getBridge().triggerWindowJSEvent(now ? "dictavozMicSilenced" : "dictavozMicRestored");
        RecordingService.update(getContext(), paused, silenced);
    }

    private void stopMonitor() {
        if (Build.VERSION.SDK_INT >= 29 && monitor != null) audio().unregisterAudioRecordingCallback(monitor);
        monitor = null;
        silenced = false;
        before.clear();
        ours.clear();
    }

    @Override protected void handleOnDestroy() {
        stopMonitor();
        RecordingService.hide(getContext());
        if (current == this) current = null;
    }
}
