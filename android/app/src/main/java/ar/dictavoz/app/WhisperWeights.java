package ar.dictavoz.app;

import android.content.Context;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Caché regenerable. No altera los originales ni incorpora audio. */
final class WhisperWeights {
    static final String BASE = "Xenova/whisper-base";
    static final String ENCODER = "encoder_model_quantized.onnx";
    static final String DECODER = "decoder_model_merged_quantized.onnx";
    private final String id;
    private final int attentionStart;
    private final String encoderSha;
    final int heads;

    WhisperWeights(String id) {
        this.id = id;
        // Desplazamientos del primer GraphProto.output de atención en las tres
        // revisiones firmadas por sus hashes. También se valida la copia final.
        switch (id) {
            case BASE:
                heads = 8;
                attentionStart = 23161979;
                encoderSha = "cdfbcf44324ca37dcfa562bf1ed77e905599eced876323371f48a5b558af0df1";
                break;
            case "Xenova/whisper-small":
                heads = 12;
                attentionStart = 92248578;
                encoderSha = "6480677e0776ffc5e5a7b5e822f591dd7461f7fd7d1034da6eb4091c20455731";
                break;
            case "Xenova/whisper-tiny":
                heads = 6;
                attentionStart = 10098413;
                encoderSha = "d0503b1dfac60159e72b6dfee08b6d4fffbf31c95531109e3e215623163a282f";
                break;
            default: throw new IllegalArgumentException();
        }
    }

    private void omitAttentions(File file) throws IOException {
        // GraphProto.output (12) -> value_info (13), ambos ValueInfoProto.
        // Sin esto ORT retiene todas las matrices de 1500 x 1500 de cada capa.
        // No se modifican pesos, operaciones ni last_hidden_state.
        try (RandomAccessFile f = new RandomAccessFile(file, "rw")) {
            f.seek(attentionStart);
            int layers = heads == 8 ? 6 : heads == 6 ? 4 : 12;
            for (int i = 0; i < layers; i++) {
                long start = f.getFilePointer();
                if (f.readUnsignedByte() != 0x62) throw new IOException();
                int size = f.readUnsignedByte();
                byte[] name = ("encoder_attentions." + i).getBytes(StandardCharsets.US_ASCII);
                if (size >= 128 || f.readByte() != 10 || f.readByte() != name.length) throw new IOException();
                for (byte b : name) if (f.readByte() != b) throw new IOException();
                f.seek(start);
                f.writeByte(0x6a);
                f.seek(start + 2 + size);
            }
        }
    }

    File get(Context context, boolean encoder) throws IOException {
        String name = encoder ? ENCODER : DECODER;
        File source = BASE.equals(id) ? null : ModelManager.verifiedWeight(context, id, name);
        if (source != null && !encoder) return source;
        String sha = encoder ? encoderSha : "a6beb6baabb66f00b6a686d828c95ffca6146d51900cbad0266cad38f64cf861";
        File parent = source == null ? context.getCacheDir() : source.getParentFile();
        File target = new File(parent, "native-" + name);
        if (target.isFile() && ModelManager.verifyFileSha(target, sha)) return target;
        File tmp = File.createTempFile("dv-ort", ".tmp", parent);
        try {
            try (InputStream in = source == null
                    ? context.getAssets().open("public/models/" + BASE + "/onnx/" + name)
                    : new FileInputStream(source);
                 FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] block = new byte[65536];
                for (int n; (n = in.read(block)) > 0;) out.write(block, 0, n);
            }
            if (encoder) {
                if (source == null && !ModelManager.verifyFileSha(tmp,
                        "3e345e977b55620a37c0c2b2af0644e019afdfad562dcf71eb929bb7274285f9")) throw new IOException();
                omitAttentions(tmp);
            }
            if (!ModelManager.verifyFileSha(tmp, sha) || !tmp.renameTo(target)) throw new IOException();
            return target;
        } finally { tmp.delete(); }
    }
}
