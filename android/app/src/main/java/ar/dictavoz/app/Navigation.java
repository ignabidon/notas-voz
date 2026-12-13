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
        assertOrigin();
        getActivity().runOnUiThread(() -> {
            android.view.Window window = getActivity().getWindow();
            boolean light = call.getBoolean("light", true);
            WindowCompat.getInsetsController(window, window.getDecorView()).setAppearanceLightStatusBars(light);
            window.setStatusBarColor(android.graphics.Color.TRANSPARENT);
            window.getDecorView().setBackgroundColor(light ? 0xfff7f2ea : 0xff282229);
            call.resolve();
        });
    }

    @PluginMethod public void exit(PluginCall call) {
        assertOrigin();
        getActivity().runOnUiThread(() -> {
            getActivity().finishAndRemoveTask();
            call.resolve();
        });
    }
}
