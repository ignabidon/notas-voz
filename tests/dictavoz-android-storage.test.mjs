// Solo datos inventados. Prueba contrato JS/bridge; el APK real se prueba aparte.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadApp} from './load-app.mjs';

const source = readFileSync(new URL('../js/android-storage.js', import.meta.url), 'utf8');
const A = new Function('return ' + source.slice(source.indexOf('(() => {')).replace('else globalThis.androidStorageTest =', 'else return'),)();
const core = loadApp().html.match(/\/\*VAULT-CORE-START\*\/([\s\S]*?)\/\*VAULT-CORE-END\*\//)[1];
const {createVault, VAULT_HEADER, VAULT_KEYS} = new Function(core + ';return {createVault, VAULT_HEADER, VAULT_KEYS}')();
const NOTE = Object.keys(VAULT_KEYS).at(-1), SAMPLE = 'Persona Inventada Uno X-901';
const local = initial => {
  const m = new Map(initial);
  return {get length(){return m.size;}, key:i=>[...m.keys()][i]??null, getItem:k=>m.get(k)??null,
    setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
};

function fakePlugin() {
  let records = new Map(), error = false, gate;
  return {
    get records(){return records;},
    fail(){error = true;}, delay(p){gate = p;},
    keys: async () => ({value:[...records].map(([k, parts])=>[k, parts.map(atob).join('').length])}),
    read: async ({key,index}) => ({value:records.get(key)?.[index]??null}),
    async commit({rows}) {
      if (gate) await gate;
      const next = new Map(records);
      for (const [k,v] of rows) if (v===null) next.delete(k); else next.set(k,v);
      if (error) {error=false; throw new Error('falla antes de confirmar');}
      records = next;
      return {value:true};
    }
  };
}
test('Android: texto grande en varios bloques y preservado tras reabrir, fuera del localStorage', async () => {
  const data = SAMPLE + ' ñ🧉'.repeat(950000), p = fakePlugin(), l = local();
  const store = A.disk(p, new Map(), l);
  await store.setItem(NOTE, data);
  assert.equal(l.getItem(NOTE), null);
  assert.ok(p.records.get(NOTE).length > 20);
  const reopened = A.disk(p, await A.snapshot(p), l);
  assert.equal(reopened.getItem(NOTE), data);
});
test('Android: una escritura en curso no está confirmada; si falla, se recupera el valor anterior', async () => {
  const p = fakePlugin(), store = A.disk(p, new Map([[NOTE,'antes']]), local());
  let release; p.delay(new Promise(r => { release = r; })); p.fail();
  const run = store.setItem(NOTE, SAMPLE);
  assert.equal(store.saved(NOTE), false);
  release();
  await assert.rejects(run);
  await store.flush();
  assert.equal(store.saved(NOTE), false);
  assert.equal(store.getItem(NOTE), 'antes');
  await store.setItem(NOTE, SAMPLE);
  assert.equal(store.saved(NOTE), true);
});
test('Android: activar la bóveda confirma cabecera y cifrado juntos, sin texto en claro', async () => {
  const p = fakePlugin(), l = local(), store = A.disk(p, new Map(), l);
  const pass = 'contraseña inventada X-901';
  const v = createVault(store);
  await v.store.setItem(NOTE, SAMPLE);
  p.fail();
  await assert.rejects(v.enable(pass));
  assert.equal(v.state, 'off');
  assert.equal(p.records.size, 1);
  assert.equal(store.getItem(VAULT_HEADER), null);
  assert.equal(store.getItem(NOTE), SAMPLE);
  const enabled = await v.enable(pass);
  enabled.dek.fill(0);
  const saved = await A.snapshot(p);
  assert.equal(saved.has(NOTE), false);
  assert.equal(saved.has(VAULT_HEADER), true);
  assert.ok(![...saved.values()].some(x=>x.includes(SAMPLE)));
  const locked = createVault(A.disk(p, saved, l));
  assert.equal(locked.state, 'locked');
  await locked.unlockPassword(pass);
  assert.equal(locked.store.getItem(NOTE), SAMPLE);
});
test('Android: la edición no puede volver a escribir en claro mientras se activa la bóveda', async () => {
  const p = fakePlugin(), store = A.disk(p, new Map(), local()), v = createVault(store);
  await v.store.setItem(NOTE, SAMPLE);
  let release; p.delay(new Promise(r => { release = r; }));
  const converting = v.enable('frase inventada larga');
  assert.equal(v.transitioning, true);
  assert.throws(() => v.store.setItem(NOTE, 'otro dato inventado'), /cambio de protección/);
  release();
  const {dek} = await converting; dek.fill(0);
  assert.equal(v.transitioning, false);
  assert.equal((await A.snapshot(p)).has(NOTE), false);
});
test('Android: fallo al agrupar ficha y fragmento no deja fragmentos publicados', async () => {
  const calls = [], plugin = {
    stageAudio:async ({encoded})=>({value:{file:atob(encoded),size:1,mime:'audio/wav'}}),
    audioBatch:async ({ops})=>{calls.push(ops);throw new Error('no confirmado');},
    discardAudio:async ({files})=>{calls.push(files);}
  };
  const store = A.audio(plugin);
  await assert.rejects(store.tx(['meta','chunks'],'readwrite', t => {
    t.objectStore('meta').put({id:'x-901'});
    t.objectStore('chunks').put(new Blob(['x'],{type:'audio/wav'}), ['x-901',0,0]);
  }));
  assert.equal(calls[0].length,2);
  assert.deepEqual(calls[1],['x']);
});

/* ---- Pruebas de migración prepare() (revisión cruzada Fase 2B) ---- */
function fakeLegacyIdb(initialMeta = [], initialChunks = []) {
  let exists = initialMeta.length > 0 || initialChunks.length > 0, deleted = false;
  const metas = new Map(initialMeta.map(m => [m.id, m]));
  const chunks = new Map(initialChunks.map(([k, v]) => [JSON.stringify(k), {k, v}]));
  const db = {
    close() {},
    transaction(store) {
      const tx = {oncomplete: null, onabort: null, onerror: null};
      const done = value => {
        const req = {result: value};
        queueMicrotask(() => tx.oncomplete && tx.oncomplete());
        return req;
      };
      return {
        objectStore(name) {
          assert.equal(name, store);
          return {
            getAll: () => done(store === 'meta' ? [...metas.values()] : [...chunks.values()].map(x => x.v)),
            getAllKeys: () => done(store === 'chunks' ? [...chunks.values()].map(x => x.k) : [...metas.keys()]),
            get: k => done(store === 'meta' ? metas.get(k) : chunks.get(JSON.stringify(k))?.v)
          };
        },
        set oncomplete(fn) { tx.oncomplete = fn; },
        set onabort(fn) { tx.onabort = fn; },
        set onerror(fn) { tx.onerror = fn; }
      };
    }
  };
  return {
    get deleted() { return deleted; },
    open() {
      const req = {onupgradeneeded: null, onerror: null, onsuccess: null, onblocked: null, result: db};
      queueMicrotask(() => {
        if (!exists) {
          req.transaction = {abort() { queueMicrotask(() => req.onerror && req.onerror()); }};
          req.onupgradeneeded && req.onupgradeneeded();
        } else req.onsuccess && req.onsuccess();
      });
      return req;
    },
    deleteDatabase() {
      const req = {onsuccess: null, onerror: null, onblocked: null};
      queueMicrotask(() => { exists = false; deleted = true; req.onsuccess && req.onsuccess(); });
      return req;
    }
  };
}
function fakeFullPlugin() {
  const base = fakePlugin();
  const meta = new Map(), chunkRef = new Map(), files = new Map();
  let seq = 0;
  return {
    ...base,
    get records() { return base.records; },
    get meta() { return meta; },
    get chunkRef() { return chunkRef; },
    freeBytes: async () => ({value: 100 * 1024 * 1024}),
    stageAudio: async ({encoded, mime}) => {
      const file = '00000000-0000-0000-0000-' + String(++seq).padStart(12, '0');
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      files.set(file, encoded);
      return {value: {file, mime, size: bytes.length}};
    },
    discardAudio: async () => ({value: true}),
    readAudio: async ({file}) => ({value: files.get(file)}),
    audioBatch: async ({ops, write}) => {
      if (write) {
        for (const op of ops) {
          if (op.store === 'meta' && op.action === 'put') meta.set(op.value.id, op.value);
          if (op.store === 'chunks' && op.action === 'put') chunkRef.set(JSON.stringify(op.key), op.value);
        }
        return {value: true};
      }
      const op = ops[0];
      if (op.store === 'meta' && op.action === 'get') return {value: meta.get(op.key) ?? null};
      if (op.store === 'chunks' && op.action === 'get') return {value: chunkRef.get(JSON.stringify(op.key)) ?? null};
      throw new Error('operación no simulada');
    }
  };
}
test('Android prepare(): migra registros y audios verificando SHA-256 antes de retirar el origen', async () => {
  const p = fakeFullPlugin();
  const l = local([[NOTE, SAMPLE], ['notasvoz.gamma.cfg.v1', '{"theme":"dark"}']]);
  const blob = new Blob([new Uint8Array([7, 8, 9, 10])], {type: 'audio/webm'});
  const idb = fakeLegacyIdb([{id: 'a-901', bytes: 4}], [[['a-901', 0, 0], blob]]);
  const ready = await A.prepare(p, l, idb);
  assert.equal(idb.deleted, true);
  assert.equal(l.getItem(NOTE), null, 'el registro migrado se retira de localStorage');
  assert.equal(l.getItem('notasvoz.gamma.cfg.v1'), '{"theme":"dark"}', 'los ajustes siguen en localStorage');
  assert.equal(ready.disk.getItem(NOTE), SAMPLE);
  assert.equal((await ready.audio.tx(['meta'], 'readonly', t => t.objectStore('meta').get('a-901'))).id, 'a-901');
  const got = await ready.audio.tx(['chunks'], 'readonly', t => t.objectStore('chunks').get(['a-901', 0, 0]));
  assert.deepEqual([...new Uint8Array(await got.arrayBuffer())], [7, 8, 9, 10]);
});
test('Android prepare(): si falla antes del marcador, no borra el origen y el reintento es idempotente', async () => {
  const p = fakeFullPlugin();
  const l = local([[NOTE, SAMPLE]]);
  const blob = new Blob([new Uint8Array([1, 2, 3])], {type: 'audio/webm'});
  const idb = fakeLegacyIdb([{id: 'a-902', bytes: 3}], [[['a-902', 0, 0], blob]]);
  p.fail();
  await assert.rejects(A.prepare(p, l, idb));
  assert.equal(idb.deleted, false, 'no borra IndexedDB si falló la confirmación');
  assert.equal(l.getItem(NOTE), SAMPLE, 'no borra localStorage si falló la confirmación');
  const ready = await A.prepare(p, l, idb);
  assert.equal(idb.deleted, true);
  assert.equal(l.getItem(NOTE), null);
  assert.equal(ready.disk.getItem(NOTE), SAMPLE);
});
test('Android prepare(): si se interrumpe tras confirmar el marcador, verifica y completa la limpieza; rechaza datos divergentes', async () => {
  const p = fakeFullPlugin();
  await p.commit({rows: [[NOTE, A.blocks(SAMPLE)], ['android.storage.ready', A.blocks('1')]]});
  const lSame = local([[NOTE, SAMPLE]]);
  const ready = await A.prepare(p, lSame, fakeLegacyIdb());
  assert.equal(lSame.getItem(NOTE), null);
  assert.equal(ready.disk.getItem(NOTE), SAMPLE);
  const lDiff = local([[NOTE, 'otra versión distinta']]);
  await assert.rejects(A.prepare(p, lDiff, fakeLegacyIdb()), /dos versiones/);
  assert.equal(lDiff.getItem(NOTE), 'otra versión distinta', 'no borra el origen ante conflicto');
});
test('e3RequestPersist: define native localmente para no romper la persistencia en web', () => {
  const fn = loadApp().html.match(/async function e3RequestPersist\(\)\{[\s\S]*?\n\}/);
  assert.ok(fn, 'falta e3RequestPersist');
  assert.match(fn[0], /const native = globalThis\.dictaVozAndroidStore;/);
});

/* ---- Pruebas de biometría nativa Android (Fase 3A) ---- */
test('Android biometría: cuarta envoltura android en cabecera, desbloqueo, rechazo de alias inválido y retiro', async () => {
  const p = fakePlugin(), l = local(), store = A.disk(p, new Map(), l);
  const pass = 'frase de prueba inventada 3a';
  const v = createVault(store);
  await v.store.setItem(NOTE, SAMPLE);
  const {dek} = await v.enable(pass);
  const hwKey = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode('dictanota|v1|' + v.header.id + '|clave-android');
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad}, hwKey, dek));
  dek.fill(0);
  const b64 = bytes => Buffer.from(bytes).toString('base64');
  const alias = 'dictavoz.bio.0123456789abcdef01234567';
  await assert.rejects(v.addAndroidBio({alias: '../malo', box: {iv: b64(iv), ct: b64(ct)}}), /inválida/);
  await v.addAndroidBio({alias, box: {iv: b64(iv), ct: b64(ct)}});
  const saved = await A.snapshot(p);
  const reopened = createVault(A.disk(p, saved, l));
  assert.equal(reopened.state, 'locked');
  assert.equal(reopened.header.android.alias, alias);
  await reopened.unlockAndroidBio(async (entry, expectedAad) => {
    assert.equal(entry.alias, alias);
    assert.equal(new TextDecoder().decode(expectedAad), 'dictanota|v1|' + reopened.header.id + '|clave-android');
    const pt = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: Buffer.from(entry.box.iv, 'base64'), additionalData: expectedAad},
      hwKey, Buffer.from(entry.box.ct, 'base64'));
    return new Uint8Array(pt);
  });
  assert.equal(reopened.state, 'open');
  assert.equal(reopened.store.getItem(NOTE), SAMPLE);
  await reopened.removeBio();
  assert.equal(reopened.header.android, null);
  assert.equal(reopened.header.bio, null);
});

test('Android biometría: BiometricVault.java exige Keystore fuerte, invalidación, origen https://localhost y borra DEK de memoria', () => {
  const java = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/BiometricVault.java', import.meta.url), 'utf8');
  assert.match(java, /setUserAuthenticationRequired\(true\)/);
  assert.match(java, /setInvalidatedByBiometricEnrollment\(true\)/);
  assert.match(java, /AUTH_BIOMETRIC_STRONG/);
  assert.match(java, /BIOMETRIC_STRONG/);
  assert.match(java, /https:\/\/localhost/);
  assert.match(java, /Arrays\.fill\(.*\(byte\) 0\)/);
  assert.match(java, /KeyPermanentlyInvalidatedException/);
  const mainAct = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/MainActivity.java', import.meta.url), 'utf8');
  assert.match(mainAct, /registerPlugin\(BiometricVault\.class\)/);
});

/* ---- Pruebas de exportación directa Android (Fase 3B) ---- */
test('Android exportación: saveFileNative transmite en bloques de 512 KiB, confirma tamaño y aborta si falla', async () => {
  const html = loadApp().html;
  const src = html.slice(html.indexOf('async function saveFileNative('), html.indexOf('\nfunction download('));
  const vb64 = bytes => Buffer.from(bytes).toString('base64');
  const saveFileNative = new Function('vb64', src + ';return saveFileNative;')(vb64);

  // Caso 1: archivo de 1,2 MiB (> 2 bloques de 512 KiB)
  const payload = new Uint8Array(1200000);
  for (let i = 0; i < payload.length; i++) payload[i] = i & 255;
  const file = new File([payload], 'DictaVoz-copia-prueba.dictanota', {type: 'application/octet-stream'});
  const chunks = [];
  let aborted = false;
  const okExporter = {
    beginSave: async ({name, mime}) => { assert.equal(name, 'DictaVoz-copia-prueba.dictanota'); assert.equal(mime, 'application/octet-stream'); return {token: 'tok-1'}; },
    writeChunk: async ({token, data}) => { assert.equal(token, 'tok-1'); const b = Buffer.from(data, 'base64'); chunks.push(b); return {written: b.length}; },
    finishSave: async ({token, expectedBytes}) => { assert.equal(token, 'tok-1'); assert.equal(expectedBytes, payload.length); return {saved: true, bytes: expectedBytes}; },
    abortSave: async () => { aborted = true; }
  };
  const res = await saveFileNative(file, okExporter);
  assert.equal(res.saved, true);
  assert.equal(aborted, false);
  assert.equal(chunks.length, 3, '1,2 MiB se divide en 3 bloques de hasta 512 KiB');
  assert.deepEqual(Buffer.concat(chunks), Buffer.from(payload));

  // Caso 2: fallo en el segundo bloque -> abortSave limpia el archivo parcial
  let n = 0;
  const failExporter = {
    beginSave: async () => ({token: 'tok-2'}),
    writeChunk: async () => { if (++n === 2) throw new Error('disco lleno'); return {written: 524288}; },
    finishSave: async () => ({saved: true, bytes: 0}),
    abortSave: async ({token}) => { assert.equal(token, 'tok-2'); aborted = true; }
  };
  await assert.rejects(saveFileNative(file, failExporter), /disco lleno/);
  assert.equal(aborted, true, 'abortSave se llama si falla la escritura a mitad');
});

test('Android exportación: FileExporter.java usa SAF (ACTION_CREATE_DOCUMENT), exige origen local y está registrado', () => {
  const java = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/FileExporter.java', import.meta.url), 'utf8');
  assert.match(java, /ACTION_CREATE_DOCUMENT/);
  assert.match(java, /https:\/\/localhost/);
  assert.match(java, /DocumentsContract\.deleteDocument/);
  assert.match(java, /s\.written != expected/);
  const mainAct = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/MainActivity.java', import.meta.url), 'utf8');
  assert.match(mainAct, /registerPlugin\(FileExporter\.class\)/);
});

/* ---- Pruebas de descarga permanente de modelos Tiny/Small offline (M4) ---- */
test('Android modelos offline: ModelManager.java verifica SHA-256, guarda en noBackupFilesDir y bloquea descargas silenciosas', () => {
  const java = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/ModelManager.java', import.meta.url), 'utf8');
  assert.match(java, /Xenova\/whisper-tiny/);
  assert.match(java, /Xenova\/whisper-small/);
  assert.match(java, /getNoBackupFilesDir\(\)/);
  assert.match(java, /MessageDigest\.getInstance\("SHA-256"\)/);
  assert.match(java, /https:\/\/localhost/);
  assert.match(java, /serveLocalModelFile/);
  const mainAct = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/MainActivity.java', import.meta.url), 'utf8');
  assert.match(mainAct, /registerPlugin\(ModelManager\.class\)/);
  assert.match(mainAct, /ModelManager\.serveLocalModelFile/);
  const html = loadApp().html;
  assert.match(html, /if \(androidModelPlugin\(\) && !bundledModels\.includes\(model\)\)/);
  assert.match(html, /id="androidModelsBox"/);
});

test('Android arranque bloqueado: #vaultLock nunca queda inert al mostrarse', () => {
  const androidJs = readFileSync(new URL('../js/android-storage.js', import.meta.url), 'utf8');
  assert.match(androidJs, /if \(lockEl\) lockEl\.inert = false;/);
  const showLock = loadApp().html.match(/function vaultShowLock\(\)\{[\s\S]*?\n\}/)[0];
  assert.match(showLock, /box\.hidden = false; box\.inert = false; vaultSetInert\(true\);/);
});

test('Android 15 márgenes, multi-hilo COOP/COEP y botón Ver contraseña', () => {
  const mainAct = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/MainActivity.java', import.meta.url), 'utf8');
  assert.match(mainAct, /setOnApplyWindowInsetsListener/);
  assert.match(mainAct, /WindowInsetsCompat\.Type\.systemBars\(\)/);
  assert.match(mainAct, /Cross-Origin-Opener-Policy.*same-origin/);
  assert.match(mainAct, /Cross-Origin-Embedder-Policy.*require-corp/);
  assert.match(mainAct, /Cross-Origin-Resource-Policy.*same-origin/);
  const html = loadApp().html;
  assert.match(html, /function vaultInitPasswordToggles\(\)/);
  assert.match(html, /if \(globalThis\.crossOriginIsolated && cores > 1\)/);
  assert.match(html, /numThreads = Math\.min\(4, cores\)/);
});

test('Small: SHA-256 del archivo quantize_config.json de la revisión publicada', async () => {
  const {readFileSync} = await import('node:fs');
  const src = readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/ModelManager.java', import.meta.url), 'utf8');
  assert.match(src, /2d67713f236afa48a18992566e7647f6ca848e13[\s\S]*?2840L, "8d753d43dd1af715b29f7b471008e5161aca34deaadfa347d109b60a1d474d84"/);
});

test('Android: inferencia nativa sin red, recuperación de la misma parte y modo anterior', async () => {
  const html = loadApp().html;
  const body = html.slice(html.indexOf('function workerBody(){'), html.indexOf('let engine = null'))
    .replace("import(base + 'transformers.min.js')", 'Promise.resolve(libTest)');
  for (const scenario of ['native','prepare','infer','cpu']) {
    const calls = [], responses = [];
    const model = 'Xenova/whisper-small', audio = new Float32Array([0.123]);
    const lib = {
      env: {backends:{onnx:{wasm:{}}}},
      AutoTokenizer:{from_pretrained:async()=>({encode:()=>[7],decode:()=> 'Prueba nativa'})},
      AutoProcessor:{from_pretrained:async()=>async()=>({input_features:{data:new Float32Array(240000)}})},
      AutoConfig:{from_pretrained:async()=>({decoder_start_token_id:50258,suppress_tokens:[1]})},
      pipeline: async (_,id,opts)=>{
        assert.equal(opts.local_files_only,true);
        return async pcm=>{ assert.equal(pcm,audio); return {text:'Prueba anterior'}; };
      }
    };
    const self = {postMessage:m=>{
      if (m.type !== 'native') { responses.push(m); return; }
      calls.push(m.action);
      if (m.action === 'infer') {
        assert.equal(m.args.features.length,1280000);
        assert.deepEqual(m.args.prefix.slice(-4),[50258,50262,50359,50363]);
      }
      queueMicrotask(()=>self.onmessage({data:{type:'nativeReply',ok:scenario!==m.action,
        value:{session:'1',threads:4,tokens:[9]}}}));
    }};
    new Function('self','globalThis','libTest',body+';workerBody();')(self,{navigator:{}},lib);
    await self.onmessage({data:{type:'load',id:1,model,modelsBase:'https://localhost/models/',
      bundledModels:[model],accel:scenario==='cpu'?'cpu':'auto',useNative:true}});
    await self.onmessage({data:{type:'run',id:2,audio}});
    assert.equal(responses.at(-1).text,scenario==='native'?'Prueba nativa':'Prueba anterior');
    assert.equal(lib.env.allowRemoteModels,false);
    assert.deepEqual(calls,({native:['prepare','infer'],infer:['prepare','infer','cancel'],prepare:['prepare'],cpu:[]})[scenario]);
  }
});

test('Android hardening: FLAG_SECURE, borrado de buffers, sincronización y límites de tokens', async () => {
  const {readFileSync} = await import('node:fs');
  const readJava = f => readFileSync(new URL('../android/app/src/main/java/ar/dictavoz/app/' + f, import.meta.url), 'utf8');
  const mainAct = readJava('MainActivity.java');
  const whisper = readJava('NativeWhisper.java');
  const exporter = readJava('FileExporter.java');
  const bio = readJava('BiometricVault.java');
  const models = readJava('ModelManager.java');
  const store = readJava('PrivateStore.java');
  const nav = readJava('Navigation.java');

  assert.match(mainAct, /FLAG_SECURE/, 'MainActivity activa FLAG_SECURE contra capturas y Recientes');
  assert.match(whisper, /Arrays\.fill\(features, \(byte\) 0\)/, 'NativeWhisper limpia features en memoria');
  assert.match(whisper, /Arrays\.fill\(ids, 0L\)/, 'NativeWhisper limpia ids en memoria');
  assert.match(whisper, /if \(tok < 0 \|\| tok >= 51865\) throw new IllegalArgumentException\(\);/, 'NativeWhisper valida rango de suppress');
  assert.match(whisper, /activeSession && !\(e instanceof CancellationException\)/, 'NativeWhisper no destruye sesión nueva ante cancelación tardía');
  assert.match(exporter, /synchronized \(s\)/, 'FileExporter sincroniza operaciones sobre la sesión');
  assert.match(exporter, /Arrays\.fill\(bytes, \(byte\) 0\)/, 'FileExporter limpia cada bloque exportado en memoria');
  assert.match(bio, /if \(acquired\) promptActive\.set\(false\);/, 'BiometricVault solo libera promptActive si lo adquirió');
  assert.match(models, /if \(acquired\) downloading\.set\(false\);/, 'ModelManager solo libera downloading si lo adquirió');
  assert.match(models, /if \(!renamed && tmp\.exists\(\)\) tmp\.delete\(\);/, 'ModelManager limpia .tmp ante cancelación o fallo');
  assert.match(store, /OutOfMemoryError/, 'PrivateStore captura OutOfMemoryError');
  assert.match(store, /protected void handleOnDestroy\(\)/, 'PrivateStore cierra SQLiteOpenHelper en handleOnDestroy');
  assert.match(nav, /act\.isFinishing\(\) \|\| act\.isDestroyed\(\)/, 'Navigation valida estado de Activity');
});
