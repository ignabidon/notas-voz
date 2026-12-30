package ar.dictavoz.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Intent;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Segundo plano en un emulador desechable y SIN datos previos: bloqueo de la bóveda, reproducción,
 * AudioFocus, servicios en primer plano y proxy HTTP cerrado. Solo datos inventados.
 */
@RunWith(AndroidJUnit4.class)
public class BackgroundTest {
    private final Instrumentation ins = InstrumentationRegistry.getInstrumentation();
    private MainActivity activity;
    private WebView view;

    private Object js(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> response = new AtomicReference<>();
        ins.runOnMainSync(() -> view.evaluateJavascript(script, value -> { response.set(value); done.countDown(); }));
        assertTrue("La WebView dejó de responder", done.await(8, TimeUnit.SECONDS));
        return new JSONTokener(response.get()).nextValue();
    }

    private void waitJs(String condition, String message) throws Exception {
        for (int i = 0; i < 120; i++) {
            if (Boolean.TRUE.equals(js("(()=>{try{return !!(" + condition + ")}catch(e){return false}})()"))) return;
            SystemClock.sleep(250);
        }
        throw new AssertionError(message + " · " + js("JSON.stringify([document.visibilityState,typeof vault!=='undefined'&&vault.state,!!window.__viejo,"
                + "typeof diagLines!=='undefined'?diagLines.slice(-8):[]])"));
    }

    private String shell(String command) throws Exception {
        try (ParcelFileDescriptor out = ins.getUiAutomation().executeShellCommand(command);
             InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(out)) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) bytes.write(buffer, 0, n);
            return bytes.toString("UTF-8");
        }
    }

    /** Sección de dumpsys audio con quién tiene el foco ahora. */
    private String focusStack() throws Exception {
        String all = shell("dumpsys audio");
        int start = all.indexOf("Audio Focus stack entries");
        assertTrue("dumpsys audio sin pila de foco", start >= 0);
        int end = all.indexOf("\n\n", start);
        return all.substring(start, end < 0 ? Math.min(all.length(), start + 3000) : end);
    }

    private void waitShell(String what, Check check) throws Exception {
        String last = "";
        for (int i = 0; i < 40; i++) {
            last = check.run();
            if (last == null) return;
            SystemClock.sleep(250);
        }
        throw new AssertionError(what + " · " + last.substring(0, Math.min(last.length(), 1500)));
    }
    private interface Check { String run() throws Exception; }

    private void waitService(String name, int type) throws Exception {
        String pack = ins.getTargetContext().getPackageName();
        waitShell("No quedó en primer plano " + name, () -> {
            String s = shell("dumpsys activity services " + pack + "/ar.dictavoz.app." + name);
            return s.contains("isForeground=true") && s.matches("(?is).*types=(0x)?0*" + Integer.toHexString(type) + "\\b.*") ? null
                    : s.replaceAll("(?s)^.*?ServiceRecord", "ServiceRecord");
        });
    }

    private void open() throws Exception {
        Intent intent = new Intent().setClassName(ins.getTargetContext().getPackageName(), "ar.dictavoz.app.MainActivity");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        activity = (MainActivity) ins.startActivitySync(intent);
        view = activity.getBridge().getWebView();
    }

    /** El bloqueo completo termina recargando la página: primero exige que la página vieja se haya ido en segundo plano;
     *  si Android frena la carga de scripts mientras está oculta, vuelve al frente para confirmar que quedó bloqueada. */
    private void waitReloadLocked(String message) throws Exception {
        waitJs("!window.__viejo", message);
        for (int i = 0; i < 20; i++) {
            if (Boolean.TRUE.equals(js("(()=>{try{return !window.__viejo && vault.state==='locked' && !document.getElementById('vaultLock').hidden}catch(e){return false}})()"))) return;
            SystemClock.sleep(250);
        }
        if ("hidden".equals(js("document.visibilityState")) && Boolean.FALSE.equals(js("typeof vault!=='undefined'"))) {
            toFront();
        }
        waitJs("!window.__viejo && vault.state==='locked' && !document.getElementById('vaultLock').hidden", message);
    }

    private void toBackground() throws Exception {
        ins.runOnMainSync(() -> activity.moveTaskToBack(true));
        waitJs("document.visibilityState==='hidden'", "La app no pasó a segundo plano");
    }

    private void toFront() throws Exception {
        ins.runOnMainSync(() -> {});
        shell("am start -n " + ins.getTargetContext().getPackageName() + "/ar.dictavoz.app.MainActivity");
        waitJs("document.visibilityState==='visible'", "La app no volvió al frente");
    }

    private void unlock(String pass) throws Exception {
        js("document.getElementById('vaultLockPass').value=" + pass + ";document.getElementById('vaultLockGo').click();true");
        waitJs("vault.state==='open' && document.getElementById('vaultLock').hidden && convStore.data", "No desbloqueó");
    }

    private static String tone(int seconds) {
        return "window.__s=null;(async()=>{const rate=8000,n=rate*" + seconds + ",b=new DataView(new ArrayBuffer(44+n*2));"
            + "const t=(o,x)=>[...x].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));"
            + "t(0,'RIFF');b.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);"
            + "b.setUint32(24,rate,true);b.setUint32(28,rate*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);t(36,'data');b.setUint32(40,n*2,true);"
            + "for(let i=0;i<n;i++)b.setInt16(44+i*2,Math.sin(i/6)*3000,true);"
            + "const url=URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}));"
            // El reproductor real de la app, con un audio generado en lugar de uno guardado.
            + "const s=e3Current={loading:false,audio:new Audio(url),url,timer:null,epoch:e3Epoch,root:document.body.appendChild(document.createElement('div')),"
            + "button:document.createElement('button'),status:document.createElement('small')};"
            + "e3Watch(s);s.audio.onended=()=>e3Stop();await s.audio.play();window.__s=s;})();true";
    }

    @Test public void lockAndBackgroundAudio() throws Exception {
        String pack = ins.getTargetContext().getPackageName();
        ins.getUiAutomation().grantRuntimePermission(pack, android.Manifest.permission.RECORD_AUDIO);
        ins.getUiAutomation().grantRuntimePermission(pack, "android.permission.POST_NOTIFICATIONS");
        open();
        try {
            waitJs("document.documentElement.dataset.androidStorage==='ready' && typeof vault!=='undefined' && convStore.data", "No inició");

            // CapacitorHttp sin métodos de red y su ruta de proxy cerrada.
            js("window.__http=null;fetch('/_capacitor_http_interceptor_?u=https%3A%2F%2Fexample.com').then(r=>window.__http=r.status,()=>window.__http=-1);true");
            waitJs("window.__http!==null", "El proxy no respondió");
            assertEquals(403, js("window.__http"));
            assertEquals("", js("Capacitor.PluginHeaders.find(p=>p.name==='CapacitorHttp').methods.map(m=>m.name)"
                    + ".filter(n=>['request','get','post','put','patch','delete'].includes(n)).join()"));

            String pass = JSONObject.quote("frase inventada de segundo plano 77");
            js("ajShow('proteccion');document.getElementById('vaultEnable').click();document.getElementById('vaultNew').value=" + pass
                    + ";document.getElementById('vaultNew2').value=" + pass + ";document.getElementById('vaultSetupGo').click();true");
            waitJs("!document.getElementById('vaultRecoveryBox').hidden", "No activó la protección");
            js("document.getElementById('vaultRecoverySaved').click();document.getElementById('vaultRecoveryDone').click();true");

            js(tone(25));
            waitJs("window.__s && !__s.audio.paused && __s.audio.currentTime>0.5", "No reproduce");
            waitService("PlaybackService", 0x2);
            // La notificación es de estilo reproductor: los botones «Pausar» y «Detener» se ven sin expandirla.
            waitShell("La notificación de reproducción no es de estilo reproductor", () -> {
                for (String record : shell("dumpsys notification --noredact").split("NotificationRecord\\(")) {
                    if (record.contains("pkg=" + pack) && record.contains("Notification$MediaStyle")) return null;
                }
                return "sin MediaStyle";
            });
            waitShell("La WebView no pidió AudioFocus", () -> { String f = focusStack(); return f.contains(pack) ? null : f; });

            toBackground();
            SystemClock.sleep(3000);
            assertEquals(Boolean.TRUE, js("vault.state==='open' && !document.getElementById('vaultLock').hidden"));
            double before = ((Number) js("__s.audio.currentTime")).doubleValue();
            SystemClock.sleep(2000);
            assertTrue("El audio se cortó al bloquear", ((Number) js("__s.audio.currentTime")).doubleValue() > before + 1);

            js("window.dispatchEvent(new Event('dictavozPlaybackToggle'));true");
            // En pausa Chromium conserva el foco; lo abandona al detener (se comprueba más abajo).
            waitJs("__s.audio.paused && __s.button.textContent==='Reanudar'", "No pausó en segundo plano");
            js("window.dispatchEvent(new Event('dictavozPlaybackToggle'));true");
            waitJs("!__s.audio.paused", "No reanudó en segundo plano");

            // «Detener» de la notificación: llega al servicio como orden real.
            js("window.__viejo=true");
            ins.getTargetContext().startService(new Intent().setClassName(pack, "ar.dictavoz.app.PlaybackService")
                    .setAction("ar.dictavoz.app.CORTAR"));
            waitReloadLocked("No completó el bloqueo al terminar");
            waitShell("No abandonó el AudioFocus al detener", () -> { String f = focusStack(); return f.contains(pack) ? f : null; });

            // Sin nada en curso: salir bloquea enseguida.
            toFront();
            unlock(pass);
            js("window.__viejo=true");
            toBackground();
            waitReloadLocked("No bloqueó al salir");

            // Servicio de grabación: sigue en primer plano y con la bóveda tapada, sin bloquear mientras graba.
            toFront();
            unlock(pass);
            js("recordingPrepare().then(()=>recordingService(true));true");
            waitService("RecordingService", 0x80);
            js("recordingService(false);true");
            waitShell("El servicio de grabación no se apagó", () -> {
                String s = shell("dumpsys activity services " + pack + "/ar.dictavoz.app.RecordingService");
                return s.contains("isForeground=true") ? s : null;
            });
        } finally { ins.runOnMainSync(activity::finish); }
    }
}
