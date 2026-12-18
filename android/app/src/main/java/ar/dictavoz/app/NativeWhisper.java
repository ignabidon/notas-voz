package ar.dictavoz.app;

import ai.onnxruntime.OrtSession;
import android.content.Context;
import android.util.Base64;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

@CapacitorPlugin(name = "DictaVozWhisper")
public final class NativeWhisper extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicLong generation = new AtomicLong();
    private WhisperCpu cpu;
    private OrtSession.RunOptions running;

    private boolean trusted(PluginCall call) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                && !getBridge().getConfig().isUsingLegacyBridge()
                && getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) return true;
        call.reject("Origen no admitido");
        return false;
    }

    private void release() {
        if (cpu != null) {
            try { cpu.close(); } catch (Exception ignored) {}
            cpu = null;
        }
    }

    private synchronized long stop() {
        long next = generation.incrementAndGet();
        if (running != null) {
            try { running.setTerminate(true); } catch (Exception ignored) {}
        }
        return next;
    }

    @PluginMethod public void prepare(PluginCall call) {
        if (!trusted(call)) return;
        long session = stop();
        Context ctx = getContext().getApplicationContext();
        try {
            executor.execute(() -> {
                release();
                try {
                    WhisperWeights w = new WhisperWeights(call.getString("model"));
                    int cores = Runtime.getRuntime().availableProcessors();
                    int threads = Math.min(4, Math.max(1, cores));
                    String enc = w.get(ctx, true).getPath();
                    String dec = w.get(ctx, false).getPath();
                    if (session != generation.get()) throw new CancellationException();
                    cpu = new WhisperCpu(enc, dec, w.heads, threads);
                    if (session != generation.get()) throw new CancellationException();
                    JSObject info = new JSObject();
                    info.put("threads", threads);
                    info.put("session", Long.toString(session));
                    call.resolve(info);
                } catch (Exception | LinkageError | OutOfMemoryError e) {
                    release();
                    call.reject("Preparación nativa no disponible", "DV_NATIVE_LOAD_" + e.getClass().getSimpleName());
                }
            });
        } catch (RejectedExecutionException e) {
            call.reject("Preparación nativa no disponible", "DV_NATIVE_LOAD_Shutdown");
        }
    }

    @PluginMethod public void infer(PluginCall call) {
        if (!trusted(call)) return;
        try {
            executor.execute(() -> {
                String session = call.getString("session");
                boolean activeSession = false;
                try (OrtSession.RunOptions opts = new OrtSession.RunOptions()) {
                    synchronized (this) {
                        if (cpu == null || !Long.toString(generation.get()).equals(session)) throw new CancellationException();
                        running = opts;
                        activeSession = true;
                    }
                    byte[] features = null;
                    long[] ids = null;
                    try {
                        String data = call.getString("features");
                        if (data == null || data.length() != 1280000) throw new IllegalArgumentException();
                        features = Base64.decode(data, Base64.NO_WRAP);
                        JSArray prompt = call.getArray("prefix");
                        JSArray suppress = call.getArray("suppress");
                        if (features.length != 960000 || prompt == null || suppress == null
                                || prompt.length() > 96 || prompt.length() < 4
                                || suppress.length() > 256) throw new IllegalArgumentException();
                        ids = new long[prompt.length()];
                        for (int i = 0; i < ids.length; i++) {
                            ids[i] = prompt.getInt(i);
                            if (ids[i] < 0 || ids[i] >= 51865) throw new IllegalArgumentException();
                        }
                        boolean[] excluded = new boolean[51865];
                        for (int i = 0; i < suppress.length(); i++) {
                            int tok = suppress.getInt(i);
                            if (tok < 0 || tok >= 51865) throw new IllegalArgumentException();
                            excluded[tok] = true;
                        }
                        List<Integer> tokens = cpu.run(features, ids, excluded, opts);
                        if (!Long.toString(generation.get()).equals(session)) throw new CancellationException();
                        JSObject out = new JSObject();
                        JSArray result = new JSArray();
                        for (Integer token : tokens) result.put(token.intValue());
                        out.put("tokens", result);
                        call.resolve(out);
                    } finally {
                        if (features != null) Arrays.fill(features, (byte) 0);
                        if (ids != null) Arrays.fill(ids, 0L);
                        synchronized (this) { running = null; }
                    }
                } catch (Exception | LinkageError | OutOfMemoryError e) {
                    if (activeSession && !(e instanceof CancellationException) && !(e instanceof IllegalArgumentException)
                            && !(e instanceof WhisperCpu.LoopException)
                            && Long.toString(generation.get()).equals(session)) {
                        release();
                    }
                    String code = "DV_NATIVE_RUN_" + e.getClass().getSimpleName();
                    for (StackTraceElement frame : e.getStackTrace()) {
                        if (frame.getClassName().startsWith("ar.dictavoz.app.")) {
                            code += "_" + frame.getMethodName() + "_" + frame.getLineNumber();
                            break;
                        }
                    }
                    call.reject("Inferencia nativa interrumpida", code);
                }
            });
        } catch (RejectedExecutionException e) {
            call.reject("Inferencia nativa interrumpida", "DV_NATIVE_RUN_Shutdown");
        }
    }

    @PluginMethod public void cancel(PluginCall call) {
        if (!trusted(call)) return;
        stop();
        try { executor.execute(this::release); } catch (RejectedExecutionException ignored) {}
        call.resolve();
    }

    @Override protected void handleOnDestroy() {
        stop();
        try { executor.execute(this::release); } catch (RejectedExecutionException ignored) {}
        executor.shutdown();
        super.handleOnDestroy();
    }
}
