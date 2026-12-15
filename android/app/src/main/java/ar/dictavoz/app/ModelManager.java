package ar.dictavoz.app;

import android.content.Context;
import android.net.Uri;
import android.os.StatFs;
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Descarga permanente y verificada por SHA-256 de modelos opcionales de Whisper
 * (Tiny y Small) en Android (M4). Guarda en noBackupFilesDir/dictavoz-models/
 * para sobrevivir reinicios y actualizaciones del APK sin depender de caché volátil.
 */
@CapacitorPlugin(name = "DictaVozModels")
public final class ModelManager extends Plugin {
    private static final String MODELS_DIR = "dictavoz-models";
    private static final String READY_FILE = ".ready";
    private static final long MIN_FREE_MARGIN = 50L * 1024L * 1024L;
    private static final int CONNECT_TIMEOUT_MS = 20000;
    private static final int READ_TIMEOUT_MS = 60000;

    private static final class FileSpec {
        final String path;
        final long bytes;
        final String sha256;
        FileSpec(String path, long bytes, String sha256) {
            this.path = path;
            this.bytes = bytes;
            this.sha256 = sha256;
        }
    }

    private static final class ModelSpec {
        final String id;
        final String revision;
        final FileSpec[] files;
        final long totalBytes;
        ModelSpec(String id, String revision, FileSpec[] files) {
            this.id = id;
            this.revision = revision;
            this.files = files;
            long sum = 0L;
            for (FileSpec f : files) sum += f.bytes;
            this.totalBytes = sum;
        }
    }

    // Archivos de tokenizador/preprocesador compartidos (idénticos en Tiny, Base y Small).
    private static FileSpec[] buildFiles(
            long cfgBytes, String cfgSha,
            long genBytes, String genSha,
            long qBytes, String qSha,
            long decBytes, String decSha,
            long encBytes, String encSha) {
        return new FileSpec[]{
            new FileSpec("config.json", cfgBytes, cfgSha),
            new FileSpec("generation_config.json", genBytes, genSha),
            new FileSpec("preprocessor_config.json", 339L, "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d"),
            new FileSpec("tokenizer.json", 2480466L, "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566"),
            new FileSpec("tokenizer_config.json", 282683L, "2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce"),
            new FileSpec("vocab.json", 1036584L, "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a"),
            new FileSpec("merges.txt", 493869L, "2df2990a395e35e8dfbc7511e08c12d56018d8d04691e0133e5d63b21e154dc6"),
            new FileSpec("added_tokens.json", 2082L, "ce949fe720c14311cb6c446e69cfe340dc669d7b006077a6feed6ae571dd7e88"),
            new FileSpec("normalizer.json", 52666L, "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd"),
            new FileSpec("special_tokens_map.json", 2194L, "e67ae3a0aaa99abcd9f187138e12db1f65c16a14761c50ef10eef2c174a7a691"),
            new FileSpec("quantize_config.json", qBytes, qSha),
            new FileSpec("onnx/decoder_model_merged_quantized.onnx", decBytes, decSha),
            new FileSpec("onnx/encoder_model_quantized.onnx", encBytes, encSha)
        };
    }

    private static final Map<String, ModelSpec> CATALOG = new LinkedHashMap<>();
    static {
        CATALOG.put("Xenova/whisper-tiny", new ModelSpec(
            "Xenova/whisper-tiny",
            "5332fcc35e32a33b86612b9a57a89be7906102b1",
            buildFiles(
                2248L, "2b2e4e519084e0ea028b19b153f95202735a971870d6844aa26e559edd292e94",
                3716L, "68ac791fcb4999461a313472125042934656240ba1cba7d1c2627fcbb19ac24c",
                2840L, "5be0072d627cc8094c2051c38629aed10a509844f562de6d17277756ff0a602c",
                30727765L, "6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0",
                10124910L, "fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e")));
        CATALOG.put("Xenova/whisper-small", new ModelSpec(
            "Xenova/whisper-small",
            "2d67713f236afa48a18992566e7647f6ca848e13",
            buildFiles(
                2232L, "5a6429d21d7a3379dd0861b74510f9f7076f32b563bffc9fcb072482d55ab3be",
                3837L, "0b7407a4e53a677f826e03c75d409e6f830663932bf43dda3b08c5efa2223279",
                2840L, "8d753d43dd1af715b29f7b471008e5161aca34deaadfa347d109b60a1d474d84",
                156780950L, "fcfc6100dc7339e7507e10f8b274350be7c4f8d8b575f0293f94cc0e156d6d24",
                92324809L, "969f5ac12974340386bf7a02ea6626003e5e2dee396ffc6ab0eec282bf55ba06")));
    }

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);

    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }

    private static File modelDir(Context ctx, String modelId) {
        return new File(new File(ctx.getNoBackupFilesDir(), MODELS_DIR), modelId);
    }

    private static boolean isInstalled(Context ctx, ModelSpec spec) {
        File dir = modelDir(ctx, spec.id);
        if (!new File(dir, READY_FILE).isFile()) return false;
        for (FileSpec f : spec.files) {
            File target = new File(dir, f.path);
            if (!target.isFile() || target.length() != f.bytes) return false;
        }
        return true;
    }

    /**
     * Sirve archivos de modelos opcionales descargados cuando la WebView pide
     * https://localhost/models/Xenova/whisper-(tiny|small)/...
     */
    public static WebResourceResponse serveLocalModelFile(Context ctx, Uri uri) {
        if (uri == null || !"https".equals(uri.getScheme()) || !"localhost".equals(uri.getHost())) {
            return null;
        }
        String path = uri.getPath();
        if (path == null || !path.startsWith("/models/")) return null;
        String rel = path.substring("/models/".length());
        if (rel.contains("..") || rel.contains("\\")) return null;
        for (ModelSpec spec : CATALOG.values()) {
            String prefix = spec.id + "/";
            if (!rel.startsWith(prefix)) continue;
            String fileRel = rel.substring(prefix.length());
            FileSpec matched = null;
            for (FileSpec f : spec.files) {
                if (f.path.equals(fileRel)) { matched = f; break; }
            }
            if (matched == null || !isInstalled(ctx, spec)) return null;
            File file = new File(modelDir(ctx, spec.id), matched.path);
            if (!file.isFile()) return null;
            try {
                String mime = matched.path.endsWith(".json") ? "application/json"
                        : matched.path.endsWith(".txt") ? "text/plain"
                        : "application/octet-stream";
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", "https://localhost");
                headers.put("Cross-Origin-Resource-Policy", "same-origin");
                headers.put("Cache-Control", "no-store");
                headers.put("Content-Length", String.valueOf(file.length()));
                return new WebResourceResponse(mime, null, 200, "OK", headers, new FileInputStream(file));
            } catch (IOException e) {
                return null;
            }
        }
        return null;
    }

    private static void deleteRecursive(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        file.delete();
    }

    private static String toHex(byte[] digest) {
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    @PluginMethod
    public void listModels(PluginCall call) {
        try {
            assertOrigin();
            JSArray installed = new JSArray();
            JSArray catalog = new JSArray();
            for (ModelSpec spec : CATALOG.values()) {
                boolean ready = isInstalled(getContext(), spec);
                if (ready) installed.put(spec.id);
                JSObject item = new JSObject();
                item.put("id", spec.id);
                item.put("bytes", spec.totalBytes);
                item.put("installed", ready);
                catalog.put(item);
            }
            JSObject out = new JSObject();
            out.put("installed", installed);
            out.put("catalog", catalog);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("No se pudo consultar los modelos locales.", "DV_MODEL_ERROR");
        }
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        try {
            assertOrigin();
            cancelRequested.set(true);
            call.resolve(new JSObject().put("cancelled", true));
        } catch (Exception e) {
            call.reject("No se pudo cancelar la descarga.", "DV_MODEL_ERROR");
        }
    }

    @PluginMethod
    public void deleteModel(PluginCall call) {
        try {
            assertOrigin();
            String id = call.getString("model");
            ModelSpec spec = id != null ? CATALOG.get(id) : null;
            if (spec == null) {
                call.reject("Modelo inválido.", "DV_MODEL_INVALID");
                return;
            }
            if (downloading.get()) {
                call.reject("Esperá a que termine la descarga actual.", "DV_MODEL_BUSY");
                return;
            }
            deleteRecursive(modelDir(getContext(), spec.id));
            call.resolve(new JSObject().put("deleted", true));
        } catch (Exception e) {
            call.reject("No se pudo borrar el modelo.", "DV_MODEL_ERROR");
        }
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        boolean acquired = false;
        try {
            assertOrigin();
            String id = call.getString("model");
            ModelSpec spec = id != null ? CATALOG.get(id) : null;
            if (spec == null) {
                call.reject("Modelo inválido.", "DV_MODEL_INVALID");
                return;
            }
            if (isInstalled(getContext(), spec)) {
                call.resolve(new JSObject().put("installed", true).put("bytes", spec.totalBytes));
                return;
            }
            long avail = new StatFs(getContext().getNoBackupFilesDir().getAbsolutePath()).getAvailableBytes();
            if (avail < spec.totalBytes + MIN_FREE_MARGIN) {
                call.reject("No hay espacio suficiente en el dispositivo para descargar este modelo.", "DV_MODEL_SPACE");
                return;
            }
            if (!downloading.compareAndSet(false, true)) {
                call.reject("Ya hay una descarga de modelo en curso.", "DV_MODEL_BUSY");
                return;
            }
            acquired = true;
            cancelRequested.set(false);
            final Context ctx = getContext().getApplicationContext();
            executor.execute(() -> {
                File dir = modelDir(ctx, spec.id);
                File readyMarker = new File(dir, READY_FILE);
                try {
                    if (readyMarker.exists()) readyMarker.delete();
                    long doneTotal = 0L;
                    long lastEmit = 0L;
                    for (FileSpec f : spec.files) {
                        if (cancelRequested.get()) throw new InterruptedException("cancel");
                        File target = new File(dir, f.path);
                        File parent = target.getParentFile();
                        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                            throw new IOException("mkdir");
                        }
                        if (target.isFile() && target.length() == f.bytes && verifyFileSha(target, f.sha256)) {
                            doneTotal += f.bytes;
                            emitProgress(spec.id, doneTotal, spec.totalBytes);
                            continue;
                        }
                        File tmp = new File(parent, target.getName() + ".tmp");
                        boolean renamed = false;
                        try {
                            String urlStr = "https://huggingface.co/" + spec.id + "/resolve/" + spec.revision + "/" + f.path;
                            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                            conn.setInstanceFollowRedirects(true);
                            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                            conn.setReadTimeout(READ_TIMEOUT_MS);
                            conn.setRequestProperty("User-Agent", "DictaVoz-Android");
                            int code = conn.getResponseCode();
                            if (code < 200 || code >= 300) {
                                conn.disconnect();
                                throw new IOException("HTTP " + code);
                            }
                            MessageDigest md = MessageDigest.getInstance("SHA-256");
                            long fileBytes = 0L;
                            try (InputStream in = new BufferedInputStream(conn.getInputStream(), 65536);
                                 FileOutputStream out = new FileOutputStream(tmp)) {
                                byte[] buf = new byte[65536];
                                int r;
                                while ((r = in.read(buf)) != -1) {
                                    if (cancelRequested.get()) throw new InterruptedException("cancel");
                                    out.write(buf, 0, r);
                                    md.update(buf, 0, r);
                                    fileBytes += r;
                                    if (fileBytes > f.bytes) throw new IOException("size");
                                    long now = System.currentTimeMillis();
                                    if (now - lastEmit >= 250) {
                                        lastEmit = now;
                                        emitProgress(spec.id, doneTotal + fileBytes, spec.totalBytes);
                                    }
                                }
                                out.getFD().sync();
                            } finally {
                                conn.disconnect();
                            }
                            if (fileBytes != f.bytes || !f.sha256.equals(toHex(md.digest()))) {
                                throw new IOException("sha256");
                            }
                            if (target.exists()) target.delete();
                            if (!tmp.renameTo(target)) {
                                throw new IOException("rename");
                            }
                            renamed = true;
                        } finally {
                            if (!renamed && tmp.exists()) tmp.delete();
                        }
                        doneTotal += f.bytes;
                        emitProgress(spec.id, doneTotal, spec.totalBytes);
                    }
                    try (FileOutputStream out = new FileOutputStream(readyMarker)) {
                        out.write((spec.revision + "\n").getBytes("UTF-8"));
                        out.getFD().sync();
                    }
                    call.resolve(new JSObject().put("installed", true).put("bytes", spec.totalBytes));
                } catch (InterruptedException e) {
                    call.reject("Descarga cancelada.", "DV_MODEL_CANCEL");
                } catch (Exception e) {
                    String reason = String.valueOf(e.getMessage());
                    if ("sha256".equals(reason) || "size".equals(reason)) {
                        call.reject("Archivo incompleto o incorrecto. Reintentá la descarga.", "DV_MODEL_VERIFY");
                    } else if ("rename".equals(reason) || "mkdir".equals(reason)
                            || reason.contains("ENOSPC") || reason.contains("EROFS") || reason.contains("EACCES")) {
                        call.reject("No se pudo guardar el archivo. Revisá el espacio libre.", "DV_MODEL_SAVE");
                    } else if (reason.matches("HTTP [0-9]{3}")) {
                        call.reject("El servidor respondió " + reason + ". Reintentá más tarde.", "DV_MODEL_HTTP");
                    } else if (e instanceof java.net.SocketTimeoutException || e instanceof java.net.UnknownHostException
                            || e instanceof java.net.SocketException || e instanceof javax.net.ssl.SSLException) {
                        call.reject("Falló la conexión. Revisá el Wi-Fi y reintentá.", "DV_MODEL_NETWORK");
                    } else {
                        call.reject("No se pudo completar la descarga. Revisá la conexión y el espacio disponible.", "DV_MODEL_ERROR");
                    }
                } finally {
                    downloading.set(false);
                }
            });
            acquired = false;
        } catch (Exception e) {
            if (acquired) downloading.set(false);
            call.reject("No se pudo iniciar la descarga del modelo.", "DV_MODEL_ERROR");
        }
    }

    static File verifiedWeight(Context ctx, String id, String name) throws IOException {
        ModelSpec spec = CATALOG.get(id);
        if (spec != null && isInstalled(ctx, spec)) {
            for (FileSpec f : spec.files) {
                if (f.path.equals("onnx/" + name)) {
                    File weight = new File(modelDir(ctx, id), f.path);
                    if (verifyFileSha(weight, f.sha256)) return weight;
                }
            }
        }
        throw new IOException("Modelo local inválido");
    }

    static boolean verifyFileSha(File file, String expectedSha) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new BufferedInputStream(new FileInputStream(file), 65536)) {
                byte[] buf = new byte[65536];
                int r;
                while ((r = in.read(buf)) != -1) md.update(buf, 0, r);
            }
            return expectedSha.equals(toHex(md.digest()));
        } catch (Exception e) {
            return false;
        }
    }

    private void emitProgress(String modelId, long doneBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("model", modelId);
        data.put("doneBytes", doneBytes);
        data.put("totalBytes", totalBytes);
        int pct = totalBytes > 0 ? (int) Math.min(100, (doneBytes * 100L) / totalBytes) : 0;
        data.put("pct", pct);
        notifyListeners("modelProgress", data);
    }

    @Override
    protected void handleOnDestroy() {
        cancelRequested.set(true);
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
