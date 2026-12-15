package ar.dictavoz.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Exportación directa de archivos en Android mediante Storage Access Framework
 * (ACTION_CREATE_DOCUMENT). No requiere permisos amplios de almacenamiento,
 * transmite por bloques de hasta 512 KiB para no saturar memoria y confirma
 * los bytes escritos antes de cerrar el archivo. Sin contenido en logs/errores.
 */
@CapacitorPlugin(name = "DictaVozFileExporter")
public final class FileExporter extends Plugin {
    private static final int MAX_CHUNK_BYTES = 512 * 1024;
    private static final int MAX_SESSIONS = 8;
    private static final int MAX_NAME_LEN = 180;
    private static final int MAX_MIME_LEN = 128;
    private static final String TOKEN_FORMAT = "^[a-f0-9-]{36}$";

    private static final class Session {
        final Uri uri;
        final OutputStream out;
        long written;
        Session(Uri uri, OutputStream out) {
            this.uri = uri;
            this.out = out;
        }
    }

    private final Map<String, Session> sessions = new HashMap<>();

    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }

    private static String sanitizeName(String raw) {
        if (raw == null) throw new IllegalArgumentException();
        String name = raw.trim().replace('/', '_').replace('\\', '_');
        if (name.isEmpty() || name.length() > MAX_NAME_LEN || name.equals(".") || name.equals("..") || name.contains("..")) {
            throw new IllegalArgumentException();
        }
        return name;
    }

    private static String sanitizeMime(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "application/octet-stream";
        String mime = raw.trim();
        int semi = mime.indexOf(';');
        if (semi > 0) mime = mime.substring(0, semi).trim();
        if (mime.isEmpty() || mime.length() > MAX_MIME_LEN || !mime.matches("^[a-zA-Z0-9.+_-]+/[a-zA-Z0-9.+_-]+$")) {
            return "application/octet-stream";
        }
        return mime;
    }

    private static String validateToken(String token) {
        if (token == null || !token.matches(TOKEN_FORMAT)) throw new IllegalArgumentException();
        return token;
    }

    private void closeQuietly(Session s, boolean deleteOnAbort) {
        if (s == null) return;
        synchronized (s) {
            try { s.out.close(); } catch (IOException ignored) {}
            if (deleteOnAbort && s.uri != null) {
                try {
                    DocumentsContract.deleteDocument(getContext().getContentResolver(), s.uri);
                } catch (Exception ignored) {
                    // Mejor esfuerzo si el proveedor no admite borrado.
                }
            }
        }
    }

    @PluginMethod
    public void beginSave(PluginCall call) {
        try {
            assertOrigin();
            String name = sanitizeName(call.getString("name"));
            String mime = sanitizeMime(call.getString("mime"));
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mime);
            intent.putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(call, intent, "onCreateDocumentResult");
        } catch (IllegalArgumentException e) {
            call.reject("Nombre o tipo de archivo inválido.", "DV_EXPORT_INVALID");
        } catch (Exception e) {
            call.reject("No se pudo abrir el selector de archivos.", "DV_EXPORT_ERROR");
        }
    }

    @ActivityCallback
    private void onCreateDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            assertOrigin();
            if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
                call.reject("Guardado cancelado.", "DV_EXPORT_CANCEL");
                return;
            }
            Uri uri = result.getData().getData();
            ContentResolver cr = getContext().getContentResolver();
            OutputStream raw = cr.openOutputStream(uri, "wt");
            if (raw == null) {
                call.reject("No se pudo abrir el archivo elegido.", "DV_EXPORT_IO");
                return;
            }
            String token = UUID.randomUUID().toString();
            synchronized (sessions) {
                if (sessions.size() >= MAX_SESSIONS) {
                    try { raw.close(); } catch (IOException ignored) {}
                    call.reject("Demasiadas exportaciones abiertas en simultáneo.", "DV_EXPORT_BUSY");
                    return;
                }
                sessions.put(token, new Session(uri, new BufferedOutputStream(raw, 65536)));
            }
            call.resolve(new JSObject().put("token", token));
        } catch (Exception e) {
            call.reject("No se pudo preparar el archivo elegido.", "DV_EXPORT_IO");
        }
    }

    @PluginMethod
    public void writeChunk(PluginCall call) {
        String token = null;
        byte[] bytes = null;
        try {
            assertOrigin();
            token = validateToken(call.getString("token"));
            String encoded = call.getString("data");
            if (encoded == null || encoded.length() > ((MAX_CHUNK_BYTES + 2) / 3) * 4 + 4) {
                throw new IllegalArgumentException();
            }
            bytes = Base64.decode(encoded, Base64.NO_WRAP);
            if (bytes.length > MAX_CHUNK_BYTES) throw new IllegalArgumentException();
            Session s;
            synchronized (sessions) {
                s = sessions.get(token);
            }
            if (s == null) {
                call.reject("Sesión de guardado inexistente.", "DV_EXPORT_INVALID");
                return;
            }
            int len = bytes.length;
            synchronized (s) {
                s.out.write(bytes);
                s.written += len;
            }
            call.resolve(new JSObject().put("written", len));
        } catch (IllegalArgumentException e) {
            call.reject("Bloque inválido.", "DV_EXPORT_INVALID");
        } catch (Exception e) {
            Session removed;
            synchronized (sessions) {
                removed = token != null ? sessions.remove(token) : null;
            }
            closeQuietly(removed, true);
            call.reject("No se pudo escribir el archivo.", "DV_EXPORT_IO");
        } finally {
            if (bytes != null) Arrays.fill(bytes, (byte) 0);
        }
    }

    @PluginMethod
    public void finishSave(PluginCall call) {
        String token = null;
        Session s = null;
        try {
            assertOrigin();
            token = validateToken(call.getString("token"));
            Long expected = call.getLong("expectedBytes");
            if (expected == null || expected < 0) throw new IllegalArgumentException();
            synchronized (sessions) {
                s = sessions.remove(token);
            }
            if (s == null) {
                call.reject("Sesión de guardado inexistente.", "DV_EXPORT_INVALID");
                return;
            }
            synchronized (s) {
                s.out.flush();
                s.out.close();
                if (s.written != expected) {
                    closeQuietly(s, true);
                    call.reject("El archivo quedó incompleto.", "DV_EXPORT_IO");
                    return;
                }
                call.resolve(new JSObject().put("saved", true).put("bytes", s.written));
            }
        } catch (IllegalArgumentException e) {
            if (s != null) closeQuietly(s, true);
            call.reject("Confirmación inválida.", "DV_EXPORT_INVALID");
        } catch (Exception e) {
            if (s != null) closeQuietly(s, true);
            call.reject("No se pudo confirmar el guardado del archivo.", "DV_EXPORT_IO");
        }
    }

    @PluginMethod
    public void abortSave(PluginCall call) {
        try {
            assertOrigin();
            String token = validateToken(call.getString("token"));
            Session s;
            synchronized (sessions) {
                s = sessions.remove(token);
            }
            closeQuietly(s, true);
            call.resolve(new JSObject().put("aborted", true));
        } catch (Exception e) {
            call.reject("No se pudo cancelar el guardado.", "DV_EXPORT_ERROR");
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (sessions) {
            for (Session s : sessions.values()) {
                closeQuietly(s, true);
            }
            sessions.clear();
        }
        super.handleOnDestroy();
    }
}
