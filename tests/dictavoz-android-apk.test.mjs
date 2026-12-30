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

// Motor «Al toque» (tinyasr de Telegram, GPL-3.0) y corrector rioplatense.
test('Al toque: archivos fijados por commit y SHA-256, descargados y empaquetados solo si coinciden', () => {
  const m = JSON.parse(read('scripts/tinyasr-manifest.json'));
  assert.equal(m.model, 'tinyasr/es');
  assert.match(m.commit, /^[0-9a-f]{40}$/);
  for (const name of ['tinyasr.wasm', 'tinyasr-relaxed.wasm', 'en-es-it-pt.tzf.gz', 'silero_vad.onnx.gz', 'LICENSE.txt']) {
    assert.ok(m.files[name], name);
    assert.match(m.files[name].sha256, /^[0-9a-f]{64}$/, name);
    assert.ok(m.files[name].bytes > 0, name);
  }
  const fetchScript = read('scripts/fetch-tinyasr.mjs');
  assert.match(fetchScript, /raw\.githubusercontent\.com\/\$\{manifest\.repo\}\/\$\{manifest\.commit\}\//);
  assert.match(fetchScript, /Integridad SHA-256 inválida/);
  const prep = read('scripts/prepare-android-web.mjs');
  assert.match(prep, /--with-tinyasr/);
  assert.match(prep, /SHA-256 inválido al empaquetar/);
  // Android quita «.gz» de los activos: los modelos viajan como «.gzip.bin» y la app los pide con ese nombre.
  assert.match(prep, /name\.replace\(\/\\\.gz\$\/, '\.gzip\.bin'\)/);
  const app = read('js/app.js');
  for (const f of ['silero_vad.onnx.gzip.bin', 'en-es-it-pt.tzf.gzip.bin', 'tinyasr-relaxed.wasm', 'tinyasr.wasm']) assert.ok(app.includes("altoqueAsset('" + f + "'"), f);
  const wf = read('.github/workflows/dictavoz-android-apk.yml');
  assert.match(wf, /CON_BASE: 'false'/);
  assert.match(wf, /node scripts\/fetch-tinyasr\.mjs/);
  assert.match(wf, /prepare-android-web\.mjs --with-tinyasr/);
});

test('Al toque: motor local en su propio Worker, sin red y con el mismo contrato que Whisper', () => {
  const app = read('js/app.js'), init = read('js/init.js'), html = read('index.html');
  assert.match(app, /const ALTOQUE = 'tinyasr\/es';/);
  assert.match(app, /const ALTOQUE_DIR = 'models\/tinyasr\/';/, 'los archivos se leen del propio paquete');
  assert.match(app, /if \(!engine\) engine = kind === 'altoque' \? makeAlToqueEngine\(\) : makeEngine\(\);/);
  assert.match(app, /w\.rej\(engineError\('cambio de motor'\)\)/, 'al cambiar de motor no quedan pedidos colgados');
  assert.match(app, /reply\(\{type:'result', id:m\.id, text: altoqueText\(r\.words\), backend:'CPU'\}\)/);
  // La opción solo aparece donde el motor viene incluido (la app Android), y se elige una sola vez de entrada.
  assert.match(init, /if \(isBundledModel\(ALTOQUE\) && !hasOptEarly\(\$\('model'\), ALTOQUE\)\)/);
  assert.match(init, /if \(isBundledModel\(ALTOQUE\) && !c\.altoque\) \{ \$\('model'\)\.value = ALTOQUE;/);
  assert.match(init, /\.\.\.\(isBundledModel\(ALTOQUE\) \? \{voseo:\$\('altoqueVoseo'\)\.checked, altoque: 1\} : \{\}\)/, 'en la web la configuración no suma campos');
  assert.match(init, /altoqueStart = savedConfig !== null;/, 'una instalación vacía sigue vacía al abrir');
  assert.match(html, /<script src="js\/criollo\.js"><\/script>\n<script src="js\/bundled-models\.js"><\/script>/);
  assert.match(html, /id="altoqueVoseo"/);
});

test('Al toque: el corrector pasa a voseo y no toca las oraciones con «tú»', async () => {
  const {createRequire} = await import('node:module');
  const Criollo = createRequire(import.meta.url)('../js/criollo.js');
  const fix = t => Criollo.acriollar(t.split(' ')).map(w => w.t).join(' ');
  assert.equal(fix('Si quieres, mañana lo hablamos. Fíjate que sale el jueves.'), 'Si querés, mañana lo hablamos. Fijate que sale el jueves.');
  assert.equal(fix('¿Tú sabes dónde queda?'), '¿Tú sabes dónde queda?');
  assert.equal(fix('Hola, ¿cómo estás?'), 'Hola, ¿cómo estás?');
  assert.equal(fix('Dime cuándo puedes venir.'), 'Decime cuándo podés venir.');
});
