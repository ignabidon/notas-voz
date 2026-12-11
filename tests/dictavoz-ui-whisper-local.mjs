// Verifica en Chrome real que DictaVoz carga el motor Whisper empaquetado localmente
// (vendor/transformers/) desde un Blob Worker bajo la CSP estricta sin cdn.jsdelivr.net,
// compila el binario ONNX WASM local y bloquea cualquier carga desde jsDelivr.
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-whisper-local-');
const server = createAppServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
]);
let ws;
try {
  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    const timeout = setTimeout(() => reject(Error('Chrome timeout: ' + log)), 20000);
    chrome.on('error', reject);
    chrome.stderr.on('data', d => {
      log += d;
      const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timeout); resolve(m[1]); }
    });
  });
  ws = new WebSocket(endpoint);
  await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let id = 0;
  const pending = new Map();
  const netUrls = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent' && m.params?.request?.url) {
      netUrls.push(m.params.request.url);
    }
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, {resolve, reject});
    ws.send(JSON.stringify({id: n, method, params, ...(sessionId ? {sessionId} : {})}));
  });
  const {targetInfos} = await send('Target.getTargets');
  const {sessionId} = await send('Target.attachToTarget', {
    targetId: targetInfos.find(t => t.type === 'page').targetId,
    flatten: true
  });
  const call = (m, p = {}) => send(m, p, sessionId);
  const run = async expression => {
    const r = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  await call('Page.enable');
  await call('Network.enable');
  const baseUrl = 'http://127.0.0.1:' + server.address().port + '/';
  await call('Page.navigate', {url: baseUrl});
  for (let i = 0; i < 100; i++) {
    if (await run('document.readyState==="complete" && typeof workerBody === "function"')) break;
    await new Promise(r => setTimeout(r, 50));
  }

  // Registrar violaciones de CSP en la página durante la carga local.
  await run('window.__cspViolations = []; document.addEventListener("securitypolicyviolation", e => window.__cspViolations.push({dir: e.effectiveDirective, uri: e.blockedURI})); true');

  const localCheck = await run(`(async () => {
    const vendorBase = new URL('vendor/transformers/', location.href).href;
    const workerSrc = \`self.onmessage = async ({data}) => {
      try {
        const base = data.vendorBase;
        const lib = await import(base + 'transformers.min.js');
        lib.env.allowLocalModels = false;
        lib.env.backends.onnx.wasm.wasmPaths = base;
        const ortMod = await import(base + 'ort-wasm-simd-threaded.jsep.mjs');
        const res = await fetch(base + 'ort-wasm-simd-threaded.jsep.wasm');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const ct = res.headers.get('content-type') || '';
        const wasmMod = await WebAssembly.compileStreaming(res);
        self.postMessage({
          ok: true,
          version: lib.env.version,
          hasPipeline: typeof lib.pipeline === 'function',
          wasmPaths: lib.env.backends.onnx.wasm.wasmPaths,
          hasOrtFactory: typeof ortMod.default === 'function',
          contentType: ct,
          wasmExports: WebAssembly.Module.exports(wasmMod).length
        });
      } catch (err) {
        self.postMessage({ok: false, error: String(err && err.stack || err)});
      }
    };\`;
    const u = URL.createObjectURL(new Blob([workerSrc], {type: 'text/javascript'}));
    const w = new Worker(u, {type: 'module'});
    URL.revokeObjectURL(u);
    try {
      return await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('timeout worker local')), 30000);
        w.onmessage = e => { clearTimeout(t); resolve(e.data); };
        w.onerror = e => { clearTimeout(t); reject(new Error(e.message || 'worker error')); };
        w.postMessage({vendorBase});
      });
    } finally {
      w.terminate();
    }
  })()`);

  assert.equal(localCheck.ok, true, 'falló carga local de Whisper: ' + localCheck.error);
  assert.equal(localCheck.version, '3.8.1');
  assert.equal(localCheck.hasPipeline, true);
  assert.equal(localCheck.hasOrtFactory, true);
  assert.equal(localCheck.wasmPaths, baseUrl + 'vendor/transformers/');
  assert.match(localCheck.contentType, /application\/wasm/);
  assert.ok(localCheck.wasmExports > 0, 'el binario WASM debe exportar símbolos');

  const violationsBefore = await run('window.__cspViolations.slice()');
  assert.deepEqual(violationsBefore, [], 'no debe haber violaciones CSP al cargar Whisper local');
  const externalReqs = netUrls.filter(u => !u.startsWith(baseUrl) && !u.startsWith('blob:') && !u.startsWith('data:'));
  assert.deepEqual(externalReqs, [], 'no debe haber peticiones externas al inicializar Whisper local');

  // Comparar el remuestreo anterior y el actual con ondas sintéticas, sin descargar modelos.
  // Las mediciones son de preparación de PCM en laboratorio, no de inferencia en el Motorola.
  const pcmCheck = await run(`(async () => {
    const oldConvert = async (blocks, rate) => {
      const n = blocks.reduce((s, b) => s + b.length, 0), all = new Float32Array(n);
      let offset = 0; blocks.forEach(b => { all.set(b, offset); offset += b.length; });
      const off = new OfflineAudioContext(1, Math.ceil(n * 16000 / rate), 16000);
      const buf = off.createBuffer(1, n, rate); buf.copyToChannel(all, 0);
      const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
      return new Float32Array((await off.startRendering()).getChannelData(0));
    };
    const result = [];
    for (const rate of [16000, 44100, 48000]) {
      const n = rate * 29, blocks = [];
      for (let offset = 0; offset < n; offset += 4096) {
        const b = new Float32Array(Math.min(4096, n - offset));
        for (let i = 0; i < b.length; i++) b[i] = 0.2 * Math.sin(2 * Math.PI * 440 * (offset + i) / rate);
        blocks.push(b);
      }
      const expected = await oldConvert(blocks, rate), actual = await toMono16k(blocks, rate);
      let maxDiff = 0;
      for (let i = 0; i < actual.length; i++) maxDiff = Math.max(maxDiff, Math.abs(actual[i] - expected[i]));
      const baseline = [], optimized = [];
      for (let k = 0; k < 7; k++) {
        let t = performance.now(); await oldConvert(blocks, rate); baseline.push(performance.now() - t);
        t = performance.now(); await toMono16k(blocks, rate); optimized.push(performance.now() - t);
      }
      const median = a => a.sort((a,b) => a-b)[3];
      result.push({rate, samples: actual.length, expectedSamples: expected.length, maxDiff,
        baselineMs: median(baseline), optimizedMs: median(optimized)});
    }
    return result;
  })()`);
  for (const r of pcmCheck) {
    assert.equal(r.samples, 29 * 16000, 'se conserva la duración a ' + r.rate + ' Hz');
    assert.equal(r.samples, r.expectedSamples);
    assert.equal(r.maxDiff, 0, 'las muestras deben coincidir con el conversor anterior');
  }

  // Cola real de la página con respuestas de Whisper simuladas: texto y diagnóstico al detener.
  const stopCheck = await run(`(async () => {
    const originalEnsure = ensureModel, originalCall = call;
    let finish;
    try {
      ensureModel = () => Promise.resolve();
      call = () => new Promise(resolve => { finish = resolve; });
      resetPipeline(); $('text').value = ''; recording = true; recEng = 'whisper';
      const blocks = Array.from({length: 4}, () => new Float32Array(4096).fill(0.05));
      onSegment(blocks, 16000);
      await chain;
      while (!finish) await new Promise(r => setTimeout(r, 0));
      recording = false; stopWhisper();
      const before = $('diag').textContent;
      finish({text: 'Texto de prueba X-901.', backend: 'CPU'});
      while (busy || outstanding) await new Promise(r => setTimeout(r, 0));
      maybeDone();
      return {before, after: $('diag').textContent, text: $('text').value, pending: outstanding};
    } finally {
      ensureModel = originalEnsure; call = originalCall; clearInterval(timer); timer = null;
    }
  })()`);
  assert.doesNotMatch(stopCheck.before, /Espera desde Detener hasta finalizar/);
  assert.equal((stopCheck.after.match(/Espera desde Detener hasta finalizar/g) || []).length, 1);
  assert.match(stopCheck.after, /Preparación de audio: \d+ ms/);
  assert.match(stopCheck.text, /Texto de prueba X-901/);
  assert.equal(stopCheck.pending, 0);
  console.log('PREPARACIÓN PCM (29 s, medianas de 7):', JSON.stringify(pcmCheck));

  // Confirmar que jsDelivr queda efectivamente bloqueado por la CSP.
  const blocked = await run(`(async () => {
    try {
      await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
      return {blocked: false};
    } catch (e) {
      return {blocked: true, err: String(e && e.message || e)};
    }
  })()`);
  assert.equal(blocked.blocked, true, 'jsDelivr debe quedar bloqueado por la CSP');

  console.log('WHISPER LOCAL OK:', JSON.stringify(localCheck));
} finally {
  ws?.close();
  chrome.kill();
  server.close();
  setTimeout(() => rmSync(profile, {recursive: true, force: true}), 500).unref();
}
