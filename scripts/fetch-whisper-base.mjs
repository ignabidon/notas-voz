// Descarga Whisper Base (revisión fijada en scripts/whisper-base-manifest.json)
// y verifica estrictamente tamaño y SHA-256 de cada archivo antes de aceptarlo.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MANIFEST_PATH = join(ROOT, 'scripts', 'whisper-base-manifest.json');
const CACHE_DIR = resolve(process.env.DICTAVOZ_MODEL_CACHE || join(ROOT, '.cache', 'models'));

function sha256File(filePath) {
  const buf = readFileSync(filePath);
  return { bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex') };
}

export async function fetchWhisperBase(targetRoot = CACHE_DIR) {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const modelDir = join(targetRoot, manifest.model);
  mkdirSync(modelDir, { recursive: true });

  const entries = Object.entries(manifest.files);
  for (const [relPath, expected] of entries) {
    const dest = join(modelDir, ...relPath.split('/'));
    mkdirSync(dirname(dest), { recursive: true });

    if (existsSync(dest)) {
      const cur = sha256File(dest);
      if (cur.bytes === expected.bytes && cur.sha256 === expected.sha256) {
        console.log('OK (caché verificada):', relPath);
        continue;
      }
      console.warn('Hash/tamaño inválido en caché, se vuelve a descargar:', relPath);
      unlinkSync(dest);
    }

    const url = `https://huggingface.co/${manifest.model}/resolve/${manifest.revision}/${relPath}`;
    console.log('Descargando:', relPath, `(${(expected.bytes / (1024 * 1024)).toFixed(2)} MB)...`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${relPath}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const digest = createHash('sha256').update(buf).digest('hex');
    if (buf.length !== expected.bytes || digest !== expected.sha256) {
      throw new Error(
        `Integridad SHA-256 inválida para ${relPath}: esperado ${expected.bytes}B/${expected.sha256}, recibido ${buf.length}B/${digest}`
      );
    }
    const tmp = dest + '.tmp';
    writeFileSync(tmp, buf);
    renameSync(tmp, dest);
    console.log('Verificado SHA-256:', relPath);
  }
  return { manifest, modelDir };
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  fetchWhisperBase().then(
    ({ manifest, modelDir }) => console.log(`Whisper Base listo y verificado (${Object.keys(manifest.files).length} archivos) en ${modelDir}`),
    err => { console.error(err); process.exit(1); }
  );
}
