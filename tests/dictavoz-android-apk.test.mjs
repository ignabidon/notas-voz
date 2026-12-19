// Ajustes del APK y de seguridad Android que no deben perderse en un cambio posterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const javaDir = 'android/app/src/main/java/ar/dictavoz/app/';
const java = readdirSync(new URL(javaDir, root)).map(f => read(javaDir + f)).join('\n');
const manifest = read('android/app/src/main/AndroidManifest.xml');
const gradle = read('android/app/build.gradle');

test('APK: el release usa R8, por defecto solo arm64, y conserva reglas para plugins y ONNX', () => {
  assert.match(gradle, /release \{[^}]*minifyEnabled true/s);
  assert.match(gradle, /abiFilters\.addAll\(\(project\.findProperty\('dvAbis'\) \?: 'arm64-v8a'\)/);
  const rules = read('android/app/proguard-rules.pro');
  for (const keep of ['com.getcapacitor.**', 'ar.dictavoz.app.**', 'ai.onnxruntime.**']) assert.ok(rules.includes('-keep class ' + keep), keep);
  assert.doesNotMatch(read('.github/workflows/dictavoz-android-apk.yml').split('Preparar el release (R8)')[0], /-PdvAbis|-PdvTestBuildType/);
});

test('Android: sin FileProvider, con los dos servicios no exportados y su tipo', () => {
  assert.doesNotMatch(manifest, /<provider|FileProvider/);
  assert.equal(existsSync(new URL('android/app/src/main/res/xml/file_paths.xml', root)), false);
  assert.doesNotMatch(read('index.html'), /\scapture(=|\s|>)/, 'un input con capture necesitaría FileProvider');
  for (const [name, type] of [['RecordingService', 'microphone'], ['PlaybackService', 'mediaPlayback']]) {
    assert.match(manifest, new RegExp(`<service[^>]*android:name="\\.${name}"[^>]*android:exported="false"[^>]*foregroundServiceType="${type}"`, 's'));
  }
});

test('Android: CapacitorHttp reemplazado, proxy cerrado y sin pedido propio de AudioFocus', () => {
  assert.match(java, /@CapacitorPlugin\(name = "CapacitorHttp"\)\s+public class DisabledHttp extends Plugin \{\}/);
  assert.match(java, /registerPlugin\(DisabledHttp\.class\)/);
  assert.match(java, /startsWith\(Bridge\.CAPACITOR_HTTP_INTERCEPTOR_START\)/);
  // El foco lo maneja la WebView: un segundo pedido desde la app le quitaría el foco y pausaría el audio.
  assert.doesNotMatch(java, /requestAudioFocus|AudioFocusRequest/);
  assert.match(java, /registerAudioRecordingCallback/);
  assert.match(java, /isClientSilenced\(\)/);
});
