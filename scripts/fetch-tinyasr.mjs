// Descarga el motor «Al toque» (tinyasr de Telegram, GPL-3.0) desde su repositorio, en el commit fijado en
// scripts/tinyasr-manifest.json, y verifica estrictamente tamaño y SHA-256 de cada archivo antes de aceptarlo.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MANIFEST_PATH = join(ROOT, 'scripts', 'tinyasr-manifest.json');
const CACHE_DIR = resolve(process.env.DICTAVOZ_MODEL_CACHE || join(ROOT, '.cache', 'models'));

const check = (buf, exp) => buf.length === exp.bytes && createHash('sha256').update(buf).digest('hex') === exp.sha256;

export async function fetchTinyasr(targetRoot = CACHE_DIR) {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  if (!/^[0-9a-f]{40}$/.test(manifest.commit)) throw new Error('El manifiesto de tinyasr no fija un commit');
  const dir = join(targetRoot, manifest.model);
  mkdirSync(dir, { recursive: true });
  for (const [name, exp] of Object.entries(manifest.files)) {
    const dest = join(dir, name);
    if (existsSync(dest)) {
      if (check(readFileSync(dest), exp)) { console.log('OK (caché verificada):', name); continue; }
      console.warn('Hash/tamaño inválido en caché, se vuelve a descargar:', name);
      unlinkSync(dest);
    }
    const url = `https://raw.githubusercontent.com/${manifest.repo}/${manifest.commit}/${exp.from}`;
    console.log('Descargando:', name, `(${(exp.bytes / 1048576).toFixed(2)} MB)...`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${name}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!check(buf, exp)) throw new Error(`Integridad SHA-256 inválida para ${name}`);
    writeFileSync(dest + '.tmp', buf);
    renameSync(dest + '.tmp', dest);
    console.log('Verificado SHA-256:', name);
  }
  return { manifest, dir };
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  fetchTinyasr().then(
    ({ dir }) => console.log('tinyasr listo y verificado en', dir),
    err => { console.error(err); process.exit(1); }
  );
}
