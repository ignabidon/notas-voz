import com.android.apksig.ApkVerifier;
import java.io.File;
import java.security.MessageDigest;
import java.util.HexFormat;

// Usar el mismo verificador de Android que apksigner, sin depender del formato de su salida.
class VerifyApk {
    public static void main(String[] args) throws Exception {
        var result = new ApkVerifier.Builder(new File(args[0])).build().verify();
        var certs = result.getSignerCertificates();
        if (!result.isVerified() || certs.size() != 1) {
            throw new SecurityException("Firma inválida o múltiple: " + result.getErrors());
        }
        var sha = MessageDigest.getInstance("SHA-256").digest(certs.get(0).getEncoded());
        System.out.println(args[0] + " SHA-256 certificado: " + HexFormat.of().formatHex(sha));
        if (!MessageDigest.isEqual(sha, HexFormat.of().parseHex(args[1]))) {
            throw new SecurityException("Cambió el certificado de firma");
        }
    }
}
