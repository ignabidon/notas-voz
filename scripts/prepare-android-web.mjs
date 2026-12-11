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
