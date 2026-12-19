/* ====================================================================
   Protección cifrada (seguridad-02, 16/11/2026; ver SEGURIDAD.md y DISENO-CIFRADO.md)
   Cifra en este navegador las notas, el borrador, la copia para deshacer,
   la tabla de personas y el diccionario. Desde E2, los audios por nota se cifran con
   una clave derivada (ver el bloque AUDIONOTA y docs/DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md, 2.4).
   ==================================================================== */
/*VAULT-CORE-START*/
const VAULT_HEADER = 'notasvoz.boveda.v1';
const VAULT_PBKDF2_IT = 600000;
const VAULT_KEYS = {
  'notasvoz.gamma.v1': 'notas',
  'notasvoz.gamma.draft.v1': 'borrador',
  'notasvoz.gamma.undo.v1': 'deshacer',
  'notasvoz.gamma.people.v1': 'personas',
  'notasvoz.gamma.dict.v1': 'diccionario',
  'notasvoz.dictanota.v2': 'conversaciones' // rediseño conversacional: cuadernos y mensajes de la pantalla Notas
};
/*REGISTROS-CIFRADOS-START*/
/* Capa única de registros cifrados (paso previo a T, 17/11/2026). Es el ÚNICO código que sabe dónde y con qué clave
   se guarda cada registro cifrado (hoy: localStorage, clave VAULT_REC_PREFIX + nombre). La bóveda, la copia cifrada (K1),
   la restauración (K2) y la medición de espacio leen y escriben registros solo con estos métodos (vault.records).
   Una prueba estática falla si otro código arma esa clave. Cuando T mude los registros a IndexedDB, se cambia solo este
   bloque: el almacén de fondo se puede reemplazar con useBackend. Por ahora es sincrónica, igual que localStorage; T la
   volverá asincrónica y habrá que sumar await en sus llamadores (todos están ya dentro de funciones async, salvo k2LocalEmpty). */
const VAULT_REC_PREFIX = 'notasvoz.boveda.v1.r.';
function createRecordStore(backend){
  let store = backend;   // con la forma de Storage: getItem, setItem, removeItem y, si lo tiene, length y key(i)
  const key = name => VAULT_REC_PREFIX + name;
  const names = () => Object.values(VAULT_KEYS);
  // Claves de este almacén que son registros (incluye los apartados por dañados). Sin enumeración, solo los nombres conocidos.
  const keys = () => {
    if (typeof store.length === 'number' && typeof store.key === 'function') {
      const out = [];
      for (let i = 0; i < store.length; i++) { const k = store.key(i); if (typeof k === 'string' && k.startsWith(VAULT_REC_PREFIX)) out.push(k); }
      return out;
    }
    return names().map(key).filter(k => store.getItem(k) !== null);
  };
  return {
    get: name => store.getItem(key(name)),
    set: (name, raw) => store.setItem(key(name), raw),
    remove: name => store.removeItem(key(name)),
    // Todos los registros conocidos tal como están guardados (ya cifrados), en el orden de VAULT_KEYS. Solo lectura (copia K1).
    all: () => names().map(name => [name, store.getItem(key(name))]).filter(x => x[1] !== null),
    // ¿Hay algún registro guardado, aunque sea uno apartado por dañado?
    any: () => keys().length > 0,
    // ¿Esta clave de almacenamiento es de un registro? Para que quien recorre todas las claves no las trate como suyas.
    owns: k => typeof k === 'string' && k.startsWith(VAULT_REC_PREFIX),
    // Cuántos registros quedaron apartados por dañados (los conserva clear). Solo lectura.
    quarantined: () => keys().filter(k => k.includes('.danado.')).length,
    // Tamaño aproximado de todos los registros, con la misma cuenta que el panel de espacio (2 por carácter, clave y valor).
    bytes: () => keys().reduce((t, k) => t + 2 * (k.length + (store.getItem(k) || '').length), 0),
    // Aparta intacto un registro que no se pudo leer (queda como «.danado.<fecha>») y libera su lugar. Si falla, lanza.
    quarantine: (name, raw) => {
      const damaged = key(name) + '.danado.' + Date.now();
      if (store.atomic) return store.atomic([[damaged, raw], [key(name), null]]);
      store.setItem(damaged, raw); store.removeItem(key(name));
    },
    // Borra todos los registros conocidos (al quitar la protección). Los apartados por dañados se conservan.
    clear: () => {
      if (store.atomic) return store.atomic(names().map(n => [key(n), null]));
      for (const name of names()) store.removeItem(key(name));
    },
    // Android: cabecera, ciphertext y variantes en claro se confirman en una transacción.
    transition: (entries, other) => store.atomic([...entries].map(([n, raw]) => [key(n), raw]).concat(other)),
    // Cambia el almacén de fondo y devuelve el anterior. Para pruebas (almacén falso en memoria) y para T.
    useBackend: next => { const previous = store; store = next; return previous; }
  };
}
/*REGISTROS-CIFRADOS-END*/
const VAULT_B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const vaultEnc = new TextEncoder(), vaultDec = new TextDecoder('utf-8', {fatal: true});
function vb64(bytes){
  const b = new Uint8Array(bytes); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
function vunb64(str, max){
  if (typeof str !== 'string' || str.length > (max || 30000000) || !/^[A-Za-z0-9+/]*={0,2}$/.test(str)) throw new Error('formato inválido');
  const s = atob(str), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
const vaultRandom = n => crypto.getRandomValues(new Uint8Array(n));
const vaultAad = (id, kind) => vaultEnc.encode('dictanota|v1|' + id + '|' + kind);
function vaultImportDataKey(raw){ return crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']); }
async function vaultKekFromPassword(password, salt, iterations){
  const base = await crypto.subtle.importKey('raw', vaultEnc.encode(String(password).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
async function vaultKekFromSecret(secret, salt, info){
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt, info: vaultEnc.encode(info)}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
async function vaultSeal(key, plain, aad){
  const iv = vaultRandom(12);
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad, tagLength: 128}, key, plain);
  return {iv: vb64(iv), ct: vb64(ct)};
}
async function vaultOpen(key, box, aad){
  if (!box || typeof box !== 'object') throw new Error('formato inválido');
  const iv = vunb64(box.iv, 32);
  if (iv.length !== 12) throw new Error('formato inválido');
  return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: aad, tagLength: 128}, key, vunb64(box.ct)));
}
function vaultNewRecoveryCode(){
  // 120 bits aleatorios en 24 caracteres sin letras confundibles (I, L, O, U).
  const b = vaultRandom(15); let bits = 0, val = 0, out = '';
  for (const x of b) { val = ((val & 0xff) << 8) | x; bits += 8; while (bits >= 5) { out += VAULT_B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  return out.match(/.{4}/g).join('-');
}
const vaultNormalizeRecovery = s => String(s || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
function vaultParseHeader(text){
  const h = JSON.parse(text);
  const okBox = b => b && typeof b.iv === 'string' && typeof b.ct === 'string' && b.ct.length < 200;
  if (!h || h.v !== 1 || typeof h.id !== 'string' || !/^[A-Za-z0-9+/=]{16,64}$/.test(h.id)) throw new Error('cabecera inválida');
  if (!h.pw || h.pw.kdf !== 'PBKDF2-SHA256' || !Number.isSafeInteger(h.pw.it) || h.pw.it < 100000 || h.pw.it > 5000000 || typeof h.pw.salt !== 'string' || !okBox(h.pw.box)) throw new Error('cabecera inválida');
  if (!h.rec || h.rec.kdf !== 'HKDF-SHA256' || typeof h.rec.salt !== 'string' || !okBox(h.rec.box)) throw new Error('cabecera inválida');
  if (h.bio !== null && (!h.bio || typeof h.bio.cred !== 'string' || h.bio.cred.length > 1400 || typeof h.bio.salt !== 'string' || typeof h.bio.hkdf !== 'string' || !okBox(h.bio.box))) throw new Error('cabecera inválida');
  if (h.android !== undefined && h.android !== null && (!h.android || typeof h.android.alias !== 'string' || !/^dictavoz\.bio\.[a-f0-9]{16,32}$/.test(h.android.alias) || !okBox(h.android.box))) throw new Error('cabecera inválida');
  return h;
}
async function vaultCreate(password){
  const dek = vaultRandom(32), id = vb64(vaultRandom(16)), pwSalt = vaultRandom(16), recSalt = vaultRandom(16), recovery = vaultNewRecoveryCode();
  const pwKek = await vaultKekFromPassword(password, pwSalt, VAULT_PBKDF2_IT);
  const recKek = await vaultKekFromSecret(vaultEnc.encode(vaultNormalizeRecovery(recovery)), recSalt, 'dictanota recuperacion v1');
  const header = {v: 1, id, created: Date.now(),
    pw: {kdf: 'PBKDF2-SHA256', it: VAULT_PBKDF2_IT, salt: vb64(pwSalt), box: await vaultSeal(pwKek, dek, vaultAad(id, 'clave-contrasena'))},
    rec: {kdf: 'HKDF-SHA256', salt: vb64(recSalt), box: await vaultSeal(recKek, dek, vaultAad(id, 'clave-recuperacion'))},
    bio: null};
  return {header, dek, recovery};
}
async function vaultUnwrapPassword(h, password){
  const kek = await vaultKekFromPassword(password, vunb64(h.pw.salt, 64), h.pw.it);
  return vaultOpen(kek, h.pw.box, vaultAad(h.id, 'clave-contrasena'));
}
async function vaultUnwrapRecovery(h, code){
  const kek = await vaultKekFromSecret(vaultEnc.encode(vaultNormalizeRecovery(code)), vunb64(h.rec.salt, 64), 'dictanota recuperacion v1');
  return vaultOpen(kek, h.rec.box, vaultAad(h.id, 'clave-recuperacion'));
}
async function vaultBioKek(h, prfOutput){ return vaultKekFromSecret(new Uint8Array(prfOutput), vunb64(h.bio.hkdf, 64), 'dictanota huella v1'); }
async function vaultUnwrapBio(h, prfOutput){ return vaultOpen(await vaultBioKek(h, prfOutput), h.bio.box, vaultAad(h.id, 'clave-huella')); }
async function vaultWithPassword(h, dek, password){
  const salt = vaultRandom(16), kek = await vaultKekFromPassword(password, salt, VAULT_PBKDF2_IT);
  return {...h, pw: {kdf: 'PBKDF2-SHA256', it: VAULT_PBKDF2_IT, salt: vb64(salt), box: await vaultSeal(kek, dek, vaultAad(h.id, 'clave-contrasena'))}};
}
async function vaultWithBio(h, dek, credId, prfSalt, prfOutput){
  const next = {...h, bio: {cred: vb64(credId), salt: vb64(prfSalt), hkdf: vb64(vaultRandom(16)), box: null}};
  next.bio.box = await vaultSeal(await vaultBioKek(next, prfOutput), dek, vaultAad(h.id, 'clave-huella'));
  return next;
}
/* Clave de audios (E2, diseño 2.4): HKDF-SHA256 sobre la clave de datos, sal = bytes del id de la cabecera.
   No extraíble y nunca guardada: se recalcula en cada desbloqueo. No cambia la cabecera. */
async function vaultDeriveAudioKey(dek, id){
  const base = await crypto.subtle.importKey('raw', dek, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: vunb64(id, 128), info: vaultEnc.encode('dictanota audio v1')},
    base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
async function vaultSealRecord(key, id, name, value){
  return JSON.stringify({v: 1, n: name, box: await vaultSeal(key, vaultEnc.encode(value), vaultAad(id, 'registro|' + name))});
}
async function vaultOpenRecord(key, id, name, raw){
  const r = JSON.parse(raw);
  if (!r || r.v !== 1 || r.n !== name) throw new Error('registro inválido');
  return vaultDec.decode(await vaultOpen(key, r.box, vaultAad(id, 'registro|' + name)));
}
/* Almacén con la misma forma que localStorage. Sin protección pasa directo a localStorage.
   Con protección: lectura y escritura sincrónicas sobre una copia en memoria descifrada,
   y escritura cifrada en segundo plano. Bloqueada, no lee ni escribe nada protegido. */
function createVault(storage, opts){
  const v = {state: 'off', header: null, key: null, audioKey: null, cache: new Map(), pending: new Set(), queue: Promise.resolve(), scheduled: false,
    error: '', leftovers: [], damaged: [], frozen: new Set(), onError: () => {},
    readOnly: false, disableGuard: null, nativeStorage: !!storage.native, transitioning: false,
    // Candado universal (K2, 17/11/2026): true mientras otra pestaña tenga el candado (o no se haya confirmado). Bloquea TODA escritura, con o sin bóveda.
    otherTab: false,
    // Candado de una sola pestaña (segunda revisión de E2): se toma ANTES de cualquier escritura de datos protegidos o de la cabecera.
    // Devuelve true si esta pestaña es la única que escribe. La aplicación lo reemplaza por el candado real (vaultTakeTabLock).
    takeLock: (opts && opts.takeLock) || (async () => true)};
  // Los registros cifrados se leen y escriben solo por esta capa (opts.records permite compartirla o probarla con otro almacén).
  v.records = (opts && opts.records) || createRecordStore(storage);
  try {
    const raw = storage.getItem(VAULT_HEADER);
    if (raw !== null) { v.state = 'locked'; try { v.header = vaultParseHeader(raw); } catch (e) { v.state = 'broken'; } }
  } catch (e) { v.state = 'broken'; }
  const isProtected = k => Object.prototype.hasOwnProperty.call(VAULT_KEYS, k);
  v.setError = msg => { v.error = msg; v.onError(msg); };
  /* Una sola pestaña escribe (diseño 2.5). La otra queda en «solo lectura»: ve los datos pero no guarda nada protegido,
     ni notas, ni borrador, ni personas, ni diccionario, ni la cabecera. Así no pisa lo que guarda la primera. */
  const readOnlyError = () => { const e = new Error('DictaVoz está abierta en otra pestaña: en esta no se guarda nada. Cerrala y recargá esta.'); e.name = 'OtraPestana'; return e; };
  const assertWritable = () => { if (v.readOnly) throw readOnlyError(); };
  // El render puede seguir activo mientras SQLite confirma una transición. Ninguna
  // escritura del editor puede entrar entre la última nota en claro y la cabecera.
  const checkTransition = k => {
    if (v.transitioning && isProtected(k)) throw new Error('Esperá a que termine el cambio de protección.');
  };
  const nativeTransition = fn => async (...args) => {
    if (!v.nativeStorage) return fn(...args);
    if (v.transitioning) throw new Error('Ya hay un cambio de protección en curso.');
    v.transitioning = true;
    try { await storage.flush(); return await fn(...args); }
    finally { v.transitioning = false; }
  };
  // Pide el candado. Si no se consigue (otra pestaña lo tiene, el navegador no lo ofrece o falla), falla cerrada: solo lectura.
  v.acquire = async () => {
    let ok = false;
    try { ok = !!(await v.takeLock()); } catch (e) { ok = false; }
    v.readOnly = !ok;
    return ok;
  };
  const lockDenied = () => { const e = new Error('No se cambió nada: DictaVoz está abierta en otra pestaña, o este navegador no permite comprobarlo. Cerrá las demás pestañas y recargá esta.'); e.name = 'OtraPestana'; return e; };
  // ¿Llegó cifrado al almacenamiento? (no basta con la copia en memoria: diseño 2.1, punto 3)
  v.saved = k => !v.pending.has(k) && !v.frozen.has(k) && (v.state !== 'off' || !storage.saved || storage.saved(k));
  v.flush = () => {
    v.queue = v.queue.then(async () => {
      if (storage.flush) await storage.flush();
      if (v.readOnly || v.state !== 'open' || !v.key || !v.header) return;
      const keys = [...v.pending]; v.pending.clear();
      for (const k of keys) {
        if (v.frozen.has(k)) { v.setError('Hay datos cifrados dañados que no se pueden reemplazar sin espacio libre; los cambios de esa parte no se guardan.'); continue; }
        try {
          if (!v.cache.has(k)) await v.records.remove(VAULT_KEYS[k]);
          else { const value = v.cache.get(k); await v.records.set(VAULT_KEYS[k], await vaultSealRecord(v.key, v.header.id, VAULT_KEYS[k], value)); }
          if (v.error) v.setError('');
        } catch (e) { v.pending.add(k); v.setError('No se pudo guardar cifrado (' + (e && e.name || 'error') + '). Liberá espacio y volvé a intentar.'); }
      }
    });
    return v.queue;
  };
  const schedule = k => { v.pending.add(k); if (!v.scheduled) { v.scheduled = true; setTimeout(() => { v.scheduled = false; v.flush(); }, 0); } };
  v.store = {
    getItem(k){ if (!isProtected(k) || v.state === 'off') return storage.getItem(k); if (v.state !== 'open') return null; return v.cache.has(k) ? v.cache.get(k) : null; },
    setItem(k, value){ checkTransition(k); if (v.otherTab) throw readOnlyError(); if (!isProtected(k) || v.state === 'off') return storage.setItem(k, value); if (v.state !== 'open') return; assertWritable(); v.cache.set(k, String(value)); schedule(k); },
    removeItem(k){ checkTransition(k); if (v.otherTab) throw readOnlyError(); if (!isProtected(k) || v.state === 'off') return storage.removeItem(k); if (v.state !== 'open') return; assertWritable(); v.cache.delete(k); schedule(k); }
  };
  // Recibe la clave de datos en bruto y la pone en cero al terminar, salga bien o mal (diseño 2.4).
  async function openWith(dek){
    try { const ok = await v.acquire(); await openWithRaw(dek, !ok); } finally { dek.fill(0); }
  }
  // soloLectura: sin el candado se lee todo pero no se escribe nada (ni se cifran copias en claro, ni se aparta nada, ni se borra nada).
  async function openWithRaw(dek, soloLectura){
    const key = await vaultImportDataKey(dek);
    const audioKey = await vaultDeriveAudioKey(dek, v.header.id);
    const cache = new Map(); v.damaged = [];
    for (const [k, name] of Object.entries(VAULT_KEYS)) {
      const raw = v.records.get(name);
      if (raw === null) continue;
      try { cache.set(k, await vaultOpenRecord(key, v.header.id, name, raw)); }
      catch (e) {
        // Nunca sobrescribir un registro que no se pudo leer: se aparta intacto y se avisa.
        v.damaged.push(name);
        if (!soloLectura) {
          try { await v.records.quarantine(name, raw); }
          catch (e2) { v.frozen.add(k); }
        }
      }
    }
    v.key = key; v.audioKey = audioKey; v.cache = cache; v.state = 'open';
    // Copias sin cifrar que quedaron (activación interrumpida o una pestaña vieja): se cifran o se señalan.
    v.leftovers = [];
    for (const k of Object.keys(VAULT_KEYS)) {
      const plain = storage.getItem(k);
      if (plain === null) continue;
      if (soloLectura) { if (!cache.has(k)) { cache.set(k, plain); v.leftovers.push(VAULT_KEYS[k]); } else if (cache.get(k) !== plain) v.leftovers.push(VAULT_KEYS[k]); continue; }
      if (!cache.has(k)) { cache.set(k, plain); v.pending.add(k); await v.flush(); if (!v.pending.has(k)) await storage.removeItem(k); }
      else if (cache.get(k) === plain) await storage.removeItem(k);
      else v.leftovers.push(VAULT_KEYS[k]);
    }
  }
  v.unlockPassword = async password => { await openWith(await vaultUnwrapPassword(v.header, password)); };
  v.unlockRecovery = async (code, newPassword) => {
    const dek = await vaultUnwrapRecovery(v.header, code);   // solo lectura: si el código no sirve, no se toma el candado
    try {
      // Cambiar la contraseña reescribe la cabecera: solo la pestaña que tiene el candado puede hacerlo, y se pide ANTES de escribir.
      if (!(await v.acquire())) throw lockDenied();
      const header = await vaultWithPassword(v.header, dek, newPassword);
      await storage.setItem(VAULT_HEADER, JSON.stringify(header)); v.header = header;
      await openWithRaw(dek, false);
    } finally { dek.fill(0); }
  };
  v.unlockBio = async prfOutput => { await openWith(await vaultUnwrapBio(v.header, prfOutput)); };
  // Cuarta envoltura opcional en Android (BiometricPrompt + Keystore). No altera registros ni formato K1/K2.
  v.unlockAndroidBio = async unwrapFn => {
    if (!v.header || !v.header.android) throw new Error('La huella nativa no está configurada.');
    await openWith(await unwrapFn(v.header.android, vaultAad(v.header.id, 'clave-android')));
  };
  v.enable = nativeTransition(async password => {
    if (v.state !== 'off') throw new Error('La protección ya está activada.');
    // El candado se pide ANTES de mirar o escribir nada: dos activaciones simultáneas no pueden reemplazarse la cabecera.
    if (!(await v.acquire())) throw lockDenied();
    // Otra pestaña pudo activarla mientras esta seguía sin protección: nunca reemplazar su cabecera (perdería sus datos y audios).
    if (storage.getItem(VAULT_HEADER) !== null) throw new Error('La protección ya se activó en otra pestaña. Recargá esta página.');
    const {header, dek, recovery} = await vaultCreate(password);
    try {
      const key = await vaultImportDataKey(dek), audioKey = await vaultDeriveAudioKey(dek, header.id);
      const cache = new Map(), records = new Map();
      for (const [k, name] of Object.entries(VAULT_KEYS)) {
        const plain = storage.getItem(k);
        if (plain === null) continue;
        const rec = await vaultSealRecord(key, header.id, name, plain);
        if (await vaultOpenRecord(key, header.id, name, rec) !== plain) throw new Error('La verificación del cifrado falló; no se cambió nada.');
        cache.set(k, plain); records.set(name, rec);
      }
      if (storage.atomic) {
        await v.records.transition(records, [[VAULT_HEADER, JSON.stringify(header)], ...[...cache.keys()].map(k => [k, null])]);
      } else try {
        for (const [name, rec] of records) await v.records.set(name, rec);
        await storage.setItem(VAULT_HEADER, JSON.stringify(header));
        for (const [name, rec] of records) if (v.records.get(name) !== rec) throw new Error('relectura distinta');
      } catch (e) {
        for (const name of records.keys()) try { await v.records.remove(name); } catch (e2) {}
        try { storage.removeItem(VAULT_HEADER); } catch (e2) {}
        throw new Error('No hay espacio para guardar la copia cifrada; no se cambió nada.');
      }
      if (!storage.atomic) for (const k of cache.keys()) storage.removeItem(k);
      v.header = header; v.key = key; v.audioKey = audioKey; v.cache = cache; v.state = 'open'; v.leftovers = []; v.damaged = [];
      return {recovery, dek};
    } catch (e) {
      dek.fill(0);
      throw e;
    }
  });
  v.checkPassword = password => vaultUnwrapPassword(v.header, password);
  // Copia cifrada (K1): los registros cifrados tal como están guardados, sin descifrarlos ni tocarlos, con v.records.all(). Solo lectura.
  v.changePassword = async (current, next) => {
    assertWritable();
    const dek = await vaultUnwrapPassword(v.header, current);
    try {
      const header = await vaultWithPassword(v.header, dek, next);
      await storage.setItem(VAULT_HEADER, JSON.stringify(header)); v.header = header;
    } finally { dek.fill(0); }
  };
  v.addBio = async (dek, credId, prfSalt, prfOutput) => {
    assertWritable();
    const header = await vaultWithBio(v.header, dek, credId, prfSalt, prfOutput);
    const check = await vaultUnwrapBio(header, prfOutput);
    const same = check.length === dek.length && check.every((x, i) => x === dek[i]);
    check.fill(0);
    if (!same) throw new Error('La verificación de la huella falló.');
    await storage.setItem(VAULT_HEADER, JSON.stringify(header)); v.header = header;
  };
  v.addAndroidBio = async entry => {
    assertWritable();
    if (!entry || typeof entry.alias !== 'string' || !/^dictavoz\.bio\.[a-f0-9]{16,32}$/.test(entry.alias) || !entry.box || typeof entry.box.iv !== 'string' || typeof entry.box.ct !== 'string')
      throw new Error('Envoltura biométrica inválida.');
    const header = {...v.header, android: {alias: entry.alias, box: {iv: entry.box.iv, ct: entry.box.ct}}};
    await storage.setItem(VAULT_HEADER, JSON.stringify(header)); v.header = header;
  };
  v.newRecovery = async password => {
    assertWritable();
    const dek = await vaultUnwrapPassword(v.header, password);
    try {
      const recovery = vaultNewRecoveryCode(), salt = vaultRandom(16);
      const kek = await vaultKekFromSecret(vaultEnc.encode(vaultNormalizeRecovery(recovery)), salt, 'dictanota recuperacion v1');
      const header = {...v.header, rec: {kdf: 'HKDF-SHA256', salt: vb64(salt), box: await vaultSeal(kek, dek, vaultAad(v.header.id, 'clave-recuperacion'))}};
      const check = await vaultUnwrapRecovery(header, recovery);
      const same = check.length === dek.length && check.every((x, i) => x === dek[i]);
      check.fill(0);
      if (!same) throw new Error('La verificación del código nuevo falló; se conserva el anterior.');
      await storage.setItem(VAULT_HEADER, JSON.stringify(header)); v.header = header;
      return recovery;
    } finally { dek.fill(0); }
  };
  v.removeBio = () => {
    assertWritable();
    const header = {...v.header, bio: null, android: null}, saved = storage.setItem(VAULT_HEADER, JSON.stringify(header));
    if (storage.native) return saved.then(() => { v.header = header; });
    v.header = header;
  };
  /* Quitar la protección borra la cabecera, y con ella la única forma de abrir los audios cifrados por nota.
     Hasta que exista el recorrido completo (copia + borrar audios, D3/AO), disableGuard lo impide si hay audios. */
  v.disable = nativeTransition(async password => {
    assertWritable();
    const why = v.disableGuard ? await v.disableGuard() : '';
    if (why) throw new Error(why);
    (await vaultUnwrapPassword(v.header, password)).fill(0);
    await v.flush();
    if (v.pending.size) throw new Error('Hay cambios sin guardar; no se quitó la protección.');
    if (v.frozen.size) throw new Error('Hay datos cifrados dañados sin respaldar; no se quitó la protección para no borrarlos.');
    // Si una escritura o la relectura falla (por ejemplo, almacenamiento lleno), se deshace lo ya escrito en claro
    // antes de avisar: la protección sigue activa y no queda texto clínico legible (revisión externa, 17/11).
    if (storage.atomic) {
      // No reemplazar remanentes anteriores en claro que no se pudieron reconciliar al abrir.
      if (v.leftovers.length) throw new Error('Hay copias locales sin reconciliar; no se quitó la protección.');
      await v.records.transition(Object.values(VAULT_KEYS).map(n => [n, null]), [[VAULT_HEADER, null], ...v.cache]);
    } else {
      const previous = new Map();
      try {
        for (const [k, value] of v.cache) { previous.set(k, storage.getItem(k)); storage.setItem(k, value); }
        for (const [k, value] of v.cache) if (storage.getItem(k) !== value) throw new Error('No se pudo escribir la copia sin cifrar; la protección sigue activa.');
      } catch (e) {
        for (const [k, old] of previous) { try { if (old === null) storage.removeItem(k); else storage.setItem(k, old); } catch (e2) {} }
        throw e;
      }
      await v.records.clear();
      storage.removeItem(VAULT_HEADER);
    }
    v.state = 'off'; v.header = null; v.key = null; v.audioKey = null; v.cache = new Map();
    v.frozen = new Set(); v.damaged = []; v.leftovers = []; v.setError('');
  });
  return v;
}
/*VAULT-CORE-END*/

const vaultDisk = globalThis.dictaVozAndroidStore?.disk || localStorage;
const vault = createVault(vaultDisk);
if (vaultDisk.onError) vaultDisk.onError(msg => vault.setError(msg));
vault.takeLock = () => vaultTakeTabLock();   // el candado real (Web Locks); la función se declara más abajo y se usa recién al desbloquear o activar
const vaultStore = vault.store;
// Candado universal: sin bóveda, nada se escribe hasta confirmar que esta es la única pestaña que escribe (se toma al arrancar).
if (vault.state === 'off') vault.otherTab = true;
const VAULT_IDLE_MS = 15 * 60 * 1000;
let vaultReadyFns = [], vaultBusy = () => false, vaultBeforeLock = () => {}, vaultLastActivity = Date.now();
let vaultPrivacyHold = false; // Cobertura visual ante falla del borrador en el autobloqueo: NO equivale a cerrar la bóveda.
function vaultWhenReady(fn){
  if (vault.state === 'open') fn();
  else if (vault.state === 'off') vaultTakeTabLock().then(() => fn());   // candado universal: también sin bóveda, antes de cargar y escribir
  else vaultReadyFns.push(fn);
}
function vaultSetHooks(busy, beforeLock){ vaultBusy = busy; vaultBeforeLock = beforeLock; }
/* Bloqueo al salir de la app (solo en la app Android). «Cubrir» tapa la pantalla y pide contraseña o huella sin cortar lo que
   está en curso; el bloqueo real (se borran las claves de la memoria) se completa cuando ya no queda nada sonando ni trabajando. */
let vaultCovered = false, vaultLocking = false, vaultHiddenAt = 0, vaultHiddenLimit = 0, vaultExternalAt = 0;
const VAULT_EXTERNAL_START_MS = 10000, VAULT_EXTERNAL_MAX_MS = 5 * 60 * 1000;
const vaultIsNative = () => !!globalThis.Capacitor?.isNativePlatform?.();
/* La app misma está por abrir otra pantalla (elegir o guardar un archivo, compartir, huella): eso no es «salir». */
function vaultExternal(){ vaultExternalAt = Date.now(); }
function vaultExternalDone(){ vaultExternalAt = 0; }
function vaultLockDelay(){
  const v = vaultEl('lockAfter')?.value || 'exit';
  return v === 'exit' ? 0 : Number(v) * 60000;
}
function vaultMustWait(){
  return vaultBusy() || (typeof e3Active === 'function' && e3Active()) || !vaultEl('vaultRecoveryBox').hidden;
}
function vaultTryLock(){
  if (!vaultCovered || vaultLocking || vault.state !== 'open' || vaultPrivacyHold || vaultMustWait()) return;
  vaultLocking = true;   // el guardado puede tardar: no empezar un segundo bloqueo encima
  void vaultLockNow(true).finally(() => { vaultLocking = false; });
}
function vaultRequireLock(){
  if (vault.state !== 'open' || vaultPrivacyHold) return;
  if (!vaultCovered) { vaultCovered = true; vaultShowLock(); }
  // Después: al salir, otros manejadores también guardan el borrador y dejarían «superado» el guardado del bloqueo.
  setTimeout(vaultTryLock, 0);
}
function vaultUncover(){
  vaultCovered = false; vaultEl('vaultLock').hidden = true; vaultSetInert(false);
  vaultEl('vaultLockPass').value = ''; vaultEl('vaultLockMsg').textContent = ''; vaultLastActivity = Date.now();
}
function vaultOnVisibility(){
  if (!vaultIsNative()) return;
  if (document.visibilityState === 'hidden') {
    vaultHiddenAt = Date.now();
    const external = Date.now() - vaultExternalAt < VAULT_EXTERNAL_START_MS;
    vaultHiddenLimit = external ? VAULT_EXTERNAL_MAX_MS : vaultLockDelay();
    if (vaultHiddenLimit === 0) vaultRequireLock();
  } else {
    vaultExternalAt = 0;
    if (vaultHiddenAt && Date.now() - vaultHiddenAt >= vaultHiddenLimit) vaultRequireLock();
    vaultHiddenAt = 0;
  }
}
/* Borra la caché de recursos de la WebView antes de recargar. Si tarda o falla, el bloqueo sigue igual. */
async function vaultClearWebCache(){
  const nav = vaultIsNative() && globalThis.Capacitor.Plugins?.DictaVozNavigation;
  if (!nav?.clearCache) return;
  // Ya no hay claves: mientras se limpia, no dejar usar ni «destapar» la pantalla que está por recargarse.
  vaultShowLock(); vaultEl('vaultLock').inert = true;
  try { await Promise.race([nav.clearCache(), new Promise(res => setTimeout(res, 1500))]); } catch (e) {}
}
const vaultEl = id => document.getElementById(id);
function vaultAndroidBioPlugin(){
  const cap = globalThis.Capacitor;
  return cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.DictaVozBiometric || null;
}
function vaultFriendly(e){
  const n = e && e.name, c = e && e.code;
  if (c === 'DV_BIO_CANCEL') return 'Se canceló la verificación de la huella.';
  if (c === 'DV_BIO_LOCKOUT') return 'Demasiados intentos con huella. Usá tu contraseña.';
  if (c === 'DV_BIO_NOT_ENROLLED') return 'No hay ninguna huella configurada en el celular. Agregala en Ajustes de Android.';
  if (c === 'DV_BIO_UNAVAILABLE') return 'Este celular no tiene lector biométrico fuerte disponible.';
  if (c === 'DV_BIO_INVALIDATED') return 'La huella dejó de ser válida (por ejemplo, se agregaron huellas nuevas en el celular). Entrá con tu contraseña y volvé a activarla.';
  if (c === 'DV_BIO_BUSY') return 'Ya hay una verificación de huella en curso.';
  if (n === 'OperationError') return 'La contraseña, el código o la huella no coinciden.';
  if (n === 'NotAllowedError') return 'Se canceló o venció la verificación de la huella.';
  if (n === 'SecurityError') return 'El navegador no permite la huella en esta dirección.';
  return (e && e.message) || 'Error inesperado.';
}
function vaultSetInert(on){ document.querySelectorAll('body > *:not(#vaultLock):not(script)').forEach(el => { el.inert = on; }); }
function vaultShowLock(){
  // Cerrar diálogos nativos (<dialog>) que viven en el top layer y podrían quedar por encima de la pantalla de bloqueo.
  document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
  const box = vaultEl('vaultLock'); box.hidden = false; box.inert = false; vaultSetInert(true);
  vaultEl('vaultLockTitle').textContent = vaultPrivacyHold ? 'DictaVoz está oculta' : 'DictaVoz está bloqueada';
  vaultEl('vaultRecoverForm').hidden = true;
  const broken = vault.state === 'broken';
  vaultEl('vaultLockForm').hidden = broken; vaultEl('vaultRecoverOpen').hidden = broken || vaultPrivacyHold || vaultCovered;
  vaultEl('vaultLockMsg').textContent = broken ? 'Los datos de la protección están dañados. No se modificó nada: no borres los datos del sitio y pedí ayuda revisando SEGURIDAD.md.' : '';
  const canBio = !!(vault.header && ((vault.header.android && vaultAndroidBioPlugin()) || vault.header.bio));
  vaultEl('vaultBioUnlock').hidden = broken || vaultPrivacyHold || !canBio;
  if (!broken && (vaultPrivacyHold || !canBio)) setTimeout(() => vaultEl('vaultLockPass').focus(), 50);
}
/* Candado de una sola pestaña (diseño 2.5): la primera pestaña que abre la protección es la única que escribe.
   Se toma ANTES de cargar notas y borrador; si otra pestaña lo tiene, esta queda en solo lectura (vault.readOnly). */
let vaultTabLockP = null;
function vaultTakeTabLock(){
  /* Falla cerrada: si el navegador no ofrece el candado (soportado: false) o da error, no se puede garantizar que haya una sola pestaña
     escribiendo, así que esta queda en solo lectura. Antes se asumía «sin problema». */
  if (!vaultTabLockP) vaultTabLockP = anTakeLock().catch(() => ({ok: false, soportado: true, fallo: true, release(){}})).then(l => {
    const ok = !!l.ok && l.soportado !== false;
    /* Sin bóveda, un navegador que no ofrece el candado sigue guardando como antes (no puede saber de otras pestañas);
       ahí K2 se niega a restaurar. Si otra pestaña tiene el candado o hubo un error, esta no escribe nada. */
    const blocked = !ok && (vault.nativeStorage || vault.state !== 'off' || l.soportado !== false);
    vault.readOnly = blocked; vault.otherTab = blocked;
    const w = vaultEl('tabLockWarn');
    const why = !blocked ? '' : l.fallo ? 'No se pudo comprobar si DictaVoz está abierta en otra pestaña (el navegador dio un error).'
      : l.soportado === false ? 'Este navegador no permite comprobar si DictaVoz está abierta en otra pestaña.'
      : 'DictaVoz está abierta en otra pestaña.';
    if (w) { w.hidden = !blocked; w.textContent = !blocked ? '' : why + ' En esta podés leer, pero por seguridad no se guarda nada (ni notas, ni borrador, ni ajustes, ni audios). Cerrá las demás pestañas y recargá esta.'; }
    return ok;
  });
  return vaultTabLockP;
}
async function vaultAfterUnlock(){
  await vaultTakeTabLock();
  if (typeof anDamaged !== 'undefined') anDamaged.clear();
  vaultEl('vaultLock').hidden = true; vaultSetInert(false);
  vaultEl('vaultLockPass').value = ''; vaultEl('vaultRecCode').value = ''; vaultEl('vaultRecNew').value = ''; vaultEl('vaultRecNew2').value = '';
  vaultLastActivity = Date.now();
  const fns = vaultReadyFns; vaultReadyFns = [];
  fns.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  vaultRefreshPanel();
}
/* Si falla el guardado automático, ocultar de inmediato el contenido y exigir autenticación.
   La clave y el texto continúan en memoria para evitar perder el borrador; NO es un bloqueo criptográfico.
   Sin cuota libre el usuario debe recuperar espacio y confirmar el borrador antes de salir. */
function vaultHoldPrivate(){
  if (vaultPrivacyHold) return;
  vaultPrivacyHold = true; vaultCovered = false;
  vaultShowLock();
  vaultEl('vaultLockMsg').textContent = 'No se pudo guardar el borrador. Se ocultó la pantalla por privacidad, pero la bóveda sigue abierta en memoria para no perderlo. Ingresá la contraseña para recuperarlo, liberá espacio y guardá antes de cerrar.';
}
async function vaultLockNow(auto = false){
  const notify = msg => { vaultPanelMsg(msg); if (msg && typeof flash === 'function') flash(msg); };
  if (vault.state !== 'open') return false;
  if (vaultBusy()) { notify('No se bloquea mientras grabás o transcribís.'); return false; }
  e3Stop();
  // No descartar el texto visible si el borrador todavía no llegó a disco.
  let draftReady = false;
  try { draftReady = await vaultBeforeLock() || await vaultBeforeLock(); } catch (e) {}   // un guardado simultáneo puede superar al primero
  if (!draftReady) {
    if (auto) vaultHoldPrivate();
    else notify('No se bloqueó: el borrador no pudo guardarse. Liberá espacio o cerrá la otra pestaña y volvé a intentar.');
    return false;
  }
  try { await vault.flush(); }
  catch (e) {
    if (auto) vaultHoldPrivate();
    else notify('No se pudo completar el guardado cifrado. No se bloqueó para no perder el borrador.');
    return false;
  }
  if (vault.pending.size) {
    if (auto) vaultHoldPrivate();
    else notify('No se pudo guardar todo cifrado; no se bloqueó para no perder texto.');
    return false;
  }
  vault.state = 'locked'; vault.cache = new Map(); vault.key = null; vault.audioKey = null;
  if (typeof vaultClearWebCache === 'function') await vaultClearWebCache();
  if (vault.exitAfterLock) {
    vaultSetInert(true);
    try { await globalThis.Capacitor.Plugins.DictaVozNavigation.exit(); } catch (_) {}
  }
  location.reload();   // descarta de la memoria y de la pantalla todo el texto descifrado
  return true;
}
/* Huella: llave de acceso del dispositivo con la extensión PRF de WebAuthn (sin servidor). */
async function vaultBioEvaluate(credId, prfSalt){
  const a = await navigator.credentials.get({publicKey: {challenge: vaultRandom(32), allowCredentials: [{type: 'public-key', id: credId}], userVerification: 'required', timeout: 120000, extensions: {prf: {eval: {first: prfSalt}}}}});
  const r = a.getClientExtensionResults ? a.getClientExtensionResults() : {};
  const out = r.prf && r.prf.results && r.prf.results.first;
  if (!out) throw new Error('El administrador de llaves de acceso no entregó la clave de la huella (falta soporte PRF).');
  return new Uint8Array(out);
}
async function vaultBioRegister(dek){
  const nativeBio = vaultAndroidBioPlugin();
  if (nativeBio) {
    const info = await nativeBio.isAvailable();
    if (!info || !info.available) {
      const err = new Error('Biometría no disponible.');
      err.code = info && info.reason === 'not_enrolled' ? 'DV_BIO_NOT_ENROLLED' : 'DV_BIO_UNAVAILABLE';
      throw err;
    }
    const prevAlias = vault.header && vault.header.android && vault.header.android.alias;
    vaultExternal();
    const wrapped = await nativeBio.wrapKey({dek: vb64(dek), aad: vb64(vaultAad(vault.header.id, 'clave-android'))}).finally(vaultExternalDone);
    try { await vault.addAndroidBio(wrapped); }
    catch (e) { await nativeBio.deleteKey({alias: wrapped.alias}).catch(() => {}); throw e; }
    if (prevAlias && prevAlias !== wrapped.alias) await nativeBio.deleteKey({alias: prevAlias}).catch(() => {});
    return;
  }
  if (!window.PublicKeyCredential || !navigator.credentials || !navigator.credentials.create) throw new Error('Este navegador no permite usar la huella para DictaVoz.');
  const prfSalt = vaultRandom(32);
  const cred = await navigator.credentials.create({publicKey: {
    rp: {name: 'DictaVoz'}, user: {id: vaultRandom(16), name: 'DictaVoz', displayName: 'DictaVoz'}, challenge: vaultRandom(32),
    pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}],
    authenticatorSelection: {authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required'},
    timeout: 120000, extensions: {prf: {eval: {first: prfSalt}}}}});
  const ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
  if (!ext.prf || ext.prf.enabled === false) throw new Error('Tu navegador o tu administrador de llaves de acceso no admite la función que necesita DictaVoz (PRF). Seguí usando la contraseña.');
  const credId = new Uint8Array(cred.rawId);
  const out = ext.prf.results && ext.prf.results.first ? new Uint8Array(ext.prf.results.first) : await vaultBioEvaluate(credId, prfSalt);
  await vault.addBio(dek, credId, prfSalt, out);
}
function vaultPanelMsg(text){ const m = vaultEl('vaultMsg'); if (m) m.textContent = text; }
function vaultRefreshPanel(){
  const on = vault.state === 'open';
  vaultEl('vaultOff').hidden = vault.state !== 'off';
  vaultEl('vaultOn').hidden = !on;
  vaultEl('topLock').hidden = !on;
  { const c = vaultEl('copiaContenido'), o = vaultEl('copiaOffHint'); if (c) c.hidden = vault.state !== 'off' && vault.state !== 'open'; if (o) o.hidden = vault.state !== 'off'; }   // copia completa de audio sin protección (beta)
  vaultEl('vaultStatus').textContent = vault.state === 'off'
    ? 'Desactivada: las notas, borradores, personas y diccionario se guardan sin cifrar en este navegador.'
    : 'Activada: notas, borrador, deshacer, personas y diccionario se guardan cifrados (AES-256). ' + (vaultIsNative() ? 'Se bloquea al salir (según «Bloqueo automático») o tras 15 minutos sin uso.' : 'Se bloquea tras 15 minutos sin uso.') + ' Los audios nuevos se cifran; los audios que ya estaban SIN CIFRAR no se convierten automáticamente, aunque estén en Cuadernos.';
  if (on) {
    const hasBio = !!(vault.header.bio || vault.header.android);
    vaultEl('vaultBioAdd').hidden = hasBio; vaultEl('vaultBioRemove').hidden = !hasBio;
    const extra = [];
    if (vault.leftovers.length) extra.push('Quedó una copia sin cifrar distinta de: ' + vault.leftovers.join(', ') + ' (probablemente de una pestaña abierta antes de activar la protección). No se borró.');
    if (vault.damaged.length) extra.push('No se pudo leer: ' + vault.damaged.join(', ') + '. Se apartó intacto sin borrarlo.');
    vaultEl('vaultWarn').textContent = extra.join(' ');
  }
  if (typeof ajRefresh === 'function') ajRefresh();   // se puede llamar antes de que el bloque de Ajustes se defina
  const priv = vaultEl('localPrivacyNote');
  if (priv) priv.textContent = vault.state === 'off'
    ? 'Guardar .txt descarga un archivo, pero también deja una copia del texto en Brave. Además, el borrador se guarda automáticamente. Estas copias no están cifradas: activá la protección más arriba.'
    : 'Las copias que quedan en Brave (notas y borrador) están cifradas. Los archivos .txt o Word que descargás y lo que copiás o compartís salen sin cifrar.';
  const pPriv = vaultEl('peoplePrivacyNote');
  if (pPriv) pPriv.textContent = vault.state === 'off'
    ? 'Es opcional. Si no cargás a nadie, los nombres se ocultan como [Persona 1], [Persona 2]… La lista se guarda solo en este navegador y contiene nombres reales (sin cifrar).'
    : 'Es opcional. Si no cargás a nadie, los nombres se ocultan como [Persona 1], [Persona 2]… Con la protección activada, esta lista se guarda cifrada solo en este navegador.';
}
/* Formulario de contraseña compartido para acciones sensibles. */
function vaultAskPassword(title){
  return new Promise(resolve => {
    const f = vaultEl('vaultAuth'); f.hidden = false; vaultEl('vaultAuthTitle').textContent = title; vaultEl('vaultAuthPass').value = ''; vaultEl('vaultAuthPass').focus();
    const done = value => { f.hidden = true; f.onsubmit = null; vaultEl('vaultAuthCancel').onclick = null; vaultEl('vaultAuthPass').value = ''; resolve(value); };
    f.onsubmit = ev => { ev.preventDefault(); done(vaultEl('vaultAuthPass').value); };
    vaultEl('vaultAuthCancel').onclick = () => done(null);
  });
}
function vaultPasswordProblem(a, b){
  if (a.length < 8) return 'Usá al menos 8 caracteres (mejor una frase de varias palabras).';
  if (a !== b) return 'Las dos contraseñas no coinciden.';
  return '';
}
async function vaultOfferBio(dek){
  try { vaultPanelMsg('Seguí las indicaciones del celular para registrar la huella…'); await vaultBioRegister(dek); vaultPanelMsg('Listo: ya podés desbloquear con la huella. La contraseña sigue sirviendo.'); }
  catch (e) { vaultPanelMsg('No se activó la huella: ' + vaultFriendly(e)); }
  finally { dek.fill(0); vaultRefreshPanel(); }
}
function vaultShowRecovery(code, offerBio){
  vaultEl('vaultRecoveryCode').textContent = code; vaultEl('vaultRecoveryBox').hidden = false; vaultEl('vaultRecoverySaved').checked = false;
  vaultEl('vaultRecoveryBio').hidden = !offerBio;
  vaultEl('vaultRecoveryDone').textContent = offerBio ? 'Ahora no' : 'Listo';
}
async function vaultCopyRecovery(){
  const code = vaultEl('vaultRecoveryCode').textContent;
  if (!code) return;
  try { await navigator.clipboard.writeText(code); vaultPanelMsg('Código copiado. Pegalo ya en un lugar seguro.'); }
  catch (e) {
    const r = document.createRange(); r.selectNodeContents(vaultEl('vaultRecoveryCode'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    vaultPanelMsg('No se pudo copiar solo: quedó seleccionado; mantené apretado y elegí Copiar, o anotalo a mano.');
  }
}
function vaultInitPasswordToggles(){
  document.querySelectorAll('input[type="password"]').forEach(inp => {
    if (!inp.parentElement || inp.parentElement.classList.contains('pw-field')) return;
    const wrap = document.createElement('div');
    wrap.className = 'pw-field';
    inp.parentElement.insertBefore(wrap, inp);
    wrap.append(inp);
    const revealField = () => {
      if (document.activeElement === inp) wrap.scrollIntoView({block:'center',behavior:'instant'});
    };
    inp.addEventListener('focus', () => requestAnimationFrame(revealField));
    window.addEventListener('resize', revealField);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'pw-toggle ghost';
    btn.textContent = 'Ver';
    btn.setAttribute('aria-label', 'Ver contraseña');
    btn.setAttribute('aria-pressed', 'false');
    const reset = () => {
      inp.type = 'password';
      btn.textContent = 'Ver';
      btn.setAttribute('aria-label', 'Ver contraseña');
      btn.setAttribute('aria-pressed', 'false');
    };
    btn.addEventListener('click', () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ocultar' : 'Ver';
      btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Ver contraseña');
      btn.setAttribute('aria-pressed', String(show));
      inp.focus();
    });
    if (inp.form) {
      inp.form.addEventListener('submit', reset);
      inp.form.addEventListener('reset', reset);
    }
    wrap.append(btn);
  });
}
function vaultInitUI(){
  vaultInitPasswordToggles();
  vaultEl('vaultRecoveryCopy').addEventListener('click', vaultCopyRecovery);
  vaultEl('vaultNewCode').addEventListener('click', async () => {
    const pw = await vaultAskPassword('Confirmá tu contraseña para crear un código nuevo (el anterior deja de servir)'); if (pw === null) return;
    try {
      const code = await vault.newRecovery(pw);
      vaultShowRecovery(code, false);
      vaultEl('vaultRecoveryDone').onclick = () => {
        if (!vaultEl('vaultRecoverySaved').checked) { vaultPanelMsg('Marcá la casilla cuando hayas anotado el código.'); return; }
        vaultEl('vaultRecoveryCode').textContent = ''; vaultEl('vaultRecoveryBox').hidden = true; vaultEl('vaultRecoveryDone').onclick = null;
        vaultPanelMsg('Código nuevo guardado. El anterior ya no sirve.');
      };
      vaultPanelMsg('Este es tu código nuevo. El anterior ya no sirve.');
    } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
  });
  vault.onError = msg => { vaultEl('vaultSaveError').textContent = msg; if (msg && typeof flash === 'function') flash(msg); };
  vaultEl('vaultLockForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = vaultEl('vaultLockGo'); btn.disabled = true; vaultEl('vaultLockMsg').textContent = 'Comprobando…';
    try {
      if (vaultCovered) {
        const dek = await vault.checkPassword(vaultEl('vaultLockPass').value); dek.fill(0);
        vaultUncover();
      } else if (vaultPrivacyHold) {
        // No recargar ni abrir de nuevo la bóveda: su caché contiene el borrador aún no confirmado.
        const dek = await vault.checkPassword(vaultEl('vaultLockPass').value); dek.fill(0);
        vaultPrivacyHold = false; vaultEl('vaultLock').hidden = true; vaultSetInert(false);
        vaultEl('vaultLockPass').value = ''; vaultLastActivity = Date.now();
        const holdMsg = 'La pantalla estaba oculta porque el borrador no pudo guardarse. Liberá espacio y volvé a intentar antes de salir.';
        vaultPanelMsg(holdMsg); if (typeof flash === 'function') flash(holdMsg);
      } else { await vault.unlockPassword(vaultEl('vaultLockPass').value); await vaultAfterUnlock(); }
    }
    catch (e) { vaultEl('vaultLockMsg').textContent = vaultFriendly(e); vaultEl('vaultLockPass').select(); }
    finally { btn.disabled = false; }
  });
  vaultEl('vaultBioUnlock').addEventListener('click', async () => {
    vaultEl('vaultLockMsg').textContent = 'Esperando la huella…';
    try {
      const h = vault.header, nativeBio = vaultAndroidBioPlugin();
      if (vaultCovered && h && h.android && nativeBio) {
        vaultExternal();
        const r = await nativeBio.unwrapKey({alias: h.android.alias, iv: h.android.box.iv, ct: h.android.box.ct, aad: vb64(vaultAad(h.id, 'clave-android'))}).finally(vaultExternalDone);
        vunb64(r.dek, 128).fill(0);
        vaultUncover(); return;
      }
      if (h && h.android && nativeBio) {
        await vault.unlockAndroidBio(async (entry, aad) => {
          const r = await nativeBio.unwrapKey({alias: entry.alias, iv: entry.box.iv, ct: entry.box.ct, aad: vb64(aad)});
          return vunb64(r.dek, 128);
        });
      } else {
        await vault.unlockBio(await vaultBioEvaluate(vunb64(h.bio.cred, 1400), vunb64(h.bio.salt, 64)));
      }
      await vaultAfterUnlock();
    }
    catch (e) { vaultEl('vaultLockMsg').textContent = vaultFriendly(e) + ' Podés usar la contraseña.'; }
  });
  vaultEl('vaultRecoverOpen').addEventListener('click', () => { vaultEl('vaultRecoverForm').hidden = false; vaultEl('vaultRecCode').focus(); });
  vaultEl('vaultRecoverForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const problem = vaultPasswordProblem(vaultEl('vaultRecNew').value, vaultEl('vaultRecNew2').value);
    if (problem) { vaultEl('vaultLockMsg').textContent = problem; return; }
    vaultEl('vaultLockMsg').textContent = 'Comprobando el código…';
    try { await vault.unlockRecovery(vaultEl('vaultRecCode').value, vaultEl('vaultRecNew').value); vaultEl('vaultRecoverForm').hidden = true; await vaultAfterUnlock(); vaultPanelMsg('Entraste con el código de recuperación y quedó la contraseña nueva. El código sigue siendo el mismo: guardalo.'); }
    catch (e) { vaultEl('vaultLockMsg').textContent = vaultFriendly(e); }
  });
  vaultEl('vaultEnable').addEventListener('click', () => { vaultEl('vaultSetup').hidden = false; vaultEl('vaultNew').focus(); });
  vaultEl('vaultSetupCancel').addEventListener('click', () => { vaultEl('vaultSetup').hidden = true; vaultEl('vaultNew').value = ''; vaultEl('vaultNew2').value = ''; });
  vaultEl('vaultSetup').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (vaultBusy() || anBusyN > 0) { vaultPanelMsg('Primero detené y terminá de transcribir.'); return; }
    const problem = vaultPasswordProblem(vaultEl('vaultNew').value, vaultEl('vaultNew2').value);
    if (problem) { vaultPanelMsg(problem); return; }
    const audioKinds=await anStoredKinds();
    if(audioKinds===null){vaultPanelMsg('No se pudo revisar si hay audios sin cifrar. No se activó la protección.');return;}
    if(audioKinds.claros>0 && !confirm('Hay '+audioKinds.claros+' audio(s) guardados SIN CIFRAR. Activar la contraseña NO los cifrará ni los protegerá: seguirán accesibles en este dispositivo. ¿Querés continuar igualmente?')){
      vaultPanelMsg('No se activó la protección; los audios existentes siguen sin cifrar.');return;
    }
    vaultEl('vaultSetupGo').disabled = true; vaultPanelMsg('Cifrando… puede tardar unos segundos.');
    try {
      // Antes de habilitar protección, comprobar también el borrador de la modalidad anterior.
      if (!(await vaultBeforeLock())) throw new Error('No se activó la protección: no se pudo guardar el borrador. Liberá espacio y reintentá.');
      const {recovery, dek} = await vault.enable(vaultEl('vaultNew').value);
      await vaultTakeTabLock();
      vaultEl('vaultNew').value = ''; vaultEl('vaultNew2').value = ''; vaultEl('vaultSetup').hidden = true;
      vaultShowRecovery(recovery, true);
      vaultEl('vaultRecoveryDone').onclick = () => {
        if (!vaultEl('vaultRecoverySaved').checked) { vaultPanelMsg('Marcá la casilla cuando hayas anotado el código.'); return; }
        vaultEl('vaultRecoveryCode').textContent = ''; vaultEl('vaultRecoveryBox').hidden = true;
        vaultEl('vaultRecoveryDone').onclick = null; vaultEl('vaultRecoveryBio').onclick = null;
        dek.fill(0); vaultRefreshPanel(); vaultPanelMsg('Protección activada.');
      };
      vaultEl('vaultRecoveryBio').onclick = () => {
        if (!vaultEl('vaultRecoverySaved').checked) { vaultPanelMsg('Primero anotá el código de recuperación y marcá la casilla.'); return; }
        vaultEl('vaultRecoveryCode').textContent = ''; vaultEl('vaultRecoveryBox').hidden = true;
        vaultEl('vaultRecoveryDone').onclick = null; vaultEl('vaultRecoveryBio').onclick = null;
        vaultOfferBio(dek);
      };
      vaultRefreshPanel(); vaultPanelMsg((audioKinds.claros ? 'Protección activada para las notas y los audios nuevos. Los '+audioKinds.claros+' audios anteriores siguen SIN CIFRAR. ' : 'Protección activada. ')+'Anotá el código de recuperación antes de seguir.');
    } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
    finally { vaultEl('vaultSetupGo').disabled = false; }
  });
  vaultEl('vaultLockBtn').addEventListener('click', () => void vaultLockNow(false));
  vaultEl('topLock').addEventListener('click', () => void vaultLockNow(false));
  vaultEl('vaultBioAdd').addEventListener('click', async () => {
    const pw = await vaultAskPassword('Confirmá tu contraseña para activar la huella'); if (pw === null) return;
    try { const dek = await vault.checkPassword(pw); await vaultOfferBio(dek); } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
  });
  vaultEl('vaultBioRemove').addEventListener('click', async () => {
    const nativeBio = vaultAndroidBioPlugin();
    const msg = nativeBio
      ? '¿Dejar de usar la huella en este celular? Vas a desbloquear solo con la contraseña.'
      : '¿Dejar de usar la huella? Vas a desbloquear solo con la contraseña. La llave de acceso («DictaNota» si la creaste antes del cambio de nombre, o «DictaVoz») se puede borrar después desde el Administrador de contraseñas de Google.';
    if (!confirm(msg)) return;
    const prevAlias = vault.header && vault.header.android && vault.header.android.alias;
    try {
      await vault.removeBio();
      if (prevAlias && nativeBio) await nativeBio.deleteKey({alias: prevAlias}).catch(() => {});
      vaultRefreshPanel(); vaultPanelMsg('Ya no se usa la huella.');
    } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
  });
  vaultEl('vaultChangePw').addEventListener('click', async () => {
    const cur = await vaultAskPassword('Contraseña actual'); if (cur === null) return;
    const a = await vaultAskPassword('Contraseña nueva (al menos 8 caracteres)'); if (a === null) return;
    const b = await vaultAskPassword('Repetí la contraseña nueva'); if (b === null) return;
    const problem = vaultPasswordProblem(a, b); if (problem) { vaultPanelMsg(problem); return; }
    try { await vault.changePassword(cur, a); vaultPanelMsg('Contraseña cambiada. La huella y el código de recuperación siguen funcionando.'); } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
  });
  vaultEl('vaultDisable').addEventListener('click', async () => {
    if (vaultBusy()) { vaultPanelMsg('Primero detené y terminá de transcribir.'); return; }
    if (vault.readOnly) { vaultPanelMsg('DictaVoz está abierta en otra pestaña: desde esta no se puede quitar la protección.'); return; }
    const why = vault.disableGuard ? await vault.disableGuard() : '';
    if (why) { vaultPanelMsg(why); return; }
    // AO (D1 + D3): los originales recuperables solo existen con protección cifrada activa.
    const origN = typeof convStore !== 'undefined' && convStore.data && typeof convOriginalsCount === 'function' ? convOriginalsCount(convStore.data) : 0;
    if (origN > 0 && !confirm('Hay ' + origN + ' nota(s) con texto original cifrado guardado. Los originales solo pueden existir con la protección activa: si continuás, se borrarán los originales y quedarán solo las versiones anonimizadas. Te recomendamos crear antes una copia cifrada.\n\n¿Borrar los originales y quitar la protección?')) return;
    if (!confirm('¿Quitar la protección? Las notas, el borrador, las personas y el diccionario vuelven a guardarse SIN cifrar en este navegador.')) return;
    const pw = await vaultAskPassword('Confirmá tu contraseña para quitar la protección'); if (pw === null) return;
    const prevAlias = vault.header && vault.header.android && vault.header.android.alias;
    const nativeBio = vaultAndroidBioPlugin();
    try {
      if (origN > 0) {
        (await vault.checkPassword(pw)).fill(0);
        const before = convStore.data, prevRaw = vaultStore.getItem(CONV_KEY);
        const stripped = convStripOriginals(convStore.data);
        const w = convStore.save(stripped);
        if (!w.ok) throw new Error('No se pudieron retirar los originales: ' + w.error);
        await vault.flush();
        if (!vault.saved(CONV_KEY)) { convStore.revert(before, prevRaw); throw new Error('No se pudo confirmar el retiro de los originales. La protección sigue activa.'); }
        if (typeof renderConv === 'function') renderConv();
      }
      await vault.disable(pw);
      if (prevAlias && nativeBio) await nativeBio.deleteKey({alias: prevAlias}).catch(() => {});
      vaultRefreshPanel(); vaultPanelMsg(origN > 0 ? 'Protección quitada y originales eliminados. Los datos quedaron sin cifrar.' : 'Protección quitada. Los datos quedaron sin cifrar en este navegador.');
    } catch (e) { vaultPanelMsg(vaultFriendly(e)); }
  });
  // Bloqueo automático: al salir (app Android) y tras 15 minutos sin uso. Grabar o transcribir cuenta como uso.
  const touch = () => { vaultLastActivity = Date.now(); };
  ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'].forEach(t => document.addEventListener(t, touch, {capture: true, passive: true}));
  const check = () => {
    if (vault.state !== 'open' || vaultPrivacyHold) return;
    if (vaultBusy()) { touch(); return; }
    // En segundo plano (app Android) se espera a que termine el audio; a la vista rige D11: no se frena por reproducir.
    if (vaultIsNative() && document.visibilityState === 'hidden') { if (Date.now() - vaultLastActivity >= VAULT_IDLE_MS) vaultRequireLock(); }
    else if (Date.now() - vaultLastActivity >= VAULT_IDLE_MS) void vaultLockNow(true);
  };
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { vaultOnVisibility(); if (document.visibilityState === 'visible') check(); });
  document.addEventListener('click', ev => { if (ev.target?.matches?.('input[type=file]')) vaultExternal(); }, true);
  setInterval(vaultTryLock, 2000);
  if (vault.state === 'locked' || vault.state === 'broken') vaultShowLock();
  vaultRefreshPanel();
}
vaultInitUI();   // el marcado ya existe: este script va al final del documento
