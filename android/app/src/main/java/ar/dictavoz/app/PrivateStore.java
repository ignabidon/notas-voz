package ar.dictavoz.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.os.StatFs;
import android.system.Os;
import android.system.OsConstants;
import android.util.Base64;
import androidx.webkit.WebViewFeature;
import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/** Private storage only. The web app seals protected data before it reaches this bridge. */
@CapacitorPlugin(name = "DictaVozPrivateStore")
public final class PrivateStore extends Plugin {
    private static boolean swept;
    private static final int BLOCK = 262144;
    private static final int MAX_AUDIO_CHUNK = 30 * 1024 * 1024 + 28;
    private static final String BY_CHUNK = "id=? AND part=? AND seq=?";
    private static final String KEY_FORMAT = "[a-zA-Z0-9._-]{1,140}";
    private static final String FILE_FORMAT = "[a-f0-9-]{36}";
    private Db helper;
    private File chunks;
    private final Set<String> staged = new HashSet<>();

    private static final class Db extends SQLiteOpenHelper {
        Db(Context c) { super(c, new File(c.getNoBackupFilesDir(), "dictavoz.sqlite").getAbsolutePath(), null, 1); }
        @Override public void onCreate(SQLiteDatabase db) {
            db.execSQL("CREATE TABLE kv (k TEXT NOT NULL, i INTEGER NOT NULL, v BLOB NOT NULL, PRIMARY KEY(k,i))");
            db.execSQL("CREATE TABLE audio_meta (id TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)");
            db.execSQL("CREATE TABLE audio_chunks (id TEXT NOT NULL, part INTEGER NOT NULL, seq INTEGER NOT NULL,"
                + " file TEXT UNIQUE NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY(id,part,seq))");
        }
        @Override public void onOpen(SQLiteDatabase db) {
            super.onOpen(db);
            if (DatabaseUtils.longForQuery(db, "PRAGMA secure_delete=ON", null) != 1L)
                throw new IllegalStateException("secure delete not available");
            db.execSQL("PRAGMA synchronous=FULL");
        }
        @Override public void onUpgrade(SQLiteDatabase db, int old, int version) {
            throw new IllegalStateException("Unsupported database upgrade");
        }
    }
    private SQLiteDatabase db() throws IOException {
        if (helper == null) {
            helper = new Db(getContext());
            chunks = new File(getContext().getNoBackupFilesDir(), "dictavoz-chunks");
            if (!chunks.isDirectory() && !chunks.mkdirs()) { helper = null; throw new IOException(); }
            try {
                SQLiteDatabase db = helper.getWritableDatabase();
                // A file written before a failed/uncommitted SQLite transaction has no row.
                // Clean it only on cold start, before this process can stage another file.
                synchronized (PrivateStore.class) {
                    if (!swept) {
                        File[] files = chunks.listFiles();
                        if (files == null) throw new IOException();
                        for (File f : files) {
                            String n = f.getName();
                            if (n.matches(FILE_FORMAT + "(?:[.]new|[.]bak)?")) {
                                String token = n.substring(0, 36);
                                try (Cursor c = db.rawQuery("SELECT 1 FROM audio_chunks WHERE file=?", new String[]{token})) {
                                    if (!c.moveToFirst()) new AtomicFile(new File(chunks, token)).delete();
                                }
                            }
                        }
                        swept = true;
                    }
                }
            } catch (RuntimeException | IOException e) {
                helper.close();
                helper = null;
                throw e;
            }
        }
        return helper.getWritableDatabase();
    }
    private static String token(String value, String format) {
        if (value == null || !value.matches(format)) throw new IllegalArgumentException();
        return value;
    }
    private static String key(String value) { return token(value, KEY_FORMAT); }
    private static String kvKey(String value) {
        if (value == null || !(value.startsWith("notasvoz.") || value.equals("android.storage.ready"))) {
            throw new IllegalArgumentException();
        }
        return key(value);
    }
    private static int index(int value) {
        if (value < 0) throw new IllegalArgumentException();
        return value;
    }
    private static JSObject out(Object value) { return new JSObject().put("value", value); }
    private interface Operation { JSObject execute(SQLiteDatabase db) throws Exception; }
    private void execute(PluginCall call, Operation op) {
        // Capacitor dispatches @PluginMethod on its serial worker. No note content in errors/logs.
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
                getBridge().getConfig().isUsingLegacyBridge() ||
                !getBridge().getAllowedOriginRules().equals(java.util.Collections.singleton("https://localhost")))
                throw new SecurityException();
            call.resolve(op.execute(db()));
        }
        catch (Exception | OutOfMemoryError e) { call.reject("No se pudo confirmar el almacenamiento privado.", "DV_" + e.getClass().getSimpleName()); }
    }
    @PluginMethod public void freeBytes(PluginCall call) {
        execute(call, db -> out(new StatFs(getContext().getNoBackupFilesDir().getAbsolutePath()).getAvailableBytes()));
    }
    @PluginMethod public void keys(PluginCall call) {
        execute(call, db -> {
            JSONArray a = new JSONArray();
            try (Cursor c = db.rawQuery("SELECT k,sum(length(v)) FROM kv GROUP BY k ORDER BY k", null)) {
                while (c.moveToNext()) a.put(new JSONArray().put(c.getString(0)).put(c.getLong(1)));
            }
            return out(a);
        });
    }
    @PluginMethod public void read(PluginCall call) {
        execute(call, db -> {
            String k = kvKey(call.getString("key"));
            int i = index(call.getInt("index", -1));
            try (Cursor c = db.rawQuery("SELECT v FROM kv WHERE k=? AND i=?", new String[]{k, "" + i})) {
                return out(c.moveToFirst() ? Base64.encodeToString(c.getBlob(0), Base64.NO_WRAP) : JSONObject.NULL);
            }
        });
    }
    @PluginMethod public void commit(PluginCall call) {
        execute(call, db -> {
            JSONArray rows = call.getArray("rows");
            if (rows == null || rows.length() > 150) throw new IllegalArgumentException();
            db.beginTransaction();
            try {
                for (int j = 0; j < rows.length(); ++j) {
                    JSONArray row = rows.getJSONArray(j);
                    String k = kvKey(row.getString(0));
                    db.delete("kv", "k=?", new String[]{k});
                    if (row.isNull(1)) continue;
                    JSONArray blocks = row.getJSONArray(1);
                    if (blocks.length() < 1 || blocks.length() > 256) throw new IllegalArgumentException();
                    for (int i = 0; i < blocks.length(); ++i) {
                        String raw = blocks.getString(i);
                        if (raw.length() > ((BLOCK + 2) / 3) * 4) throw new IllegalArgumentException();
                        byte[] data = Base64.decode(raw, Base64.NO_WRAP);
                        if (data.length > BLOCK || (i < blocks.length()-1 && data.length != BLOCK))
                            throw new IllegalArgumentException();
                        ContentValues v = new ContentValues();
                        v.put("k", k); v.put("i", i); v.put("v", data);
                        db.insertOrThrow("kv", null, v);
                    }
                }
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
            return out(true);
        });
    }

    @PluginMethod public void stageAudio(PluginCall call) {
        execute(call, db -> {
            String mime = call.getString("mime", "");
            String raw = call.getString("encoded", "");
            if (mime.length() > 256 || raw.length() > ((MAX_AUDIO_CHUNK + 2) / 3) * 4) throw new IllegalArgumentException();
            byte[] data = Base64.decode(raw, Base64.NO_WRAP);
            if (data.length > MAX_AUDIO_CHUNK) throw new IllegalArgumentException();
            String name = UUID.randomUUID().toString();
            AtomicFile f = new AtomicFile(new File(chunks, name));
            FileOutputStream s = f.startWrite();
            try { s.write(data); s.getFD().sync(); }
            catch (Throwable e) { f.failWrite(s); throw e; }
            f.finishWrite(s);
            // The DB never points to a file that has not finished writing.
            if (f.getBaseFile().length() != data.length || !f.getBaseFile().isFile()) throw new IOException();
            try {
                FileDescriptor dir = Os.open(chunks.getAbsolutePath(), OsConstants.O_RDONLY, 0);
                try { Os.fsync(dir); } finally { Os.close(dir); }
            } catch (Exception e) { f.delete(); throw e; }
            staged.add(name);
            return out(new JSObject().put("file", name).put("mime", mime).put("size", data.length));
        });
    }
    @PluginMethod public void discardAudio(PluginCall call) {
        execute(call, db -> {
            JSONArray a = call.getArray("files");
            if (a == null || a.length() > 2048) throw new IllegalArgumentException();
            for (int i = 0; i < a.length(); ++i) {
                String f = token(a.getString(i), FILE_FORMAT);
                if (staged.remove(f)) removeIfUnlinked(db, f);
            }
            return out(true);
        });
    }
    private void rememberFiles(SQLiteDatabase db, ArrayList<String> files, String where, String[] args) {
        try (Cursor c = db.query("audio_chunks", new String[]{"file"}, where, args, null, null, null)) {
            while (c.moveToNext()) files.add(c.getString(0));
        }
    }
    private void removeIfUnlinked(SQLiteDatabase db, String file) {
        try (Cursor c = db.rawQuery("SELECT 1 FROM audio_chunks WHERE file=?", new String[]{file})) {
            if (!c.moveToFirst()) new AtomicFile(new File(chunks, token(file, FILE_FORMAT))).delete();
        }
    }
    private static String[] chunkArgs(JSONArray a) throws Exception {
        return new String[]{key(a.getString(0)), "" + index(a.getInt(1)), "" + index(a.getInt(2))};
    }
    // Endpoints are exact keys or the ranges actually used by DictaVoz (within one audio).
    private static String where(JSONObject op) {
        if (op.has("key")) return "id=? AND part=? AND seq=?";
        if (op.has("lo")) return op.optJSONArray("hi").isNull(1) ? "id=? AND part>=?" : "id=? AND part=?";
        return null;
    }
    private static String[] args(JSONObject op) throws Exception {
        if (op.has("key")) return chunkArgs(op.getJSONArray("key"));
        if (!op.has("lo")) return null;
        JSONArray l = op.getJSONArray("lo"), h = op.getJSONArray("hi");
        if (!key(l.getString(0)).equals(h.getString(0)) || l.getInt(2) != 0 ||
            !h.isNull(2) || (!h.isNull(1) && h.getInt(1) != l.getInt(1))) throw new IllegalArgumentException();
        return new String[]{l.getString(0), "" + index(l.getInt(1))};
    }
    @PluginMethod public void audioBatch(PluginCall call) {
        execute(call, db -> {
            JSONArray ops = call.getArray("ops");
            boolean write = Boolean.TRUE.equals(call.getBoolean("write"));
            if (ops == null || ops.length() == 0 || ops.length() > 2048 || (!write && ops.length() != 1))
                throw new IllegalArgumentException();
            ArrayList<String> used = new ArrayList<>(), obsolete = new ArrayList<>();
            Object result = JSONObject.NULL;
            if (write) db.beginTransaction();
            try {
                for (int i = 0; i < ops.length(); ++i) {
                    JSONObject op = ops.getJSONObject(i);
                    boolean meta = op.getString("store").equals("meta");
                    if (!meta && !op.getString("store").equals("chunks")) throw new IllegalArgumentException();
                    String table = meta ? "audio_meta" : "audio_chunks";
                    String action = op.getString("action");
                    String w = meta ? (op.has("key") ? "id=?" : null) : where(op);
                    String[] a = meta ? (w == null ? null : new String[]{key(op.getString("key"))}) : args(op);
                    if (write && action.equals("put")) {
                        ContentValues row = new ContentValues();
                        if (meta) {
                            JSONObject v = op.getJSONObject("value");
                            row.put("id", key(v.getString("id")));
                            row.put("value", v.toString());
                        } else {
                            if (a == null || !BY_CHUNK.equals(w)) throw new IllegalArgumentException();
                            JSONObject v = op.getJSONObject("value");
                            String f = token(v.getString("file"), FILE_FORMAT);
                            int size = index(v.getInt("size"));
                            if (!staged.contains(f) || used.contains(f) || !new File(chunks, f).isFile() ||
                                new File(chunks, f).length() != size || v.getString("mime").length() > 256) throw new IOException();
                            rememberFiles(db, obsolete, w, a);
                            used.add(f);
                            row.put("id", a[0]); row.put("part", Integer.parseInt(a[1])); row.put("seq", Integer.parseInt(a[2]));
                            row.put("file", f); row.put("size", size); row.put("mime", v.getString("mime"));
                        }
                        if (db.insertWithOnConflict(table, null, row, SQLiteDatabase.CONFLICT_REPLACE) == -1) throw new IOException();
                    } else if (write && (action.equals("clear") || action.equals("delete"))) {
                        if (action.equals("delete") && w == null) throw new IllegalArgumentException();
                        if (!meta) rememberFiles(db, obsolete, w, a);
                        db.delete(table, w, a);
                    } else if (!write && action.equals("count")) {
                        try (Cursor c = db.query(table, new String[]{"count(*)"}, w, a, null, null, null)) {
                            if (!c.moveToFirst()) throw new IOException();
                            result = c.getLong(0);
                        }
                    } else if (!write && (action.equals("get") || action.equals("getAll") || action.equals("getAllKeys"))) {
                        JSONArray list = new JSONArray();
                        try (Cursor c = db.query(table, meta ? new String[]{"value"} : new String[]{"id", "part", "seq", "file", "mime", "size"},
                                w, a, null, null, meta ? "id" : "id,part,seq")) {
                            while (c.moveToNext()) {
                                Object value;
                                if (meta) value = new JSONObject(c.getString(0));
                                else if (action.equals("getAllKeys")) value = new JSONArray().put(c.getString(0)).put(c.getInt(1)).put(c.getInt(2));
                                else value = new JSObject().put("file", c.getString(3)).put("mime", c.getString(4)).put("size", c.getInt(5));
                                if (action.equals("get")) { result = value; break; }
                                list.put(value);
                            }
                        }
                        if (!action.equals("get")) result = list;
                    } else throw new IllegalArgumentException();
                }
                if (write) db.setTransactionSuccessful();
            } finally { if (write) db.endTransaction(); }
            for (String f : used) staged.remove(f);
            for (String f : obsolete) {
                // A cleanup failure cannot turn a committed operation into a reported failure.
                try { removeIfUnlinked(db, f); } catch (RuntimeException ignored) { /* cold start retries */ }
            }
            return out(result);
        });
    }
    @PluginMethod public void readAudio(PluginCall call) {
        execute(call, db -> {
            String f = token(call.getString("file"), FILE_FORMAT);
            try (Cursor c = db.rawQuery("SELECT size FROM audio_chunks WHERE file=?", new String[]{f})) {
                if (!c.moveToFirst()) throw new IOException();
                int size = c.getInt(0);
                if (size < 0 || size > MAX_AUDIO_CHUNK) throw new IOException();
                byte[] bytes = new AtomicFile(new File(chunks, f)).readFully();
                if (bytes.length != size) throw new IOException();
                return out(Base64.encodeToString(bytes, Base64.NO_WRAP));
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (this) {
            if (helper != null) {
                try { helper.close(); } catch (Exception ignored) {}
                helper = null;
            }
        }
        super.handleOnDestroy();
    }
}
