// Carga index.html y los archivos locales css/ y js/ que referencia (sin bundler).
// Permite que las pruebas estáticas y de seguridad analicen todo el código real servido por la app.
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const DEFAULT_INDEX = fileURLToPath(new URL('../index.html', import.meta.url));

export function loadApp(indexPath = DEFAULT_INDEX) {
  const absIndex = resolve(indexPath);
  const rootDir = dirname(absIndex);
  const rawHtml = readFileSync(absIndex, 'utf8').replace(/\r\n/g, '\n');
  const styles = [];
  const scripts = [];
  const styleFiles = [];
  const scriptFiles = [];

  let html = rawHtml.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/gi, (m, href) => {
    if (/^[a-z]+:/i.test(href) || href.startsWith('//') || href.includes('..')) return m;
    const content = readFileSync(resolve(rootDir, href), 'utf8').replace(/\r\n/g, '\n');
    styles.push(content);
    styleFiles.push({path: href, content});
    return `<style>\n${content}\n</style>`;
  });

  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
    const srcMatch = attrs.match(/\bsrc="([^"]+)"/i);
    if (srcMatch) {
      const src = srcMatch[1];
      if (/^[a-z]+:/i.test(src) || src.startsWith('//') || src.includes('..')) return m;
      const content = readFileSync(resolve(rootDir, src), 'utf8').replace(/\r\n/g, '\n');
      scripts.push(content);
      scriptFiles.push({path: src, content});
      return `<script>\n${content}\n</script>`;
    }
    scripts.push(body);
    return m;
  });

  return {rawHtml, html, styles, scripts, styleFiles, scriptFiles};
}
