package ar.dictavoz.app;

import ai.onnxruntime.*;
import java.nio.*;
import java.util.*;

/** Una sola transcripción a la vez. Nunca se copia la caché de atención a Java. */
final class WhisperCpu implements AutoCloseable {
    private final OrtEnvironment env = OrtEnvironment.getEnvironment();
    private final OrtSession encoder;
    private final OrtSession decoder;
    private final int heads;
    private final Map<String, String> past = new HashMap<>();
    private final Set<String> outputs = new LinkedHashSet<>();

    WhisperCpu(String enc, String dec, int heads, int threads) throws OrtException {
        this.heads = heads;
        try (OrtSession.SessionOptions opts = new OrtSession.SessionOptions()) {
            opts.setIntraOpNumThreads(threads);
            opts.setInterOpNumThreads(1);
            opts.addConfigEntry("session.intra_op.allow_spinning", "0");
            opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
            opts.setMemoryPatternOptimization(false);
            opts.setCPUArenaAllocator(false);
            encoder = env.createSession(enc, opts);
            try {
                decoder = env.createSession(dec, opts);
            } catch (OrtException | RuntimeException | Error e) {
                encoder.close();
                throw e;
            }
        }
        try {
            outputs.add("logits");
            for (String input : decoder.getInputNames()) {
                if (!input.startsWith("past_key_values.")) continue;
                String present = input.replace("past_key_values.", "present.");
                past.put(input, present);
                outputs.add(present);
            }
        } catch (RuntimeException | Error e) {
            try { decoder.close(); } catch (Exception ignored) {}
            try { encoder.close(); } catch (Exception ignored) {}
            throw e;
        }
    }

    /** El decodificador repitió tokens sin terminar (audio muy flojo o confuso). No es una falla del motor. */
    static final class LoopException extends IllegalStateException {
        LoopException() { super("Límite de tokens"); }
    }

    private int next(OrtSession.Result result, boolean[] excluded, boolean first) {
        FloatBuffer logits = ((OnnxTensor) result.get("logits").get()).getFloatBuffer();
        int start = logits.limit() - 51865;
        if (start < 0 || logits.limit() % 51865 != 0) throw new IllegalStateException();
        float best = Float.NEGATIVE_INFINITY;
        int token = -1;
        for (int i = 0; i <= 50257; i++) {
            if (excluded[i] || (first && (i == 220 || i == 50257))) continue;
            float score = logits.get(start + i);
            if (score > best) { best = score; token = i; }
        }
        if (token < 0) throw new IllegalStateException();
        return token;
    }

    List<Integer> run(byte[] mel, long[] prefix, boolean[] excluded, OrtSession.RunOptions opts)
            throws OrtException {
        if (prefix.length < 4) throw new IllegalArgumentException();
        // La rama inicial no lee los tensores past. Usar una posición ficticia
        // evita depender de buffers directos de tamaño cero en Android.
        try (OnnxTensor features = OnnxTensor.createTensor(env,
                    ByteBuffer.wrap(mel).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer(), new long[]{1,80,3000});
             OrtSession.Result enc = encoder.run(Collections.singletonMap("input_features", features),
                    Collections.singleton("last_hidden_state"), opts);
             OnnxTensor empty = OnnxTensor.createTensor(env, FloatBuffer.allocate(heads*64), new long[]{1,heads,1,64});
             OnnxTensor no = OnnxTensor.createTensor(env, new boolean[]{false});
             OnnxTensor yes = OnnxTensor.createTensor(env, new boolean[]{true})) {
            OnnxTensor hidden = (OnnxTensor)enc.get("last_hidden_state").get();
            List<Integer> tokens = decode(hidden, empty, no, yes, prefix, excluded, opts);
            // Ante un bucle con el prompt regional, reusar el codificador y
            // reiniciar solo el decodificador con los cuatro tokens de control.
            if (tokens == null && prefix.length > 4) {
                tokens = decode(hidden, empty, no, yes,
                        Arrays.copyOfRange(prefix, prefix.length - 4, prefix.length), excluded, opts);
            }
            if (tokens == null) throw new LoopException();
            return tokens;
        }
    }

    private boolean looping(List<Integer> tokens) {
        int n = tokens.size();
        if (n < 24) return false;
        for (int width = 1; width <= 16 && width * 5 <= n; width++) {
            int j = n - 1;
            while (j >= n - width * 4 && tokens.get(j).equals(tokens.get(j - width))) j--;
            if (j < n - width * 4) return true;
        }
        return false;
    }

    private List<Integer> decode(OnnxTensor hidden, OnnxTensor empty, OnnxTensor no, OnnxTensor yes,
            long[] prefix, boolean[] excluded, OrtSession.RunOptions opts) throws OrtException {
        List<Integer> tokens = new ArrayList<>();
        Map<String, OnnxTensor> in = new HashMap<>();
        in.put("encoder_hidden_states", hidden);
        OrtSession.Result first = null, last = null;
        try {
            long[] ids = prefix;
            while (tokens.size() + prefix.length < 448) {
                in.put("use_cache_branch", first == null ? no : yes);
                for (Map.Entry<String,String> entry : past.entrySet()) {
                    OrtSession.Result owner = entry.getKey().contains(".encoder.") ? first : last;
                    in.put(entry.getKey(), owner == null ? empty :
                            (OnnxTensor)owner.get(entry.getValue()).get());
                }
                try (OnnxTensor input = OnnxTensor.createTensor(env, LongBuffer.wrap(ids), new long[]{1,ids.length})) {
                    in.put("input_ids", input);
                    OrtSession.Result step = decoder.run(in, outputs, opts);
                    if (last != null && last != first) last.close();
                    last = step;
                    if (first == null) first = step;
                }
                int token = next(last, excluded, tokens.isEmpty());
                if (token == 50257) return tokens;
                tokens.add(token);
                if (prefix.length > 4 && looping(tokens)) return null;
                ids = new long[]{token};
            }
            return null;
        } finally {
            if (last != null && last != first) last.close();
            if (first != null) first.close();
        }
    }

    @Override public void close() throws OrtException {
        try { decoder.close(); } finally { encoder.close(); }
    }
}
