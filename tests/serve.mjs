// Servidor HTTP estático mínimo para pruebas de navegador (sin dependencias).
// Sirve index.html, css/*.css y js/*.js desde la raíz del repositorio.
import {createServer} from 'node:http';
import {readFileSync, existsSync} from 'node:fs';
import {dirname, extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const DEFAULT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

export function resolveAppAsset(reqUrl, indexPath) {
  const rootDir = indexPath ? dirname(resolve(indexPath)) : DEFAULT_ROOT;
  const rawPath = (String(reqUrl || '/').split('?')[0].split('#')[0]) || '/';
  let rel = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
  if (rel === 'index.html' && indexPath) {
    const abs = resolve(indexPath);
    return {status: 200, contentType: MIME['.html'], body: readFileSync(abs)};
  }
  const abs = resolve(rootDir, rel);
  if (abs !== rootDir && !abs.startsWith(rootDir + sep)) {
    return {status: 403, contentType: 'text/plain; charset=utf-8', body: Buffer.from('Forbidden')};
  }
  if (!existsSync(abs)) {
    return {status: 404, contentType: 'text/plain; charset=utf-8', body: Buffer.from('Not found')};
  }
  const ct = MIME[extname(abs).toLowerCase()] || 'application/octet-stream';
  return {status: 200, contentType: ct, body: readFileSync(abs)};
}

export function createAppServer(indexPath = process.env.INDEX_HTML) {
  return createServer((req, res) => {
    const asset = resolveAppAsset(req.url, indexPath);
    res.statusCode = asset.status;
    res.setHeader('Content-Type', asset.contentType);
    res.end(asset.body);
  });
}
