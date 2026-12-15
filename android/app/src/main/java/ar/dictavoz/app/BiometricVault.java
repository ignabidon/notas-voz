package ar.dictavoz.app;

import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Biometría nativa de DictaVoz (Fase 3A): envuelve y desenvuelve la DEK de la bóveda
 * con una clave AES-256-GCM en Android Keystore protegida por BiometricPrompt (BIOMETRIC_STRONG).
 * La clave del hardware nunca sale del dispositivo y se invalida si se agregan nuevas huellas.
 * Jamás registra claves, contraseñas ni contenido clínico en logs ni mensajes de error.
 */
@CapacitorPlugin(name = "DictaVozBiometric")
public final class BiometricVault extends Plugin {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String ALIAS_PREFIX = "dictavoz.bio.";
    private static final String ALIAS_FORMAT = "^dictavoz\\.bio\\.[a-f0-9]{16,32}$";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int AUTHENTICATORS = BiometricManager.Authenticators.BIOMETRIC_STRONG;
    private static final int DEK_BYTES = 32;
    private static final int IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final int MAX_AAD_BYTES = 256;
    private static final int MAX_CT_BYTES = 128;

    private final AtomicBoolean promptActive = new AtomicBoolean(false);

    private void assertOrigin() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || getBridge().getConfig().isUsingLegacyBridge()
                || !getBridge().getAllowedOriginRules().equals(Collections.singleton("https://localhost"))) {
            throw new SecurityException();
        }
    }

    private static String validateAlias(String alias) {
        if (alias == null || !alias.matches(ALIAS_FORMAT)) {
            throw new IllegalArgumentException();
        }
        return alias;
    }

    private static String newAlias() {
        byte[] rnd = new byte[12];
        new SecureRandom().nextBytes(rnd);
        StringBuilder sb = new StringBuilder(ALIAS_PREFIX);
        for (byte b : rnd) {
            sb.append(String.format("%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static KeyStore openKeyStore() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        return ks;
    }

    private static void deleteAliasQuietly(String alias) {
        if (alias == null || !alias.matches(ALIAS_FORMAT)) return;
        try {
            KeyStore ks = openKeyStore();
            if (ks.containsAlias(alias)) ks.deleteEntry(alias);
        } catch (Exception ignored) {
            // Mejor esfuerzo: no exponer detalles técnicos.
        }
    }

    private static SecretKey generateHardwareKey(String alias) throws Exception {
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(
                alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .setUserAuthenticationRequired(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            spec.setInvalidatedByBiometricEnrollment(true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        } else {
            spec.setUserAuthenticationValidityDurationSeconds(-1);
        }
        kg.init(spec.build());
        return kg.generateKey();
    }

    private static String availabilityReason(int status) {
        switch (status) {
            case BiometricManager.BIOMETRIC_SUCCESS:
                return "ok";
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                return "not_enrolled";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
            case BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED:
                return "no_hardware";
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
            case BiometricManager.BIOMETRIC_STATUS_UNKNOWN:
                return "hw_unavailable";
            case BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED:
                return "security_update";
            default:
                return "unavailable";
        }
    }

    private static String mapAuthErrorCode(int errorCode) {
        switch (errorCode) {
            case BiometricPrompt.ERROR_USER_CANCELED:
            case BiometricPrompt.ERROR_NEGATIVE_BUTTON:
            case BiometricPrompt.ERROR_CANCELED:
                return "DV_BIO_CANCEL";
            case BiometricPrompt.ERROR_LOCKOUT:
            case BiometricPrompt.ERROR_LOCKOUT_PERMANENT:
                return "DV_BIO_LOCKOUT";
            case BiometricPrompt.ERROR_NO_BIOMETRICS:
                return "DV_BIO_NOT_ENROLLED";
            default:
                return "DV_BIO_ERROR";
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        try {
            assertOrigin();
            int status = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
            JSObject res = new JSObject();
            res.put("available", status == BiometricManager.BIOMETRIC_SUCCESS);
            res.put("reason", availabilityReason(status));
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo comprobar la biometría.", "DV_BIO_ERROR");
        }
    }

    @PluginMethod
    public void wrapKey(PluginCall call) {
        byte[] dek = null;
        byte[] aad = null;
        String alias = null;
        boolean acquired = false;
        try {
            assertOrigin();
            int status = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
            if (status != BiometricManager.BIOMETRIC_SUCCESS) {
                String code = status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                        ? "DV_BIO_NOT_ENROLLED" : "DV_BIO_UNAVAILABLE";
                call.reject("Biometría no disponible.", code);
                return;
            }
            String dekB64 = call.getString("dek");
            String aadB64 = call.getString("aad");
            if (dekB64 == null || aadB64 == null || dekB64.length() > 128 || aadB64.length() > 512) {
                call.reject("Parámetros inválidos.", "DV_BIO_INVALID");
                return;
            }
            dek = Base64.decode(dekB64, Base64.NO_WRAP);
            aad = Base64.decode(aadB64, Base64.NO_WRAP);
            if (dek.length != DEK_BYTES || aad.length == 0 || aad.length > MAX_AAD_BYTES) {
                Arrays.fill(dek, (byte) 0);
                call.reject("Parámetros inválidos.", "DV_BIO_INVALID");
                return;
            }
            FragmentActivity activity = getActivity();
            if (activity == null || activity.isFinishing()) {
                Arrays.fill(dek, (byte) 0);
                call.reject("Pantalla no disponible.", "DV_BIO_ERROR");
                return;
            }
            if (!promptActive.compareAndSet(false, true)) {
                Arrays.fill(dek, (byte) 0);
                call.reject("Ya hay una verificación biométrica en curso.", "DV_BIO_BUSY");
                return;
            }
            acquired = true;

            alias = newAlias();
            SecretKey key = generateHardwareKey(alias);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key);

            final byte[] finalDek = dek;
            final byte[] finalAad = aad;
            final String finalAlias = alias;
            dek = null; // la limpieza pasa al callback

            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("Activar huella en DictaVoz")
                    .setSubtitle("Confirmá tu huella para desbloquear tus notas")
                    .setNegativeButtonText("Cancelar")
                    .setAllowedAuthenticators(AUTHENTICATORS)
                    .setConfirmationRequired(false)
                    .build();

            acquired = false; // la liberación pasa al callback de UI
            activity.runOnUiThread(() -> {
                try {
                    BiometricPrompt prompt = new BiometricPrompt(
                            activity,
                            ContextCompat.getMainExecutor(activity),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                    promptActive.set(false);
                                    try {
                                        BiometricPrompt.CryptoObject co = result.getCryptoObject();
                                        Cipher authCipher = co != null ? co.getCipher() : null;
                                        if (authCipher == null) throw new IllegalStateException();
                                        authCipher.updateAAD(finalAad);
                                        byte[] ct = authCipher.doFinal(finalDek);
                                        byte[] iv = authCipher.getIV();
                                        if (iv == null || iv.length != IV_BYTES) throw new IllegalStateException();
                                        JSObject box = new JSObject();
                                        box.put("iv", Base64.encodeToString(iv, Base64.NO_WRAP));
                                        box.put("ct", Base64.encodeToString(ct, Base64.NO_WRAP));
                                        JSObject out = new JSObject();
                                        out.put("alias", finalAlias);
                                        out.put("box", box);
                                        call.resolve(out);
                                    } catch (Exception e) {
                                        deleteAliasQuietly(finalAlias);
                                        call.reject("No se pudo proteger la clave con huella.", "DV_BIO_ERROR");
                                    } finally {
                                        Arrays.fill(finalDek, (byte) 0);
                                    }
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                    promptActive.set(false);
                                    Arrays.fill(finalDek, (byte) 0);
                                    deleteAliasQuietly(finalAlias);
                                    call.reject("Verificación biométrica cancelada o fallida.", mapAuthErrorCode(errorCode));
                                }
                            });
                    prompt.authenticate(promptInfo, new BiometricPrompt.CryptoObject(cipher));
                } catch (Exception e) {
                    promptActive.set(false);
                    Arrays.fill(finalDek, (byte) 0);
                    deleteAliasQuietly(finalAlias);
                    call.reject("No se pudo abrir el aviso de huella.", "DV_BIO_ERROR");
                }
            });
        } catch (Exception e) {
            if (dek != null) Arrays.fill(dek, (byte) 0);
            if (alias != null) deleteAliasQuietly(alias);
            if (acquired) promptActive.set(false);
            call.reject("No se pudo preparar la huella.", "DV_BIO_ERROR");
        }
    }

    @PluginMethod
    public void unwrapKey(PluginCall call) {
        boolean acquired = false;
        try {
            assertOrigin();
            int status = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
            if (status != BiometricManager.BIOMETRIC_SUCCESS) {
                String code = status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                        ? "DV_BIO_NOT_ENROLLED" : "DV_BIO_UNAVAILABLE";
                call.reject("Biometría no disponible.", code);
                return;
            }
            String alias = validateAlias(call.getString("alias"));
            String ivB64 = call.getString("iv");
            String ctB64 = call.getString("ct");
            String aadB64 = call.getString("aad");
            if (ivB64 == null || ctB64 == null || aadB64 == null
                    || ivB64.length() > 64 || ctB64.length() > 256 || aadB64.length() > 512) {
                call.reject("Parámetros inválidos.", "DV_BIO_INVALID");
                return;
            }
            byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);
            byte[] ct = Base64.decode(ctB64, Base64.NO_WRAP);
            byte[] aad = Base64.decode(aadB64, Base64.NO_WRAP);
            if (iv.length != IV_BYTES || ct.length < 16 || ct.length > MAX_CT_BYTES
                    || aad.length == 0 || aad.length > MAX_AAD_BYTES) {
                call.reject("Parámetros inválidos.", "DV_BIO_INVALID");
                return;
            }
            FragmentActivity activity = getActivity();
            if (activity == null || activity.isFinishing()) {
                call.reject("Pantalla no disponible.", "DV_BIO_ERROR");
                return;
            }

            KeyStore ks = openKeyStore();
            if (!ks.containsAlias(alias)) {
                call.reject("La huella ya no es válida en este dispositivo.", "DV_BIO_INVALIDATED");
                return;
            }
            SecretKey key = (SecretKey) ks.getKey(alias, null);
            if (key == null) {
                call.reject("La huella ya no es válida en este dispositivo.", "DV_BIO_INVALIDATED");
                return;
            }
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            try {
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            } catch (KeyPermanentlyInvalidatedException e) {
                deleteAliasQuietly(alias);
                call.reject("Se modificaron las huellas del celular.", "DV_BIO_INVALIDATED");
                return;
            }

            if (!promptActive.compareAndSet(false, true)) {
                call.reject("Ya hay una verificación biométrica en curso.", "DV_BIO_BUSY");
                return;
            }
            acquired = true;

            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("Desbloquear DictaVoz")
                    .setSubtitle("Usá tu huella para abrir tus notas")
                    .setNegativeButtonText("Usar contraseña")
                    .setAllowedAuthenticators(AUTHENTICATORS)
                    .setConfirmationRequired(false)
                    .build();

            acquired = false; // la liberación pasa al callback de UI
            activity.runOnUiThread(() -> {
                try {
                    BiometricPrompt prompt = new BiometricPrompt(
                            activity,
                            ContextCompat.getMainExecutor(activity),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                    promptActive.set(false);
                                    byte[] dek = null;
                                    try {
                                        BiometricPrompt.CryptoObject co = result.getCryptoObject();
                                        Cipher authCipher = co != null ? co.getCipher() : null;
                                        if (authCipher == null) throw new IllegalStateException();
                                        authCipher.updateAAD(aad);
                                        dek = authCipher.doFinal(ct);
                                        if (dek.length != DEK_BYTES) throw new IllegalStateException();
                                        JSObject out = new JSObject();
                                        out.put("dek", Base64.encodeToString(dek, Base64.NO_WRAP));
                                        call.resolve(out);
                                    } catch (Exception e) {
                                        call.reject("No se pudo abrir la clave con huella.", "DV_BIO_ERROR");
                                    } finally {
                                        if (dek != null) Arrays.fill(dek, (byte) 0);
                                    }
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                    promptActive.set(false);
                                    call.reject("Verificación biométrica cancelada o fallida.", mapAuthErrorCode(errorCode));
                                }
                            });
                    prompt.authenticate(promptInfo, new BiometricPrompt.CryptoObject(cipher));
                } catch (Exception e) {
                    promptActive.set(false);
                    call.reject("No se pudo abrir el aviso de huella.", "DV_BIO_ERROR");
                }
            });
        } catch (IllegalArgumentException e) {
            if (acquired) promptActive.set(false);
            call.reject("Parámetros inválidos.", "DV_BIO_INVALID");
        } catch (Exception e) {
            if (acquired) promptActive.set(false);
            call.reject("No se pudo comprobar la huella.", "DV_BIO_ERROR");
        }
    }

    @PluginMethod
    public void deleteKey(PluginCall call) {
        try {
            assertOrigin();
            String alias = validateAlias(call.getString("alias"));
            deleteAliasQuietly(alias);
            call.resolve(new JSObject().put("value", true));
        } catch (IllegalArgumentException e) {
            call.reject("Alias inválido.", "DV_BIO_INVALID");
        } catch (Exception e) {
            call.reject("No se pudo borrar la clave biométrica.", "DV_BIO_ERROR");
        }
    }
}
