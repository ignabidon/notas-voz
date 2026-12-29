// Prepara www/ para Capacitor Android copiando exclusivamente los archivos runtime
// de DictaVoz (index.html, css/, js/, vendor/transformers/) y, si se solicita,
// el modelo Whisper Base verificado por SHA-256. Jamás incluye docs/, tests/ ni secretos.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WWW = join(ROOT, 'www');
const CACHE_DIR = resolve(process.env.DICTAVOZ_MODEL_CACHE || join(ROOT, '.cache', 'models'));
const WITH_BASE = process.argv.includes('--with-whisper-base');
const WITH_TINYASR = process.argv.includes('--with-tinyasr');

const ALLOWED_RUNTIME = ['index.html', 'css', 'js', 'vendor'];
const FORBIDDEN_TOP = ['docs', 'tests', 'scripts', 'android', '.git', '.github', 'node_modules', 'README.md', 'CAMBIOS.md', 'AGENTS.md', 'SEGURIDAD.md'];

function verifyAndCopyWhisperBase() {
  const manifestPath = join(ROOT, 'scripts', 'whisper-base-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const srcModelDir = join(CACHE_DIR, manifest.model);
  const dstModelDir = join(WWW, 'models', manifest.model);

  for (const [relPath, expected] of Object.entries(manifest.files)) {
    const src = join(srcModelDir, ...relPath.split('/'));
    if (!existsSync(src)) {
      throw new Error(`Falta archivo de Whisper Base en caché: ${src}. Ejecutá primero node scripts/fetch-whisper-base.mjs`);
    }
    const buf = readFileSync(src);
    const digest = createHash('sha256').update(buf).digest('hex');
    if (buf.length !== expected.bytes || digest !== expected.sha256) {
      throw new Error(`SHA-256 inválido al empaquetar ${relPath}`);
    }
    const dst = join(dstModelDir, ...relPath.split('/'));
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, buf);
  }
  return manifest.model;
}

// Motor «Al toque» (tinyasr, GPL-3.0): se copia a www/models/tinyasr/ solo si cada archivo coincide con el manifiesto.
function verifyAndCopyTinyasr() {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'scripts', 'tinyasr-manifest.json'), 'utf8'));
  const src = join(CACHE_DIR, manifest.model), dst = join(WWW, 'models', 'tinyasr');
  mkdirSync(dst, { recursive: true });
  for (const [name, expected] of Object.entries(manifest.files)) {
    const file = join(src, name);
    if (!existsSync(file)) throw new Error(`Falta ${name} de tinyasr en caché. Ejecutá primero node scripts/fetch-tinyasr.mjs`);
    const buf = readFileSync(file);
    if (buf.length !== expected.bytes || createHash('sha256').update(buf).digest('hex') !== expected.sha256) {
      throw new Error(`SHA-256 inválido al empaquetar ${name}`);
    }
    // Android quita «.gz» de los nombres al empaquetar los activos (y el archivo deja de encontrarse): se guardan como «.gzip.bin».
    writeFileSync(join(dst, name.replace(/\.gz$/, '.gzip.bin')), buf);
  }
  return manifest.model;
}

rmSync(WWW, { recursive: true, force: true });
mkdirSync(WWW, { recursive: true });

for (const item of ALLOWED_RUNTIME) {
  cpSync(join(ROOT, item), join(WWW, item), { recursive: true });
}

// Start the native store before loading any module that reads or writes notes.
const androidIndex = join(WWW, 'index.html');
let entry = readFileSync(androidIndex, 'utf8');
const anchor = '<script src="js/router.js"></script>';
if (!entry.includes(anchor)) throw new Error('No se encontró el inicio de los módulos Android');
entry = entry.replace(/<script src="(js\/(?!theme\.js)[^"]+)"><\/script>/g,
  '<script type="application/json" data-android-src="$1"></script>');
entry = entry.replace('</body>',
  '<p id="androidStoreStartup" role="status">Abriendo el almacenamiento privado…</p>\n<script src="js/android-storage.js"></script>\n</body>');
writeFileSync(androidIndex, entry);

const bundled = [];
if (WITH_BASE) {
  bundled.push(verifyAndCopyWhisperBase());
}
if (WITH_TINYASR) {
  bundled.push(verifyAndCopyTinyasr());
}

writeFileSync(
  join(WWW, 'js', 'bundled-models.js'),
  `/* Generado automáticamente por scripts/prepare-android-web.mjs */\nwindow.DICTAVOZ_BUNDLED_MODELS = ${JSON.stringify(bundled)};\n`,
  'utf8'
);

// Comprobación defensiva: asegurar que no se coló nada prohibido en www/.
const topEntries = readdirSync(WWW);
for (const bad of FORBIDDEN_TOP) {
  if (topEntries.includes(bad)) {
    throw new Error(`Archivo o carpeta prohibida detectada en www/: ${bad}`);
  }
}

console.log(`www/ listo (${topEntries.join(', ')}). Modelos embebidos: ${bundled.length ? bundled.join(', ') : 'ninguno'}.`);
