/* Android-only. The browser keeps its existing localStorage/IndexedDB backends. */
(() => {
  'use strict';
  const BLOCK = 262144, MARKER = 'android.storage.ready';
  let startupPhase = 'bridge';
  const SOURCE_DB = 'notasvoz-dictanota-audio';
  const KEYS = new Set(['notasvoz.boveda.v1', 'notasvoz.gamma.v1', 'notasvoz.gamma.draft.v1', 'notasvoz.gamma.undo.v1',
    'notasvoz.gamma.people.v1', 'notasvoz.gamma.dict.v1', 'notasvoz.dictanota.v2']);
  const managed = key => KEYS.has(key) || key.startsWith('notasvoz.boveda.v1.r.');
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  const bytes64 = bytes => {
    let text = '';
    for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(text);
  };
  const from64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  function blocks(value) {
    const bytes = enc.encode(value), out = [];
    for (let i = 0; i < bytes.length; i += BLOCK) out.push(bytes64(bytes.subarray(i, i + BLOCK)));
    return out.length ? out : [''];
  }
  async function snapshot(plugin) {
    const {value: keys} = await plugin.keys();
    const records = new Map();
    for (const [key, size] of keys) {
      if ((!managed(key) && key !== MARKER) || !Number.isSafeInteger(size) || size < 0 || size > BLOCK * 256)
        throw new Error('Inventario privado inválido');
      const bytes = new Uint8Array(size);
      for (let i = 0; i < Math.max(1, Math.ceil(size / BLOCK)); i++) {
        const {value} = await plugin.read({key, index: i});
        if (typeof value !== 'string') throw new Error('Registro privado incompleto');
        const block = from64(value);
        if (block.length !== Math.min(BLOCK, size - i * BLOCK)) throw new Error('Tamaño privado incorrecto');
        bytes.set(block, i * BLOCK);
      }
      records.set(key, dec.decode(bytes));
    }
    return records;
  }
  async function write(plugin, changes) {
    if ((await plugin.commit({rows: changes.map(([k, v]) => [k, v === null ? null : blocks(v)])})).value !== true)
      throw new Error('Escritura privada no confirmada');
  }
  function disk(plugin, before, local) {
    const confirmed = new Map(before), pending = new Map(), failed = new Set();
    let queue = Promise.resolve(), onError = () => {};
    confirmed.delete(MARKER);
    function atomic(rows) {
      const changes = rows.map(([k, v]) => [k, v === null ? null : String(v)]);
      if (changes.some(([k]) => !managed(k))) return Promise.reject(new Error('Clave privada inválida'));
      const id = {};
      for (const [k, v] of changes) pending.set(k, {id, v});
      const result = queue.then(async () => {
        await write(plugin, changes);
        for (const [k, v] of changes) {
          if (v === null) confirmed.delete(k);
          else confirmed.set(k, v);
          failed.delete(k);
        }
      }).catch(e => {
        for (const [k] of changes) failed.add(k);
        onError('No se pudo confirmar el guardado local. Revisá el espacio y volvé a intentar.');
        throw e;
      }).finally(() => {
        for (const [k] of changes) if (pending.get(k)?.id === id) pending.delete(k);
      });
      queue = result.catch(() => {});
      return result;
    }
    const localKeys = () => Array.from({length: local.length}, (_, i) => local.key(i)).filter(k => k !== null && !managed(k));
    const allKeys = () => [...localKeys(), ...new Set([...confirmed.keys(), ...pending.keys()])].filter(k => read(k) !== null);
    const read = k => !managed(k) ? local.getItem(k) : pending.has(k) ? pending.get(k).v : confirmed.get(k) ?? null;
    return {
      native: true, atomic, flush: () => queue, saved: k => !failed.has(k) && !pending.has(k),
      onError: fn => { onError = fn; }, getItem: read, key: i => allKeys()[i] ?? null, get length() { return allKeys().length; },
      setItem(k, v) { if (!managed(k)) return local.setItem(k, v); return atomic([[k, v]]); },
      removeItem(k) { if (!managed(k)) return local.removeItem(k); return atomic([[k, null]]); }
    };
  }

  // The existing audio layer controls crypto, verification, ordering and transitions.
  // Translate its small subset of IndexedDB operations into native batches; a batch
  // never publishes a metadata row that points to an unstaged file.
  function audio(plugin) {
    async function load(ref) {
      if (!ref) return undefined;
      const {value} = await plugin.readAudio({file: ref.file});
      const bytes = from64(value);
      if (bytes.length !== ref.size) throw new Error('Fragmento privado incompleto');
      return new Blob([bytes], {type: ref.mime});
    }
    async function tx(stores, mode, fn) {
      const write = mode === 'readwrite', ops = [], staged = [];
      const collect = (store, action, query, value) => {
        const op = {store, action, value};
        if (query && typeof query === 'object' && !Array.isArray(query)) {
          op.lo = query.lower;
          op.hi = query.upper.map(x => Number.isFinite(x) || typeof x === 'string' ? x : null);
        } else if (query !== undefined) op.key = query;
        ops.push(op);
      };
      fn({objectStore(store) {
        if (!stores.includes(store)) throw new Error('Almacén privado incorrecto');
        return {
          put: (v, k) => collect(store, 'put', k, v), get: k => collect(store, 'get', k),
          getAll: q => collect(store, 'getAll', q), getAllKeys: q => collect(store, 'getAllKeys', q),
          count: q => collect(store, 'count', q), delete: q => collect(store, 'delete', q),
          clear: () => collect(store, 'clear')
        };
      }});
      try {
        for (const op of ops) {
          if (op.store !== 'chunks' || op.action !== 'put') continue;
          const blob = op.value;
          if (!(blob instanceof Blob)) throw new Error('Fragmento inválido');
          const {value} = await plugin.stageAudio({encoded: bytes64(new Uint8Array(await blob.arrayBuffer())), mime: blob.type});
          op.value = value; staged.push(value.file);
        }
        const {value} = await plugin.audioBatch({ops, write});
        if (write) return;
        if (ops[0].store === 'chunks') {
          if (ops[0].action === 'get') return load(value);
          if (ops[0].action === 'getAll') {
            const out = [];
            for (const ref of value) out.push(await load(ref));
            return out;
          }
        }
        return value === null ? undefined : value;
      } finally {
        if (staged.length) await plugin.discardAudio({files: staged}).catch(() => {});
      }
    }
    return {privateAudio: true, tx, close() {}};
  }

  function openLegacy(idb) {
    return new Promise((resolve, reject) => {
      const r = idb.open(SOURCE_DB);
      let absent = false;
      r.onupgradeneeded = () => { absent = true; r.transaction.abort(); };
      r.onerror = () => absent ? resolve(null) : reject(new Error('No se pudo leer el audio anterior'));
      r.onsuccess = () => resolve(r.result);
      r.onblocked = () => reject(new Error('El audio anterior está en uso'));
    });
  }
  function legacyGet(db, store, action, arg) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const r = tx.objectStore(store)[action](...(arg === undefined ? [] : [arg]));
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = tx.onerror = () => reject(new Error('No se pudo verificar el audio anterior'));
    });
  }
  function deleteLegacy(idb) {
    return new Promise((resolve, reject) => {
      const r = idb.deleteDatabase(SOURCE_DB);
      r.onsuccess = () => resolve();
      r.onblocked = r.onerror = () => reject(new Error('No se pudo retirar el almacenamiento anterior'));
    });
  }
  async function digest(blob) {
    if (!(blob instanceof Blob)) throw new Error('Falta un fragmento');
    return bytes64(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));
  }
  function canonical(data) {
    if (data === null || typeof data !== 'object') return JSON.stringify(data);
    if (Array.isArray(data)) return '[' + data.map(canonical).join(',') + ']';
    return '{' + Object.keys(data).sort().map(k => JSON.stringify(k) + ':' + canonical(data[k])).join(',') + '}';
  }
  async function copyLegacyAudio(idb, aud, copy) {
    startupPhase = 'audio-legacy-open';
    const db = await openLegacy(idb);
    if (!db) return false;
    const metas = ['meta'], chunks = ['chunks'];
    try {
      const oldMeta = await legacyGet(db, 'meta', 'getAll');
      for (const m of oldMeta) {
        if (!m || typeof m.id !== 'string') throw new Error('Ficha anterior inválida');
        startupPhase = 'audio-meta-copy';
        if (copy) await aud.tx(metas, 'readwrite', t => t.objectStore('meta').put(m));
        startupPhase = 'audio-meta-verify';
        const after = await aud.tx(metas, 'readonly', t => t.objectStore('meta').get(m.id));
        if (canonical(m) !== canonical(after)) throw new Error('Ficha anterior no confirmada');
      }
      const oldKeys = await legacyGet(db, 'chunks', 'getAllKeys');
      for (const key of oldKeys) {
        const blob = await legacyGet(db, 'chunks', 'get', key);
        startupPhase = 'audio-chunk-copy';
        if (copy) await aud.tx(chunks, 'readwrite', t => t.objectStore('chunks').put(blob, key));
        startupPhase = 'audio-chunk-verify';
        const after = await aud.tx(chunks, 'readonly', t => t.objectStore('chunks').get(key));
        if (!after || blob.size !== after.size || blob.type !== after.type || await digest(blob) !== await digest(after))
          throw new Error('Audio anterior no confirmado');
      }
      return true;
    } finally { db.close(); }
  }
  async function prepare(plugin, local, idb) {
    startupPhase = 'records-open';
    let saved = await snapshot(plugin);
    const legacy = Array.from({length: local.length}, (_, i) => local.key(i))
      .filter(k => k && managed(k)).map(k => [k, local.getItem(k)]);
    const aud = audio(plugin);
    const copy = !saved.has(MARKER);
    if (copy && saved.size > 0) throw new Error('Migración privada no verificable');
    // Nothing is removed from the previous APK until all native copies have
    // been reread. On interruption before the marker, retry is idempotent.
    const hadAudio = await copyLegacyAudio(idb, aud, copy);
    startupPhase = 'records-copy';
    if (copy) {
      await write(plugin, [...legacy, [MARKER, '1']]);
      saved = await snapshot(plugin);
      if (saved.get(MARKER) !== '1') throw new Error('Migración privada no confirmada');
    }
    for (const [k, v] of legacy) if (saved.get(k) !== v) throw new Error('Hay dos versiones de los datos');
    startupPhase = 'legacy-cleanup';
    if (hadAudio) await deleteLegacy(idb);
    for (const [k] of legacy) local.removeItem(k);
    return {disk: disk(plugin, saved, local), audio: aud, freeBytes: async () => (await plugin.freeBytes()).value};
  }

  async function start() {
    for (const el of document.querySelectorAll('body > :not(script):not(#androidStoreStartup)')) el.inert = true;
    const cap = window.Capacitor, plugin = cap?.Plugins?.DictaVozPrivateStore;
    if (!cap?.isNativePlatform() || !plugin) throw new Error('No hay almacenamiento privado');
    if (!navigator.locks?.request) throw new Error('No hay candado para el almacenamiento privado');
    const storage = await navigator.locks.request('dictanota-una-pestana', {ifAvailable: true}, lock => {
      if (!lock) throw new Error('El almacenamiento privado está en uso');
      return prepare(plugin, localStorage, indexedDB);
    });
    Object.defineProperty(window, 'dictaVozAndroidStore', {value: storage});
    for (const tag of document.querySelectorAll('script[data-android-src]')) {
      startupPhase = 'module-' + tag.dataset.androidSrc.split('/').at(-1);
      const script = document.createElement('script');
      await new Promise((resolve, reject) => {
        script.src = tag.dataset.androidSrc;
        const error = event => {
          if (event.filename === script.src) {
            event.preventDefault();
            window.removeEventListener('error', error);
            reject(new Error('No inició un módulo local'));
          }
        };
        window.addEventListener('error', error);
        script.onload = () => { window.removeEventListener('error', error); resolve(); };
        script.onerror = () => { window.removeEventListener('error', error); reject(new Error('Falta un módulo local')); };
        tag.after(script);
      });
    }
    const startup = document.getElementById('androidStoreStartup');
    startup.hidden = true;
    // A vault locked by its own UI must remain interactive (#vaultLock.inert = false) while the rest stays inert.
    const lockEl = document.getElementById('vaultLock');
    if (lockEl) lockEl.inert = false;
    if (!lockEl || lockEl.hidden) vaultSetInert(false);
    document.documentElement.dataset.androidStorage = 'ready';
  }
  function fail(error) {
    // Only operation and exception codes, never message payloads, notes or audio.
    document.documentElement.dataset.androidStorage = 'blocked';
    document.documentElement.dataset.androidStoragePhase = startupPhase;
    const code = error?.code || error?.name;
    if (typeof code === 'string' && /^(DV_[A-Za-z0-9_]{1,75}|[A-Za-z]{1,35}Error|UNIMPLEMENTED)$/.test(code))
      document.documentElement.dataset.androidStorageError = code;
    document.getElementById('androidStoreStartup').textContent =
      'No se pudo verificar el almacenamiento privado. No borres los datos ni desinstales DictaVoz. Cerrá la app y volvé a intentar.';
  }
  if (typeof document !== 'undefined') start().catch(fail);
  else globalThis.androidStorageTest = {blocks, snapshot, disk, audio, prepare};
})();
