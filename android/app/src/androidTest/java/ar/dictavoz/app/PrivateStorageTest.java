package ar.dictavoz.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PrivateStorageTest {
    private static final String PASS = "frase de prueba inventada 901";
    private final Instrumentation ins = InstrumentationRegistry.getInstrumentation();

    private Object js(WebView view, String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> response = new AtomicReference<>();
        ins.runOnMainSync(() -> view.evaluateJavascript(script, value -> { response.set(value); done.countDown(); }));
        assertTrue("La WebView dejó de responder", done.await(8, TimeUnit.SECONDS));
        return new JSONTokener(response.get()).nextValue();
    }
    private Object waitFor(WebView view, String script, String message) throws Exception {
        for (int i = 0; i < 120; i++) {
            Object result = js(view, script);
            if (result != null && result != JSONObject.NULL && !Boolean.FALSE.equals(result)) return result;
            SystemClock.sleep(250);
        }
        throw new AssertionError(message);
    }
    @Test public void storageRoundTrip() throws Exception {
        Bundle args = InstrumentationRegistry.getArguments();
        boolean legacy = "seed".equals(args.getString("phase"));
        boolean restore = "restore".equals(args.getString("phase"));
        boolean export = "backup".equals(args.getString("phase"));
        Intent intent = new Intent().setClassName(ins.getTargetContext().getPackageName(), "ar.dictavoz.app.MainActivity");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity = (MainActivity) ins.startActivitySync(intent);
        try {
            WebView view = activity.getBridge().getWebView();
            assertNotNull(view);
            Object ready = waitFor(view, legacy ? "typeof k2RestoreEmpty==='function'" :
                    "document.documentElement && document.documentElement.dataset.androidStorage",
                "La app no terminó de inicializar el almacenamiento; el plugin está registrado: "
                    + (activity.getBridge().getPlugin("DictaVozPrivateStore") != null));
            if (!legacy && !"ready".equals(ready)) {
                throw new AssertionError("Inicio bloqueado: " + js(view, "JSON.stringify([document.documentElement.dataset.androidStoragePhase,"
                    + "document.documentElement.dataset.androidStorageError])"));
            }
            if ("native".equals(args.getString("phase"))) {
                assertNotNull(activity.getBridge().getPlugin("DictaVozWhisper"));
                // Solo en este emulador sin datos personales. No registrar audio ni respuestas del modelo.
                js(view, "window.lab=[];window.Worker=class extends Worker{constructor(...args){super(...args);"
                    + "this.addEventListener('error',e=>lab.push('worker '+e.message));"
                    + "this.addEventListener('message',({data:d})=>{"
                    + "if(d.type==='error')lab.push(d.stage+' '+String(d.message).slice(0,160));"
                    + "if(d.type==='native')lab.push(d.action);"
                    + "if(d.type==='note')lab.push(d.text.slice(0,120));});}};true");
                String speech;
                try (java.io.InputStream in = ins.getContext().getAssets().open("voz.pcm")) {
                    speech = android.util.Base64.encodeToString(in.readAllBytes(), android.util.Base64.NO_WRAP);
                }
                for (String model : new String[]{"base", "small", "tiny"}) {
                    js(view, "window.testCpu=null;(async()=>{"
                        + "const raw=Uint8Array.from(atob('" + speech + "'),c=>c.charCodeAt(0));"
                        + "const audio=Float32Array.from(new Int16Array(raw.buffer),v=>v/32768);"
                        + "$('model').value='Xenova/whisper-" + model + "';$('accel').value='auto';"
                        + "const readyCpu=await ensureModel();"
                        + "if(readyCpu.backend!=='CPU nativa')throw Error('carga');"
                        + "const t=performance.now();const result=await call({type:'run',audio},[audio.buffer]);"
                        + "if(result.backend!=='CPU nativa')throw Error('inferencia');"
                        + "if(!/buenos días|vamos a contar|cuatro|cinco|seis|siete/i.test(result.text))throw Error('voz no reconocida');"
                        + "return 'ok '+Math.round(performance.now()-t)+' ms';"
                        + "})().then(v=>window.testCpu=v,e=>window.testCpu='error '+e.message);");
                    String status = "";
                    for (int i = 0; i < 300; i++) {
                        Object v = js(view, "window.testCpu");
                        if (v instanceof String) { status = (String)v; break; }
                        SystemClock.sleep(1000);
                    }
                    if (!status.startsWith("ok ")) {
                        throw new AssertionError(model + " " + status + " " + js(view,
                            "JSON.stringify([navigator.userAgent,Capacitor.isPluginAvailable('DictaVozWhisper'),lab,diagLines.filter(x=>x.includes('DV_NATIVE_'))])"));
                    }
                    Bundle metrics = new Bundle();
                    metrics.putString("stream", "Whisper Android " + model + " " + status + "\n");
                    ins.sendStatus(1, metrics);
                }
                // Motor «Al toque» (tinyasr en WebAssembly): lee sus archivos del paquete y reconoce la misma voz.
                js(view, "window.testAlToque=null;(async()=>{"
                    + "const raw=Uint8Array.from(atob('" + speech + "'),c=>c.charCodeAt(0));"
                    + "const audio=Float32Array.from(new Int16Array(raw.buffer),v=>v/32768);"
                    + "if(!DICTAVOZ_BUNDLED_MODELS.includes(ALTOQUE))throw Error('no incluido');"
                    + "$('model').value=ALTOQUE;await ensureModel();"
                    + "const t=performance.now();const result=await call({type:'run',audio},[audio.buffer]);"
                    + "if(!/buenos días|vamos a contar|cuatro|cinco|seis|siete|[4-7]/i.test(result.text))throw Error('voz no reconocida');"
                    + "return 'ok '+Math.round(performance.now()-t)+' ms';"
                    + "})().then(v=>window.testAlToque=v,e=>window.testAlToque='error '+e.message);");
                String altoque = "";
                for (int i = 0; i < 300; i++) {
                    Object v = js(view, "window.testAlToque");
                    if (v instanceof String) { altoque = (String)v; break; }
                    SystemClock.sleep(1000);
                }
                if (!altoque.startsWith("ok ")) {
                    throw new AssertionError("Al toque " + altoque + " " + js(view,
                        "JSON.stringify(diagLines.filter(x=>x.includes('Al toque')))"));
                }
                Bundle metrics = new Bundle();
                metrics.putString("stream", "Al toque Android " + altoque + "\n");
                ins.sendStatus(1, metrics);
                return;
            }
            if ("models".equals(args.getString("phase")) || "offline".equals(args.getString("phase"))) {
                boolean install = "models".equals(args.getString("phase"));
                assertNotNull(activity.getBridge().getPlugin("DictaVozNavigation"));
                js(view, "window.modelResult=null;(async()=>{"
                    + "await Capacitor.Plugins.DictaVozNavigation.appearance({light:true});"
                    + "const plugin=Capacitor.Plugins.DictaVozModels;"
                    + "for(const model of ['Xenova/whisper-small','Xenova/whisper-tiny']){"
                    + (install ? "await plugin.downloadModel({model});" : "")
                    + "if(!(await plugin.listModels()).installed.includes(model))throw Error(model);"
                    + "const r=await fetch('/models/'+model+'/quantize_config.json');"
                    + "if(!r.ok)throw Error('offline');await r.json();}"
                    + "})().then(()=>window.modelResult='ok',e=>window.modelResult=String(e.message));");
                for (int i = 0; i < 360; i++) {
                    Object result = js(view, "window.modelResult");
                    if (result instanceof String) {
                        assertEquals("ok", result);
                        return;
                    }
                    SystemClock.sleep(1000);
                }
                throw new AssertionError("Tiempo agotado en modelos");
            }
            String copy = args.getString("copy");
            String pass = JSONObject.quote(PASS);
            String backup = "const made = await copiaMake(null,{completa:true});"
                + "if(made.r.audios!==1||made.r.fragmentos!==3||made.omitidos)throw Error('copia-incompleta');"
                + "const data=new Uint8Array(await made.file.arrayBuffer());return btoa(String.fromCharCode(...data));";
            String task;
            if (legacy || restore) {
                assertNotNull(copy);
                task = "const bytes=Uint8Array.from(atob(" + JSONObject.quote(copy) + "),c=>c.charCodeAt(0));"
                    + "const r=await k2RestoreEmpty(new Blob([bytes])," + pass + ");"
                    + "if(r.audios!==1||r.fragmentos!==3)throw Error('restauracion-incompleta');return 'ok';";
            } else {
                task = "if(vault.state!=='locked')throw Error('no-bloqueada-'+vault.state);"
                    + "await vault.unlockPassword(" + pass + ");await vaultAfterUnlock();"
                    + "if(localStorage.getItem(VAULT_HEADER)!==null||localStorage.getItem(CONV_KEY)!==null)throw Error('almacen-anterior');"
                    + "const note=JSON.parse(vaultStore.getItem(CONV_KEY));"
                    + "if(note.entries.length!==2||!note.entries[0].text.includes('X-901'))throw Error('texto');"
                    + "const db=await anDb();if(!db.privateAudio)throw Error('audio-no-nativo');"
                    + "const check=await anAudioHealth(db,vault.audioKey,vault.header.id,'audio-inventado-1');"
                    + "if(!check.ok)throw Error('integridad');"
                    + "const parts=await anReadAudio(db,vault.audioKey,vault.header.id,'audio-inventado-1');"
                    + "const first=new Uint8Array(await parts[0].blob.arrayBuffer());"
                    + "const last=new Uint8Array(await parts[1].blob.arrayBuffer());"
                    + "if(first.length!==1000||first[0]!==7||first[999]!==8||last.length!==50||last[49]!==9)throw Error('audio');"
                    + (export ? backup : "return 'ok';");
            }
            js(view, "window.__dvResult=null;(async()=>{" + task
                + "})().then(value=>window.__dvResult={value},error=>window.__dvResult={error:String(error.message||error)});");
            JSONObject result = new JSONObject(waitFor(view, "JSON.stringify(window.__dvResult||null)==='null'?null:JSON.stringify(window.__dvResult)",
                "No terminó la operación de almacenamiento").toString());
            assertTrue(result.optString("error"), result.has("value"));
            if (legacy) {
                // La escritura a disco de Web Storage del APK antiguo es diferida.
                assertEquals(Boolean.TRUE, js(view, "!!localStorage.getItem(VAULT_HEADER)"));
                SystemClock.sleep(6000);
            }
            if (export) {
                try (FileOutputStream out = ins.getTargetContext().openFileOutput("android-test-copy.b64", 0)) {
                    out.write(result.getString("value").getBytes(StandardCharsets.US_ASCII));
                }
                File directory = ins.getTargetContext().getNoBackupFilesDir();
                assertTrue(new File(directory, "dictavoz.sqlite").isFile());
                File[] files = new File(directory, "dictavoz-chunks").listFiles();
                assertNotNull(files);
                assertEquals(3, files.length);
            } else assertEquals("ok", result.getString("value"));
        } finally { ins.runOnMainSync(activity::finish); }
    }
}
