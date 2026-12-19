/* ====================================================================
   Audio por nota — Etapas E1 y E2 (16/11/2026; ver docs/DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md, 2.3 a 2.5)
   E1: base, estados y revisión. E2: cifrado (clave propia por audio, envuelta con la clave de
   audios de la bóveda) y uso real, solo con la protección abierta y «Conservar audio» encendido.
   Ningún fragmento se guarda sin cifrar. No toca la base histórica de audio.
   ==================================================================== */
/*AUDIONOTA-START*/
const AN_DB = 'notasvoz-dictanota-audio';
const AN_DB_VERSION = 1;
const AN_LOCK_NAME = 'dictanota-una-pestana';
const AN_STATES = ['grabando', 'escribiendo', 'cerrado', 'importando'];
const AN_FILE_CHUNK = 1024 * 1024;
// cerrado → grabando: grabar de nuevo sobre la misma nota agrega una parte (diseño 2.3, «Partes»).
const AN_NEXT = {grabando: ['cerrado'], escribiendo: ['cerrado'], importando: ['cerrado'], cerrado: ['grabando']};
const anIsInt = n => Number.isInteger(n) && n >= 0;
function anNewId(c){
  c = c || globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16)), h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
function anNewMeta(id, now, state){
  const m = {id: String(id), state: state || 'grabando', createdAt: now, bytes: 0, parts: 0, key: null, sealed: null};
  if (!anValidMeta(m)) throw new Error('ficha de audio inválida');
  return m;
}
function anValidMeta(m){
  return !!m && typeof m === 'object' && typeof m.id === 'string' && m.id.length > 0 && m.id.length <= 64 &&
    AN_STATES.includes(m.state) && Number.isFinite(m.createdAt) && anIsInt(m.bytes) && anIsInt(m.parts) &&
    (m.key == null || typeof m.key === 'object') && (m.sealed == null || typeof m.sealed === 'object');
}
function anCanMove(from, to){ return !!AN_NEXT[from] && AN_NEXT[from].includes(to); }
function anSetState(m, to){
  if (!anValidMeta(m)) throw new Error('ficha de audio inválida');
  if (!AN_STATES.includes(to) || !anCanMove(m.state, to)) throw new Error('cambio de estado no permitido: ' + m.state + ' → ' + to);
  return {...m, state: to};
}
function anChunkKey(id, part, n){
  if (typeof id !== 'string' || !id || !anIsInt(part) || !anIsInt(n)) throw new Error('clave de fragmento inválida');
  return [id, part, n];
}
function anChunkBounds(id){
  if (typeof id !== 'string' || !id) throw new Error('clave de fragmento inválida');
  return {lower: [id, 0, 0], upper: [id, Infinity, Infinity]};
}
function anFilePlan(size, chunk){
  if (chunk === undefined) chunk = AN_FILE_CHUNK;
  if (!anIsInt(size) || !anIsInt(chunk) || chunk < 1) throw new Error('tamaño inválido');
  const out = [];
  for (let start = 0, n = 0; start < size; start += chunk, n++) out.push({n, start, end: Math.min(start + chunk, size)});
  return out;
}
/* Revisión al abrir: solo MIRA y dice qué hacer. Nunca borra nada por su cuenta (D8).
   metas: fichas guardadas · chunkCounts: {id: cantidad de fragmentos} · noteAudioIds: audioId que usan las notas · draftAudioIds: el del borrador */
function anReview(metas, chunkCounts, noteAudioIds, draftAudioIds){
  chunkCounts = chunkCounts || {};
  const used = new Set([...(noteAudioIds || []), ...(draftAudioIds || [])].filter(Boolean));
  const audios = [], seen = new Set();
  for (const m of metas || []) {
    if (!anValidMeta(m)) { audios.push({id: m && typeof m.id === 'string' ? m.id : null, action: 'danado'}); continue; }
    seen.add(m.id);
    const chunks = chunkCounts[m.id] || 0;
    let action;
    if (m.state === 'grabando') action = chunks > 0 ? 'cerrar-interrumpida' : 'descartar';
    else if (m.state === 'escribiendo') action = 'descartar';
    else if (m.state === 'importando') action = 'limpiar-lote';
    else if (chunks === 0 && m.parts > 0) action = 'danado';
    else action = used.has(m.id) ? 'ok' : 'sin-nota';
    audios.push({id: m.id, action});
  }
  const notasSinAudio = [...used].filter(id => !seen.has(id));
  return {audios, notasSinAudio};
}
/* Candado de una sola pestaña (2.5). Desde las correcciones de E2 lo usa toda la app (vaultTakeTabLock): notas, borrador, personas, diccionario, cabecera y audios. */
function anTakeLock(nav){
  nav = nav || globalThis.navigator;
  if (!nav || !nav.locks || typeof nav.locks.request !== 'function') return Promise.resolve({ok: true, soportado: false, release(){}});
  return new Promise((resolve, reject) => {
    nav.locks.request(AN_LOCK_NAME, {ifAvailable: true}, lock => {
      if (!lock) { resolve({ok: false, soportado: true, release(){}}); return; }
      return new Promise(freed => resolve({ok: true, soportado: true, release: freed}));
    }).catch(reject);
  });
}
/* Base de datos: se abre solo cuando alguien lo pide (nadie, por ahora). */
function anOpen(idb){
  if (!idb && globalThis.dictaVozAndroidStore?.audio) return Promise.resolve(globalThis.dictaVozAndroidStore.audio);
  idb = idb || globalThis.indexedDB;
  return new Promise((res, rej) => {
    if (!idb) return rej(new Error('este navegador no puede guardar audio'));
    const r = idb.open(AN_DB, AN_DB_VERSION);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', {keyPath: 'id'}); d.createObjectStore('chunks'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('no se pudo abrir el almacenamiento'));
  });
}
function anTx(db, stores, mode, fn){
  if (db.privateAudio) return db.tx(stores, mode, fn);
  return new Promise((res, rej) => {
    const t = db.transaction(stores, mode);
    let r;
    t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
    t.onerror = t.onabort = () => rej(t.error || new Error('operación cancelada'));
    try { r = fn(t); } catch (e) { try { t.abort(); } catch (_) {} rej(e); }
  });
}
/* La ficha y el primer fragmento se guardan juntos, o ninguno. */
function anStart(db, meta, firstChunk){
  if (!anValidMeta(meta)) return Promise.reject(new Error('ficha de audio inválida'));
  return anTx(db, ['meta', 'chunks'], 'readwrite', t => { t.objectStore('meta').put(meta); t.objectStore('chunks').put(firstChunk, anChunkKey(meta.id, 0, 0)); });
}
function anPutMeta(db, meta){
  if (!anValidMeta(meta)) return Promise.reject(new Error('ficha de audio inválida'));
  return anTx(db, ['meta'], 'readwrite', t => t.objectStore('meta').put(meta));
}
const anGetMeta = (db, id) => anTx(db, ['meta'], 'readonly', t => t.objectStore('meta').get(id));
const anListMeta = db => anTx(db, ['meta'], 'readonly', t => t.objectStore('meta').getAll());
const anPutChunk = (db, id, part, n, blob) => anTx(db, ['chunks'], 'readwrite', t => t.objectStore('chunks').put(blob, anChunkKey(id, part, n)));
const anGetChunk = (db, id, part, n) => anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').get(anChunkKey(id, part, n)));
function anCountChunks(db, id){
  const b = anChunkBounds(id);
  return anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').count(IDBKeyRange.bound(b.lower, b.upper)));
}
/* Borrar un audio: la ficha y todos sus fragmentos, en una sola operación. */
function anDelete(db, id){
  const b = anChunkBounds(id);
  return anTx(db, ['meta', 'chunks'], 'readwrite', t => { t.objectStore('meta').delete(id); t.objectStore('chunks').delete(IDBKeyRange.bound(b.lower, b.upper)); });
}
/* Un fragmento y la ficha actualizada, juntos o ninguno (el primero de cada parte cambia el estado). */
function anPutChunkMeta(db, meta, part, n, blob){
  if (!anValidMeta(meta)) return Promise.reject(new Error('ficha de audio inválida'));
  return anTx(db, ['meta', 'chunks'], 'readwrite', t => { t.objectStore('meta').put(meta); t.objectStore('chunks').put(blob, anChunkKey(meta.id, part, n)); });
}
const anPartBounds = (id, part) => ({lower: anChunkKey(id, part, 0), upper: [id, part, Infinity]});
function anPartChunks(db, id, part){
  const b = anPartBounds(id, part);
  return anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').getAll(IDBKeyRange.bound(b.lower, b.upper)));
}
function anCountPartChunks(db, id, part){
  const b = anPartBounds(id, part);
  return anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').count(IDBKeyRange.bound(b.lower, b.upper)));
}
/* Fragmentos de partes que nunca se confirmaron (archivo cargado cortado a la mitad). */
function anDeletePartsFrom(db, id, part){
  return anTx(db, ['chunks'], 'readwrite', t => t.objectStore('chunks').delete(IDBKeyRange.bound(anChunkKey(id, part, 0), [id, Infinity, Infinity])));
}

/* ---------- E2: cifrado (diseño 2.4) ----------
   K_audio (de la bóveda) envuelve la clave propia de cada audio (CEK) y cifra su detalle («sealed»).
   La CEK cifra los fragmentos: Blob = IV (12 bytes) ‖ texto cifrado. Los AAD atan cada pieza a su lugar. */
const AN_IV = 12, AN_TAG = 16;
const anEnc = new TextEncoder();
const anAad = (hid, kind) => anEnc.encode('dictanota|v1|' + hid + '|' + kind);
const anAadKey = (hid, audioId) => anAad(hid, 'audio-clave|' + audioId);
const anAadChunk = (hid, audioId, part, n) => anAad(hid, 'audio|' + audioId + '|' + part + '|' + n);
const anAadMeta = (hid, audioId) => anAad(hid, 'audio-meta|' + audioId);
function anB64(bytes){ let s = ''; const b = new Uint8Array(bytes); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function anUnB64(str){
  if (typeof str !== 'string' || str.length > 1000000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(str)) throw new Error('formato inválido');
  const s = atob(str), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b;
}
async function anBoxSeal(key, plain, aad){
  const c = globalThis.crypto, iv = c.getRandomValues(new Uint8Array(AN_IV));
  const ct = await c.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad, tagLength: 128}, key, plain);
  return {iv: anB64(iv), ct: anB64(ct)};
}
async function anBoxOpen(key, box, aad){
  if (!box || typeof box !== 'object') throw new Error('formato inválido');
  const iv = anUnB64(box.iv); if (iv.length !== AN_IV) throw new Error('formato inválido');
  return new Uint8Array(await globalThis.crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: aad, tagLength: 128}, key, anUnB64(box.ct)));
}
const anImportCek = raw => globalThis.crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']);
/* Clave nueva para un audio: devuelve la clave (no extraíble) y su versión envuelta. La copia en bruto se pone en cero. */
async function anNewCek(kAudio, hid, audioId){
  const raw = globalThis.crypto.getRandomValues(new Uint8Array(32));
  try { return {cek: await anImportCek(raw), box: await anBoxSeal(kAudio, raw, anAadKey(hid, audioId))}; }
  finally { raw.fill(0); }
}
async function anOpenCek(kAudio, hid, audioId, box){
  const raw = await anBoxOpen(kAudio, box, anAadKey(hid, audioId));
  try { return await anImportCek(raw); } finally { raw.fill(0); }
}
async function anSealChunk(cek, hid, audioId, part, n, data){
  const plain = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data);
  try {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(AN_IV));
    const ct = await globalThis.crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: anAadChunk(hid, audioId, part, n), tagLength: 128}, cek, plain);
    return new Blob([iv, ct], {type: 'application/octet-stream'});
  } finally { plain.fill(0); }
}
async function anOpenChunk(cek, hid, audioId, part, n, blob){
  const b = new Uint8Array(blob instanceof Blob ? await blob.arrayBuffer() : blob);
  if (b.length < AN_IV + AN_TAG) throw new Error('fragmento dañado');
  return new Uint8Array(await globalThis.crypto.subtle.decrypt({name: 'AES-GCM', iv: b.subarray(0, AN_IV), additionalData: anAadChunk(hid, audioId, part, n), tagLength: 128}, cek, b.subarray(AN_IV)));
}
/* Detalle de las partes, siempre cifrado (puede tener el nombre de un archivo cargado). */
function anValidDetail(d){
  return !!d && typeof d === 'object' && Array.isArray(d.parts) && d.parts.every(p => p && typeof p === 'object' &&
    typeof p.mime === 'string' && p.mime.length < 100 && anIsInt(p.chunks) && anIsInt(p.bytes) && (p.ms === null || anIsInt(p.ms)) &&
    (p.origin === 'grabado' || p.origin === 'cargado') && typeof p.complete === 'boolean' && (p.name == null || (typeof p.name === 'string' && p.name.length <= 255)) &&
    (p.incompleta === undefined || typeof p.incompleta === 'boolean') && (p.interrumpida === undefined || typeof p.interrumpida === 'boolean'));
}
const anSealDetail = async (kAudio, hid, audioId, detail) => { if (!anValidDetail(detail)) throw new Error('detalle de audio inválido'); return anBoxSeal(kAudio, anEnc.encode(JSON.stringify(detail)), anAadMeta(hid, audioId)); };
async function anOpenDetail(kAudio, hid, audioId, box){
  const d = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(await anBoxOpen(kAudio, box, anAadMeta(hid, audioId))));
  if (!anValidDetail(d)) throw new Error('detalle de audio inválido');
  return d;
}
/* Duración total, solo si se conoce la de todas las partes. Una parte incompleta (sin lugar, error) o cortada sin
   duración devuelve null: nunca se muestra una duración «completa» que el audio guardado no tiene. */
const anTotalMs = detail => detail.parts.some(p => !anIsInt(p.ms) || p.incompleta) ? null : detail.parts.reduce((t, p) => t + p.ms, 0);
const anIsIncomplete = detail => detail.parts.some(p => p.incompleta || p.interrumpida || !anIsInt(p.ms));
/* Dónde va una grabación o un archivo nuevo: ¿parte nueva de un audio que ya existe, o audio nuevo?
   Editando una nota con audio → parte nueva de ese audio. Nota sin guardar con audio pendiente cuyo texto
   se conserva → parte nueva. En cualquier otro caso, audio nuevo (el anterior, si lo había, queda «sin nota»:
   nunca se borra solo, D8). Vale igual para grabaciones y archivos cargados.
   Editando una nota SIN audio: la primera grabación crea uno nuevo y las siguientes de esa misma edición se suman
   como partes (antes cada una creaba otro y la anterior quedaba sin nota). «obligatorio»: si el audio de la nota
   no se puede ampliar (dañado, cortado), no se crea otro en su lugar. */
function anPickTarget(s){
  if (s.editing) return s.editingAudioId ? {mode: 'parte', id: s.editingAudioId, obligatorio: true} : (s.pendingAudioId ? {mode: 'parte', id: s.pendingAudioId} : {mode: 'nuevo'});
  if (s.pendingAudioId && !s.replace) return {mode: 'parte', id: s.pendingAudioId};
  return {mode: 'nuevo'};
}
/* Cierra el detalle de una grabación cortada: la última parte queda con lo que llegó a guardarse. */
function anCloseDetail(detail, parts, lastCount, lastBytes){
  const out = {parts: (detail && Array.isArray(detail.parts) ? detail.parts : []).slice(0, parts).map(p => ({...p}))};
  const i = parts - 1;
  if (i >= 0 && out.parts[i] && !out.parts[i].complete) {
    if (lastCount > 0) out.parts[i] = {...out.parts[i], chunks: lastCount, bytes: lastBytes, interrumpida: true, complete: true};
    else out.parts.splice(i, 1);
  }
  return out;
}
/* Detalle recortado a las primeras «keep» partes (cancelar una edición que agregó partes). */
function anTruncateDetail(detail, keep){
  if (!anIsInt(keep) || keep < 1 || !detail || !Array.isArray(detail.parts) || keep > detail.parts.length) throw new Error('recorte inválido');
  return {parts: detail.parts.slice(0, keep).map(p => ({...p}))};
}
/* Recorta un audio: la ficha y el borrado de los fragmentos sobrantes van juntos, o ninguno. */
function anTruncate(db, meta, keep){
  if (!anValidMeta(meta) || meta.parts !== keep) return Promise.reject(new Error('ficha de audio inválida'));
  return anTx(db, ['meta', 'chunks'], 'readwrite', t => { t.objectStore('meta').put(meta); t.objectStore('chunks').delete(IDBKeyRange.bound(anChunkKey(meta.id, keep, 0), [meta.id, Infinity, Infinity])); });
}
/* Lee y descifra un audio entero, parte por parte. Comprueba que no falte ni sobre ningún fragmento. */
async function anReadAudio(db, kAudio, hid, id){
  const meta = await anGetMeta(db, id); if (!meta || !meta.key || !meta.sealed) throw new Error('audio no disponible');
  const cek = await anOpenCek(kAudio, hid, id, meta.key), detail = await anOpenDetail(kAudio, hid, id, meta.sealed), out = [];
  for (let part = 0; part < detail.parts.length; part++) {
    const p = detail.parts[part], blobs = await anPartChunks(db, id, part);
    if (blobs.length !== p.chunks) throw new Error('audio incompleto (parte ' + (part + 1) + ')');
    const pieces = [];
    for (let n = 0; n < blobs.length; n++) pieces.push(await anOpenChunk(cek, hid, id, part, n, blobs[n]));
    const size = pieces.reduce((t, x) => t + x.length, 0); if (size !== p.bytes) throw new Error('audio incompleto (parte ' + (part + 1) + ')');
    out.push({mime: p.mime, origin: p.origin, ms: p.ms, blob: new Blob(pieces, {type: p.mime})});
  }
  return out;
}
/*AUDIONOTA-END*/
/* ---------- P2 · Biblioteca unificada: modalidad SIN bóveda (ensayo, NO conectada a la captura) ----------
   Misma base AN_DB/meta/chunks e IDs que E2; los fragmentos NO se cifran.
   Una ficha «claro» se distingue de una ficha AES-GCM; nunca inferir la modalidad por falta de key.
   La integridad SHA-256 detecta deterioros accidentales, NO autentica contra alguien que modifica
   el audio y las huellas a la vez. Antes de activar este recorrido en la interfaz faltan copia
   versión 2 y restauración probada. Esta capa no migra ni borra el audio de la base anterior. */
/*P2-BIBLIOTECA-START*/
const AN_PLAIN_MODE = 'claro', AN_PLAIN_MAX_BYTES = 30 * 1024 * 1024;
/* ¿La ficha es de un audio guardado SIN cifrar? Solo si es estructuralmente válida, lo dice expresamente,
   trae su estructura plain.parts y no trae clave ni detalle cifrado.
   Cualquier otra ficha (también una dañada o ambigua) se trata como cifrada: así nunca se la da por «libre» de la protección. */
const anIsPlainMeta = m => anValidMeta(m) && m.mode === AN_PLAIN_MODE && m.key == null && m.sealed == null &&
  !!m.plain && typeof m.plain === 'object' && Array.isArray(m.plain.parts);
function anPlainValidMeta(m){
  return anValidMeta(m) && m.mode === AN_PLAIN_MODE && m.key == null && m.sealed == null &&
    m.plain && typeof m.plain === 'object' && Array.isArray(m.plain.parts) &&
    m.plain.parts.length === m.parts && m.parts >= 1 && m.parts <= 100000 &&
    m.plain.parts.every(p => p && (p.origin === 'grabado' || p.origin === 'cargado') &&
      typeof p.mime === 'string' && p.mime.length < 100 &&
      (p.name == null || (typeof p.name === 'string' && p.name.length <= 255)) &&
      anIsInt(p.chunks) && p.chunks > 0 && anIsInt(p.bytes) &&
      (p.ms === null || anIsInt(p.ms)) && p.complete === true &&
      Array.isArray(p.hashes) && p.hashes.length === p.chunks &&
      p.hashes.every(h => typeof h === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(h))) &&
    m.plain.parts.reduce((n,p) => n + p.bytes, 0) === m.bytes;
}
const anPlainHash = async blob => anB64(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));
async function anPlainMetaHealth(db, m, ignoreUnconfirmed = false){
  if (!m || !anPlainValidMeta(m) || m.state !== 'cerrado') return {ok:false, m, why:'ficha o escritura pendiente'};
  const id = m.id;
  const b = anChunkBounds(id);
  const keys = await anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').getAllKeys(IDBKeyRange.bound(b.lower,b.upper)));
  const expected = [];
  m.plain.parts.forEach((p,part) => { for(let n=0;n<p.chunks;n++) expected.push([id,part,n]); });
  const checkedKeys = ignoreUnconfirmed ? keys.filter(k => Array.isArray(k) && k[1] < m.parts) : keys;
  if (checkedKeys.length !== expected.length || checkedKeys.some((k,i) => !Array.isArray(k) || k[0] !== expected[i][0] || k[1] !== expected[i][1] || k[2] !== expected[i][2]))
    return {ok:false,m,why:'fragmentos faltantes o sobrantes'};
  let total = 0;
  for (let part=0;part<m.plain.parts.length;part++){
    const p = m.plain.parts[part]; let bytes = 0;
    for (let n=0;n<p.chunks;n++){
      const blob = await anGetChunk(db,id,part,n);
      if (!(blob instanceof Blob)) return {ok:false,m,why:'fragmento faltante'};
      bytes += blob.size;
      if (await anPlainHash(blob) !== p.hashes[n]) return {ok:false,m,why:'fragmento alterado'};
    }
    if (bytes !== p.bytes) return {ok:false,m,why:'tamaño'};
    total += bytes;
  }
  return {ok:total === m.bytes,m,why:total === m.bytes ? '' : 'tamaño'};
}
async function anPlainHealth(db, id){
  return anPlainMetaHealth(db, await anGetMeta(db, id));
}
/* Un archivo nuevo se confirma de una sola vez: ficha y todos sus fragmentos
   en la MISMA transacción. Un corte, cuota agotada o aborto no deja restos en claro
   ni una ficha "escribiendo". Conserva el identificador opcional para que quien
   llama pueda distinguir un fallo de una confirmación ya realizada. */
async function anPlainStageFile(db, file, ms, id = anNewId()){
  if (k2ReplaceMark()) throw new Error('No se puede guardar audio durante la restauración.');
  if (vault.state !== 'off') throw new Error('El audio en claro no se puede escribir con la bóveda abierta.');
  if (!(file instanceof Blob) || !anIsInt(file.size) || file.size < 1 || file.size > AN_PLAIN_MAX_BYTES) throw new Error('archivo fuera de límite');
  const plan = anFilePlan(file.size);
  if (!plan.length || !anIsInt(ms)) throw new Error('duración o archivo inválidos');
  const part = {mime:String(file.type || 'application/octet-stream').slice(0,99),origin:'cargado',
    name:String(file.name||'').slice(0,255),chunks:plan.length,bytes:file.size,ms,complete:true,hashes:[]};
  const pieces=[];
  for(const c of plan){
    if(k2ReplaceMark())throw new Error('Restauración iniciada durante el guardado; no se alteró la biblioteca.');
    const blob=file.slice(c.start,c.end);
    part.hashes.push(await anPlainHash(blob));
    pieces.push({n:c.n,blob});
  }
  if(k2ReplaceMark())throw new Error('No se puede guardar audio durante la restauración.');
  const closed={...anNewMeta(id,Date.now(),'cerrado'),mode:AN_PLAIN_MODE,parts:1,bytes:file.size,plain:{parts:[part]}};
  await anTx(db,['meta','chunks'],'readwrite',t=>{
    t.objectStore('meta').put(closed);
    for(const c of pieces)t.objectStore('chunks').put(c.blob,anChunkKey(id,0,c.n));
  });
  const health=await anPlainHealth(db,id);
  if(!health.ok)throw new Error('audio posiblemente guardado, pero no verificable; se conserva sin vincular');
  return id;
}
async function anPlainRead(db,id){
  const h=await anPlainHealth(db,id);
  if (!h.ok) throw new Error('audio no disponible o alterado (' + h.why + ')');
  const out=[];
  for(let part=0;part<h.m.plain.parts.length;part++){
    const p=h.m.plain.parts[part], pieces=[];
    for(let n=0;n<p.chunks;n++) pieces.push(await anGetChunk(db,id,part,n));
    out.push({mime:p.mime,origin:p.origin,ms:p.ms,blob:new Blob(pieces,{type:p.mime})});
  }
  return out;
}
/* Anexar un archivo sin cifrar: las partes anteriores solo se leen; si falla, se retiran
   únicamente fragmentos NUEVOS. Nunca se cambia una parte confirmada. */
async function anPlainAppendFile(db,id,file,ms){
  if (k2ReplaceMark()) throw new Error('No se puede ampliar audio durante la restauración.');
  if (vault.state !== 'off' || !(file instanceof Blob) || file.size < 1 || file.size > AN_PLAIN_MAX_BYTES || !anIsInt(ms))
    throw new Error('archivo o protección inválidos');
  const h=await anPlainHealth(db,id);
  if(!h.ok) throw new Error('audio anterior incompleto: no se alteró');
  const part=h.m.parts, plan=anFilePlan(file.size);
  const p={mime:String(file.type||'application/octet-stream').slice(0,99),origin:'cargado',
    name:String(file.name||'').slice(0,255),chunks:plan.length,bytes:file.size,ms,complete:true,hashes:[]};
  // Primero se preparan todas las huellas; no se modifica lo que ya estaba guardado.
  const pieces=[];
  for (const c of plan) {
    const blob=file.slice(c.start,c.end);
    p.hashes.push(await anPlainHash(blob));
    pieces.push({n:c.n,blob});
  }
  const next={...h.m,parts:part+1,bytes:h.m.bytes+file.size,plain:{parts:h.m.plain.parts.concat(p)}};
  if(k2ReplaceMark())throw new Error('Restauración iniciada durante el guardado; no se alteró el audio.');
  // Una sola transacción: ficha nueva y todos los fragmentos, o ninguno (corte/cuota).
  await anTx(db,['meta','chunks'],'readwrite',t=>{
    const chunks=t.objectStore('chunks');
    for(const c of pieces)chunks.put(c.blob,anChunkKey(id,part,c.n));
    t.objectStore('meta').put(next);
  });
  // Una lectura posterior puede LANZAR una excepción, no solo devolver ok:false.
  // Ambos casos requieren la misma reversión antes de anunciar un fallo.
  let checked=false;
  try { checked=(await anPlainHealth(db,id)).ok; } catch(e) {
    logDiag('Audio sin cifrar: falló la lectura de comprobación de la parte nueva ('+anErrName(e)+')');
  }
  if(!checked){
    try{await anTruncate(db,h.m,part);}
    catch(e){throw new Error('El archivo nuevo PODRÍA haber quedado guardado y no se pudo revertir. No borres nada: revisá el audio en Ajustes.');}
    throw new Error('No se incorporó el archivo: se revirtió la ampliación y se conservó el audio anterior.');
  }
  return id;
}
async function anRepairPlainOnOpen(){
  if(!anAudioReady() || anBusyN > 0 || recording || k2ReplaceMark())return;
  try{
    if(!globalThis.dictaVozAndroidStore?.audio && indexedDB.databases && !(await indexedDB.databases()).some(d=>d.name===AN_DB))return;
    if(!(await anLockOk()) || vault.readOnly)return;
    const db=await anDb(), metas=await anListMeta(db);
    let recovered=0, restored=0, untouched=0, discarded=0;
    const linked=new Set([convAudioId,...(convStore.data?.entries||[]).map(e=>e.audioId)].filter(Boolean));
    for(const m of metas){
      if(!anIsPlainMeta(m))continue;
      // Versiones beta anteriores podían cortar una carga de archivo después
      // de escribir la ficha "escribiendo". No existe un audio confirmado ahí:
      // solo descartarla si NO pertenece a una nota ni a un borrador.
      if(m.state==='escribiendo'){
        if(linked.has(m.id)){untouched++;continue;}
        await anDelete(db,m.id);discarded++;continue;
      }
      // Un archivo agregado por una versión beta anterior pudo dejar fragmentos
      // nuevos sin confirmar y la ficha anterior intacta. Revisar el prefijo
      // completo antes de limpiar únicamente esas partes sobrantes.
      if(m.state==='cerrado' && anPlainValidMeta(m)){
        const prefix=await anPlainMetaHealth(db,m,true);
        if(prefix.ok && !(await anPlainMetaHealth(db,m)).ok){
          await anDeletePartsFrom(db,m.id,m.parts);restored++;
        }
        continue;
      }
      if(m.state!=='grabando')continue;
      if(!m.plain || !Array.isArray(m.plain.parts) || m.parts!==m.plain.parts.length || m.parts<1){
        untouched++;continue;
      }
      const prev=m.plain.parts.slice(0,-1), last=m.plain.parts[m.parts-1];
      // Intentar recuperar TODOS los fragmentos recibidos, con duración desconocida.
      if(last && last.chunks>0){
        const fixed={...last,complete:true,ms:null,incompleta:true,interrumpida:true};
        const parts=prev.concat(fixed);
        const candidate={...m,state:'cerrado',bytes:parts.reduce((n,p)=>n+p.bytes,0),plain:{parts}};
        if((await anPlainMetaHealth(db,candidate)).ok){
          await anPutMeta(db,candidate);recovered++;continue;
        }
      }
      // Si la parte nueva se dañó, solo se descarta esa parte SI las anteriores
      // pasaron una comprobación completa. Si no, no se toca ningún dato.
      if(prev.length){
        const candidate={...m,state:'cerrado',parts:prev.length,
          bytes:prev.reduce((n,p)=>n+p.bytes,0),plain:{parts:prev}};
        if((await anPlainMetaHealth(db,candidate,true)).ok){
          await anTruncate(db,candidate,prev.length);restored++;continue;
        }
      }
      untouched++;
    }
    if(discarded)flash('Se limpiaron '+discarded+' archivos de audio sin cifrar que habían quedado a medio cargar.');
    if(recovered)flash('Se recuperó audio sin cifrar de una grabación interrumpida ('+recovered+'). Revisá la duración: pudo quedar incompleta.');
    if(restored)flash('Se conservaron las partes anteriores de '+restored+' audio(s) sin cifrar; la parte interrumpida no pudo recuperarse.');
    if(untouched)flash('Hay '+untouched+' audio(s) sin cifrar interrumpidos que no se pudieron revisar. Se conservaron intactos.');
  }catch(e){logDiag('Revisión de audio sin cifrar interrumpida; nada se borró automáticamente ('+anErrName(e)+')');}
}
/*P2-BIBLIOTECA-END*/


/* ---------- E3: reproducción a pedido y espacio ---------- */
let e3Current = null, e3Epoch = 0, e3PanelEpoch = 0, e3PersistAsked = false;
const E3_PAUSE_MS = 60000;
/* App Android: servicio en primer plano mientras hay un audio sonando o en pausa. */
const e3Active = () => !!e3Current;
let e3ServiceOn = false;
function e3Service(on, isPaused = false){
  const cap = globalThis.Capacitor, plugin = cap?.isNativePlatform?.() && cap.Plugins?.DictaVozPlayback;
  if (!plugin || (!on && !e3ServiceOn)) return;
  e3ServiceOn = on;
  Promise.resolve(on ? plugin.start({paused: isPaused}) : plugin.stop())
    .catch(() => logDiag('No se pudo ' + (on ? 'activar' : 'detener') + ' el servicio de reproducción en segundo plano.'));
}
/* Sigue el estado real del reproductor: también cubre las pausas que no salen de un botón (llamada, otra app, notificación). */
function e3Watch(s){
  s.audio.onplaying = () => {
    if (!e3Alive(s)) return;
    clearTimeout(s.timer);
    s.button.textContent = 'Pausar'; s.button.setAttribute('aria-label', 'Pausar audio de esta nota');
    e3Service(true);
  };
  s.audio.onpause = () => {
    // Al cambiar de parte o al terminar también se emite «pause»: esas no son pausas.
    if (!e3Alive(s) || s.loading || s.audio.ended || !s.audio.paused) return;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => { if (e3Alive(s)) { e3Stop(); s.status.textContent = 'Audio liberado tras la pausa. Tocá Reproducir para volver a escucharlo.'; } }, E3_PAUSE_MS);
    s.button.textContent = 'Reanudar'; s.button.setAttribute('aria-label', 'Reanudar audio de esta nota');
    e3Service(true, true);
  };
}
/* Órdenes de la notificación y aviso de auriculares desconectados. */
function e3Remote(order){
  const s = e3Current;
  if (!s) return e3Service(false);
  if (order === 'stop') return e3Stop();
  if (s.loading) return;
  if (!s.audio.paused) s.audio.pause();
  else if (order === 'toggle') s.audio.play().catch(() => {});
}
window.addEventListener('dictavozPlaybackToggle', () => e3Remote('toggle'));
window.addEventListener('dictavozPlaybackPause', () => e3Remote('pause'));
window.addEventListener('dictavozPlaybackStop', () => e3Remote('stop'));
function e3Stop(){
  e3Epoch++;
  const s = e3Current; e3Current = null;
  if (!s) return;
  e3Service(false);
  // Si la bóveda esperaba a que terminara el audio para bloquearse, ya puede hacerlo.
  if (typeof vaultTryLock === 'function') setTimeout(vaultTryLock, 0);
  clearTimeout(s.timer);
  s.root.classList.remove('playing');
  s.audio.onended = s.audio.onerror = s.audio.ontimeupdate = s.audio.onplaying = s.audio.onpause = null;
  if (s.range) { s.range.onchange = null; s.range.disabled = true; s.range.value = '0'; }
  s.audio.pause(); s.audio.removeAttribute('src'); s.audio.load();
  if (s.url) URL.revokeObjectURL(s.url);
  s.url = null; s.cek = null; s.detail = null; s.button.disabled = false;
  s.button.textContent = 'Reproducir'; s.button.setAttribute('aria-label', 'Reproducir audio de esta nota');
}
function e3Alive(s){ return e3Current === s && s.epoch === e3Epoch && s.root.isConnected && (s.plain === false ? anUsable() : anAudioReady()); }
function e3Time(ms){ return Number.isFinite(ms) ? fmtClock(Math.max(0, ms)) : 'Duración no disponible'; }
function e3Failure(s, msg){
  if (!e3Alive(s)) return;
  e3Stop(); s.status.textContent = msg;
}
async function e3Part(s, part, seconds = 0){
  if (!e3Alive(s)) return;
  s.audio.pause(); s.audio.removeAttribute('src'); s.audio.load();
  if (s.url) URL.revokeObjectURL(s.url); s.url = null;
  s.part = part; s.loading = true; s.button.disabled = true;
  const request = ++s.request, p = s.detail.parts[part], pieces = [];
  let bytes = 0;
  try {
    for (let n = 0; n < p.chunks; n++) {
      const chunk = await anGetChunk(s.db, s.id, part, n);
      if (!e3Alive(s) || request !== s.request) return;
      if (s.plain) {
        if (!(chunk instanceof Blob) || await anPlainHash(chunk) !== p.hashes[n]) throw new Error('fragmento sin cifrar alterado');
        if (!e3Alive(s) || request !== s.request) return;
        bytes += chunk.size; pieces.push(chunk);
      } else {
        const plain = await anOpenChunk(s.cek, s.hid, s.id, part, n, chunk);
        if (!e3Alive(s) || request !== s.request) { plain.fill(0); return; }
        bytes += plain.length; pieces.push(new Blob([plain])); plain.fill(0);
      }
    }
    if (bytes !== p.bytes) throw new Error('audio incompleto');
    if (!e3Alive(s) || request !== s.request) return;
    s.url = URL.createObjectURL(new Blob(pieces, {type: p.mime}));
    s.audio.src = s.url;
    if (seconds) {
      if (s.audio.readyState < 1) {
        await new Promise(res => {
          const done = () => { s.audio.removeEventListener('loadedmetadata', done); s.audio.removeEventListener('error', done); clearTimeout(t); res(); };
          const t = setTimeout(done, 1500);
          s.audio.addEventListener('loadedmetadata', done, {once: true});
          s.audio.addEventListener('error', done, {once: true});
        });
        if (!e3Alive(s) || request !== s.request) return;
      }
      try { s.audio.currentTime = seconds; } catch (e) {}
    }
    s.loading = false; s.button.disabled = false;
    s.status.textContent = 'Parte ' + (part + 1) + ' de ' + s.detail.parts.length +
      (anIsIncomplete(s.detail) ? ' · Grabación incompleta o interrumpida' : '');
    await s.audio.play();
    if (!e3Alive(s) || request !== s.request) return;
    s.button.textContent = 'Pausar'; s.button.setAttribute('aria-label', 'Pausar audio de esta nota');
  } catch (e) {
    if (e && e.name === 'AbortError') return; /* el usuario pausó o cambió de parte mientras arrancaba: no es un fallo */
    if (e3Alive(s) && request === s.request) e3Failure(s, 'No se pudo reproducir el audio. Puede estar dañado o tener un formato no compatible. Se conserva sin cambios.');
  } finally { pieces.length = 0; }
}
async function e3Play(root, entry, button, range, status, clock){
  if (e3Current && e3Current.root === root) {
    const s = e3Current; if (s.loading) return;
    clearTimeout(s.timer);
    if (!s.audio.paused) {
      s.audio.pause(); button.textContent = 'Reanudar'; button.setAttribute('aria-label', 'Reanudar audio de esta nota');
      s.timer = setTimeout(() => { if (e3Alive(s)) { e3Stop(); status.textContent = 'Audio liberado tras la pausa. Tocá Reproducir para volver a escucharlo.'; } }, E3_PAUSE_MS);
    } else {
      try { await s.audio.play(); if (e3Alive(s)) { button.textContent = 'Pausar'; button.setAttribute('aria-label', 'Pausar audio de esta nota'); } }
      catch (e) { if (e && e.name === 'AbortError') return; e3Failure(s, 'No se pudo reanudar. Tocá Reproducir para intentar otra vez.'); }
    }
    return;
  }
  e3Stop();
  if (!anAudioReady()) { status.textContent = 'Desbloqueá la protección para escuchar el audio.'; return; }
  if (convAudioWork() || copiaBusyN) { status.textContent = 'Esperá a que termine la grabación, el guardado o la copia.'; return; }
  const s = e3Current = {root, id: entry.audioId, button, range, status, clock, epoch: e3Epoch, audio: new Audio(), url: null,
    hid: vault.header && vault.header.id, plain:null, part: 0, request: 0, loading: true, timer: null};
  e3Watch(s);
  root.classList.add('playing');
  button.disabled = true; status.textContent = 'Preparando audio…';
  try {
    if (!(await anStoredCount())) throw new Error('no existe');
    s.db = await anDb();
    const meta = await anGetMeta(s.db, s.id);
    if (!e3Alive(s)) return;
    if (!meta) { e3Failure(s, 'Audio no disponible. El texto se conserva. Podés quitar la referencia desde ⋯.'); return; }
    if (anIsPlainMeta(meta)) {
      const h = await anPlainHealth(s.db, s.id);
      if (!h.ok) throw new Error('audio sin cifrar incompleto');
      s.plain = true; s.detail = h.m.plain;
    } else {
      if (!anUsable()) { e3Stop(); status.textContent = 'Desbloqueá la protección para escuchar este audio cifrado.'; return; }
      if (!anValidMeta(meta) || meta.state !== 'cerrado') throw new Error('ficha');
      s.plain = false;
      s.detail = await anOpenDetail(vault.audioKey, s.hid, s.id, meta.sealed);
      if (!e3Alive(s)) return;
      if (!s.detail.parts.length || s.detail.parts.length !== meta.parts) throw new Error('partes');
      const cek = await anOpenCek(vault.audioKey, s.hid, s.id, meta.key);
      if (!e3Alive(s)) return; s.cek = cek;
    }
    const total = anTotalMs(s.detail); s.total = total;
    range.disabled = total === null || total <= 0; range.max = total === null ? 0 : total / 1000; range.value = 0;
    clock.textContent = '0:00 / ' + e3Time(total);
    s.audio.ontimeupdate = () => {
      if (!e3Alive(s)) return;
      const before = s.detail.parts.slice(0, s.part).reduce((t, p) => t + (p.ms || 0), 0);
      const ms = before + s.audio.currentTime * 1000;
      if (s.total !== null) range.value = ms / 1000;
      clock.textContent = e3Time(ms) + ' / ' + e3Time(s.total);
    };
    s.audio.onerror = () => e3Failure(s, 'El navegador no pudo reproducir este formato. El audio se conserva sin cambios.');
    s.audio.onended = () => {
      if (!e3Alive(s)) return;
      if (s.part + 1 < s.detail.parts.length) void e3Part(s, s.part + 1);
      else { e3Stop(); status.textContent = 'Reproducción terminada.'; range.value = 0; }
    };
    range.onchange = () => {
      if (!e3Alive(s) || s.total === null || s.loading) return;
      clearTimeout(s.timer);
      let ms = Math.min(Number(range.value) * 1000, Math.max(0, s.total - 1)), part = 0;
      while (part < s.detail.parts.length - 1 && ms >= s.detail.parts[part].ms) ms -= s.detail.parts[part++].ms;
      if (part !== s.part) void e3Part(s, part, ms / 1000);
      else { s.audio.currentTime = ms / 1000; if (s.audio.paused) s.timer = setTimeout(() => { if (e3Alive(s)) e3Stop(); }, E3_PAUSE_MS); }
    };
    await e3Part(s, 0);
  } catch (e) { e3Failure(s, 'Audio no disponible o dañado. Se conserva sin cambios; el texto sigue disponible.'); }
}
function e3Player(entry){
  const root = document.createElement('div'); root.className = 'note-audio';
  const button = convButton('Reproducir', () => void e3Play(root, entry, button, range, status, clock));
  button.setAttribute('aria-label', 'Reproducir audio de esta nota');
  const range = document.createElement('input'); range.type = 'range'; range.min = '0'; range.max = '0'; range.step = '0.1'; range.value = '0'; range.disabled = true;
  range.setAttribute('aria-label', 'Posición del audio');
  const clock = document.createElement('span'); clock.className = 'note-audio-time'; clock.textContent = e3Time(entry.durationMs);
  const status = document.createElement('small'); status.className = 'note-audio-status'; status.setAttribute('role', 'status');
  status.textContent = '';
  const privacy = document.createElement('small');
  privacy.className = 'note-audio-privacy';
  privacy.style.gridColumn = '1 / -1';
  privacy.textContent = 'La voz original no está anonimizada.';
  root.append(button, range, clock, privacy, status); return root;
}
function e3Used(id){ return convAudioId === id || !!(convStore.data && convAudioInUse(convStore.data, id)); }
async function e3Write(next){
  const before = convStore.data, raw = vaultStore.getItem(CONV_KEY), w = convStore.save(next);
  if (!w.ok) throw new Error(w.error);
  await vault.flush();
  if (!vault.saved(CONV_KEY)) { convStore.revert(before, raw); throw new Error('No se pudo confirmar el guardado. No se borró ningún audio.'); }
}
async function e3Remove(entryId, audioId){
  if(k2ReplaceMark())return flash('Terminá la restauración antes de cambiar audios.');
  if (!anAudioReady() || convAudioWork() || copiaBusyN || !(await anLockOk())) return flash('No se puede cambiar el audio ahora. Terminá las tareas pendientes y usá la pestaña con permiso para guardar.');
  if (convAudioWork() || copiaBusyN) return;
  if (convAudioId === audioId || (entryId && convEditingId === entryId)) return flash('Primero guardá o cancelá la edición de esta nota.');
  if (!entryId && e3Used(audioId)) return flash('El audio ya está unido a una nota o borrador; se conserva.');
  if (entryId && (!convEntry(entryId) || convEntry(entryId).audioId !== audioId)) return;
  try {
    const m=await anGetMeta(await anDb(),audioId);
    if (!m || !anValidMeta(m)) return flash('No se pudo comprobar el audio. No se borró nada.');
    if (!anIsPlainMeta(m) && !anUsable()) return flash('Desbloqueá la protección antes de quitar este audio cifrado.');
  } catch (e) { return flash('No se pudo comprobar el audio. No se borró nada.'); }
  if (!confirm(entryId ? '¿Quitar el audio de esta nota? El texto queda guardado. Si ninguna otra nota lo usa, el audio se borra. No se puede deshacer.' : '¿Borrar este audio sin nota? No se puede deshacer.')) return;
  convSaving = true; e3Stop();
  try {
    if (entryId) await e3Write(convSetAudio(convStore.data, entryId, null, null, null));
    if (!e3Used(audioId) && !(await anDeleteAudio(audioId))) throw new Error('El texto quedó guardado, pero no se pudo borrar el audio. Sigue disponible en Ajustes.');
    flash(entryId ? 'Se quitó el audio de la nota. El texto no cambió.' : 'Audio borrado.');
  } catch (e) { flash(e.message); }
  finally { convSaving = false; renderConv(); void e3RefreshSpace(); }
}
async function e3Recover(id){
  if(k2ReplaceMark())return flash('Terminá la restauración antes de recuperar audios.');
  if (!anAudioReady() || convAudioWork() || copiaBusyN || !(await anLockOk())) return flash('No se puede recuperar el audio ahora. Terminá las tareas pendientes y usá la pestaña con permiso para guardar.');
  if (convAudioWork() || copiaBusyN || e3Used(id)) return;
  // Recuperar nunca descarta un mensaje que el usuario todavía no confirmó.
  if ($('text').value.trim() || convAudioId || convEditingId || $('title').value.trim() || tags.length)
    return flash('Primero guardá o descartá el borrador actual. No se reemplazó nada.');
  convSaving = true;
  try {
    const db = await anDb(), h = await anVerifyLinkedAudio(db, id);
    if (!h.ok) throw new Error('El audio está dañado o todavía no terminó de guardarse. Se conserva sin cambios.');
    if (e3Used(id)) return;
    convClearComposer(); convOpenId = null; convComposeNew = true; convStartPending(true);
    convAudioId = id; convAudioMs = anTotalMs(h.detail); convRecordedAt = h.m.createdAt;
    const saved = await saveDraft();
    document.querySelector('[data-delta-view="transcripcion"]').click(); renderConv();
    flash(saved
      ? 'Audio recuperado como borrador. Agregá texto si querés y tocá Guardar solo audio para confirmar. Podrás reproducirlo desde la nota guardada.'
      : 'El audio está disponible como borrador, pero no se pudo confirmar el guardado del borrador. No cierres la app sin resolverlo.');
  } catch (e) { flash(e.message); }
  finally { convSaving = false; void e3RefreshSpace(); }
}

async function e3RequestPersist(){
  const native = globalThis.dictaVozAndroidStore;
  if (native) { $('e3Persist').hidden = true; $('e3Persistence').textContent = 'Espacio privado de DictaVoz. Borrar los datos de la app o desinstalarla elimina tus notas y audios.'; return; }
  if (!navigator.storage || !navigator.storage.persist) { $('e3Persistence').textContent = 'Este navegador no permite solicitar protección contra la limpieza automática.'; return; }
  try { const yes = await navigator.storage.persist(); $('e3Persistence').textContent = 'Protegido contra la limpieza automática: ' + (yes ? 'Sí.' : 'No. Creá una copia cifrada como respaldo.'); }
  catch (e) { $('e3Persistence').textContent = 'No se pudo solicitar la protección. Creá una copia cifrada como respaldo.'; }
}
function e3AfterAudioSaved(){
  if (!e3PersistAsked) { e3PersistAsked = true; void e3RequestPersist(); }
}
async function e3RefreshSpace(){
  const epoch = ++e3PanelEpoch, valid = () => epoch === e3PanelEpoch && (vault.state === 'open' || vault.state === 'off');
  if (!valid()) return;
  const list = $('e3AudioList'); list.textContent = ''; $('e3SpaceMsg').textContent = 'Consultando espacio…';
  try {
    // Cifrados y sin cifrar se cuentan y se muestran por separado: nunca se presenta un audio sin cifrar como protegido.
    const kinds = await anStoredKinds(), metas = kinds ? kinds.metas : [];
    const cifrados = metas.filter(m => !anIsPlainMeta(m)), claros = metas.filter(anIsPlainMeta);
    const storage = navigator.storage, native = globalThis.dictaVozAndroidStore;
    let estimate = null, persisted = null;
    try { estimate = native ? {quota: await native.freeBytes(), usage: 0} : storage && storage.estimate ? await storage.estimate() : null; } catch (e) {}
    try { persisted = !native && storage && storage.persisted ? await storage.persisted() : null; } catch (e) {}
    if (!valid()) return;
    const sum = list => list.reduce((t, m) => t + (m && Number.isFinite(m.bytes) ? m.bytes : 0), 0);
    const free = estimate && Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage) ? Math.max(0, estimate.quota - estimate.usage) : null;
    $('e3SpaceMsg').textContent = (kinds === null ? 'No se pudieron consultar los audios.' : cifrados.length + ' audio(s) cifrado(s) · ' + mb(sum(cifrados)) +
      (claros.length ? ' · ' + claros.length + ' audio(s) SIN CIFRAR (no protegidos) · ' + mb(sum(claros)) : '')) +
      (free === null ? ' · Espacio libre no disponible.' : (native ? ' · Espacio libre estimado del dispositivo: ' : ' · Espacio libre estimado del sitio: ') + mb(free) + (free < 50 * 1024 * 1024 ? ' · Queda poco espacio. Creá una copia y revisá tus audios.' : ''));
    $('e3Persist').hidden = !!native;
    $('e3Persistence').textContent = native ? 'Espacio privado de DictaVoz. Borrar los datos de la app o desinstalarla elimina tus notas y audios.' : 'Protegido contra la limpieza automática: ' + (persisted === null ? 'no disponible.' : persisted ? 'Sí.' : 'No. Creá una copia cifrada como respaldo.');
    let textBytes = vault.records.bytes(); for (let i = 0; i < vaultDisk.length; i++) { const key = vaultDisk.key(i); if (key && key.startsWith('notasvoz.') && !vault.records.owns(key)) textBytes += 2 * (key.length + (vaultDisk.getItem(key) || '').length); }
    $('e3TextSpace').textContent = 'Texto, ajustes y registros: aproximadamente ' + mb(textBytes) + (native ? '. El texto no usa el cupo del navegador.' : '. El cupo de texto depende del navegador; no se mide escribiendo datos de prueba.' +
      (textBytes >= 4 * 1024 * 1024 ? ' Uso alto: se acerca a la referencia habitual de 5 MB. Creá una copia.' : textBytes >= 2.5 * 1024 * 1024 ? ' Supera la mitad de la referencia habitual de 5 MB.' : ''));
    const order = (a, b) => $('e3Sort').value === 'size' ? (b.bytes || 0) - (a.bytes || 0) : (b.createdAt || 0) - (a.createdAt || 0);
    if (anUsable()) {
      const sorted = cifrados.slice().sort(order);
      for (const m of sorted) {
        const row = document.createElement('div'); row.className = 'e3-audio-row';
        const entries = convStore.data ? convStore.data.entries.filter(e => e.audioId === m.id) : [];
        const pending = convAudioId === m.id, orphan = !entries.length && !pending;
        const info = document.createElement('p'); info.textContent = (orphan ? 'Audio sin nota' : pending ? 'Audio en edición' : 'Audio de ' + entries.length + ' nota(s)') + ' · ' + fmt(m.createdAt) + ' · ' + mb(m.bytes) + (anDamaged.has(m.id) ? ' · Dañado: conservado sin cambios' : '');
        row.append(info);
        const actions = document.createElement('div'); actions.className = 'row';
        if (orphan) actions.append(convButton('Preparar nota', () => void e3Recover(m.id)), convButton('Borrar audio', () => void e3Remove(null, m.id), 'ghost danger'));
        else if (entries.length) actions.append(convButton('Ver nota', () => { document.querySelector('[data-delta-view="transcripcion"]').click(); convOpen(entries[0].conversationId); }));
        row.append(actions); list.append(row);
      }
      if (!sorted.length) list.append('Todavía no hay audios cifrados guardados.');
    } else list.append(cifrados.length ? 'Hay audios cifrados: desbloqueá la protección para verlos.' : 'Todavía no hay audios cifrados guardados.');
    for (const m of claros.slice().sort(order)) {
      const row = document.createElement('div'); row.className = 'e3-audio-row'; row.dataset.modo = 'claro';
      const entries = convStore.data ? convStore.data.entries.filter(e => e.audioId === m.id) : [];
      const pending = convAudioId === m.id, orphan = !entries.length && !pending;
      const info = document.createElement('p');
      info.textContent = (orphan ? 'Audio sin nota' : pending ? 'Audio en edición' : 'Audio de ' + entries.length + ' nota(s)') +
        ' · SIN CIFRAR · ' + (m.state === 'cerrado' ? '' : 'a medio guardar · ') + fmt(m.createdAt) + ' · ' + mb(m.bytes || 0);
      row.append(info);
      const actions = document.createElement('div'); actions.className = 'row';
      if(orphan && anAudioReady()){
        if(m.state === 'cerrado')actions.append(convButton('Preparar nota',()=>void e3Recover(m.id)));
        actions.append(convButton('Borrar audio',()=>void e3Remove(null,m.id),'ghost danger'));
      }else if(entries.length)actions.append(convButton('Ver nota',()=>{document.querySelector('[data-delta-view="transcripcion"]').click();convOpen(entries[0].conversationId);}));
      row.append(actions); list.append(row);
    }
  } catch (e) { if (valid()) $('e3SpaceMsg').textContent = 'No se pudo consultar el almacenamiento. No se cambió ningún dato.'; }
}
$('e3Refresh').onclick = () => void e3RefreshSpace();
$('e3Sort').onchange = () => void e3RefreshSpace();
$('e3Persist').onclick = () => void e3RequestPersist();
new MutationObserver(() => {
  if (document.body.dataset.view !== 'transcripcion') e3Stop();
  if (document.body.dataset.view === 'ajustes') void e3RefreshSpace();
}).observe(document.body, {attributes: true, attributeFilter: ['data-view']});
window.addEventListener('pagehide', e3Stop);
/* ---------- Fin E3 ---------- */


/* ---------- Audio por nota en uso (E2) ----------
   Solo con la protección abierta y «Conservar audio» encendido. Con la protección apagada,
   «Conservar audio» sigue usando la base histórica, como antes (D2). El reproductor (E3) está en el bloque «E3» más arriba. */
let anDbP = null, anBusyN = 0;
const anUsable = () => vault.state === 'open' && !!vault.audioKey && !!vault.header;
const anAudioReady = () => anUsable() || vault.state === 'off'; // Conservar audio no depende de contraseña
async function anVerifyLinkedAudio(db,id){
  const meta = await anGetMeta(db,id);
  if (anIsPlainMeta(meta)) {
    const h = await anPlainHealth(db,id);
    return {ok:h.ok, why:h.why, m:h.m, detail:h.m && h.m.plain, plain:true};
  }
  if (!anUsable()) return {ok:false,why:'protección bloqueada',m:meta};
  return anAudioHealth(db,vault.audioKey,vault.header.id,id);
}

function anDb(){
  if (!anDbP) {
    const p = anDbP = anOpen().then(db => {
      db.onclose = () => { if (anDbP === p) anDbP = null; };
      db.onversionchange = () => { try { db.close(); } catch (e) {} if (anDbP === p) anDbP = null; };
      return db;
    });
    p.catch(() => { if (anDbP === p) anDbP = null; });
  }
  return anDbP;
}
/* Candado de una sola pestaña: es el mismo de toda la app (vaultTakeTabLock). En la otra pestaña no se escriben audios. */
let anLockWarned = false;
async function anLockOk(){
  if (k2ReplaceMark()) { flash('Esperá a que termine la restauración antes de guardar o modificar audios.'); return false; }
  const ok = await vaultTakeTabLock();
  if (k2ReplaceMark()) return false;
  if (!ok && !anLockWarned) { anLockWarned = true; flash('DictaVoz está abierta en otra pestaña: en esta no se guardan audios. Cerrá la otra y recargá.'); }
  return ok;
}
function anTargetNow(){
  const e = convEditingId && convEntry(convEditingId);
  return anPickTarget({editing: !!e, editingAudioId: e ? e.audioId : null, pendingAudioId: convAudioId, replace: $('replace').checked});
}
const anErrName = e => (e && e.name) || (typeof e === 'string' ? e : 'Error de almacenamiento');
/* Cuando el audio quedó guardado: se anota en el borrador para unirlo a la nota al tocar Guardar.
   Solo si el editor sigue en la misma nota en la que empezó (convCtx): si no, queda «sin nota» (D8) y no se cruza. */
function anLinkPending(job, id, ms){
  if (job.ctx !== convCtx) {
    logDiag('Audio cifrado: terminó de guardarse después de cambiar de nota; queda sin nota.');
    if (!job.unlinkedWarned) { job.unlinkedWarned = true; flash('El audio terminó de guardarse cuando ya estabas en otra nota: quedó guardado aparte, sin unirse a ninguna.'); }
    return false;
  }
  if (job.baseParts != null && convAudioBase === null && convEditingId) convAudioBase = job.baseParts;
  e3AfterAudioSaved();
  convAudioId = id; convAudioMs = ms; saveDraft(); refreshConvEditor(); return true;
}
/* Revisión completa de un audio ANTES de ampliarlo o recortarlo (segunda revisión de E2):
   1) la ficha, la clave y el detalle se abren; 2) las claves guardadas son exactamente (parte, n) sin huecos, sobrantes ni cambios de lugar
   (solo se leen las claves, no los datos); 3) cada fragmento se descifra, lo que comprueba su etiqueta (no está alterado) y su lugar (el AAD
   incluye parte y posición), y los bytes suman lo que dice el detalle. Un fragmento a la vez en memoria.
   Costo: lee y descifra el audio entero, O(tamaño), una vez por cada vez que se va a ampliar o recortar; no se hace al reproducir ni al guardar la nota.
   Se mide con logDiag. Devuelve {ok, m, detail, cek} o {ok: false, m, why}. Nunca escribe. */
async function anAudioHealth(db, kAudio, hid, id){
  const t0 = (globalThis.performance || Date).now();
  const m = await anGetMeta(db, id);
  if (!m) return {ok: false, m: null, why: 'no existe'};
  if (anIsPlainMeta(m)) return {ok: false, m, why: 'sin cifrar'};   // P2: no es un audio de la protección; no se amplía, recorta ni recupera por acá
  if (!anValidMeta(m) || m.state !== 'cerrado' || !m.key || !m.sealed) return {ok: false, m, why: 'ficha'};
  let cek, detail;
  try { cek = await anOpenCek(kAudio, hid, id, m.key); detail = await anOpenDetail(kAudio, hid, id, m.sealed); }
  catch (e) { return {ok: false, m, why: 'clave o detalle'}; }
  if (detail.parts.length !== m.parts) return {ok: false, m, why: 'partes'};
  const b = anChunkBounds(id);
  const keys = await anTx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').getAllKeys(IDBKeyRange.bound(b.lower, b.upper)));
  const expected = []; detail.parts.forEach((p, i) => { for (let n = 0; n < p.chunks; n++) expected.push([id, i, n]); });
  // Los fragmentos de partes que nunca se confirmaron (parte >= m.parts) los limpia la revisión al abrir; acá no cuentan como daño.
  const mine = keys.filter(k => Array.isArray(k) && k[1] < m.parts);
  if (mine.length !== expected.length || mine.some((k, i) => k[0] !== expected[i][0] || k[1] !== expected[i][1] || k[2] !== expected[i][2])) return {ok: false, m, why: 'fragmentos faltantes o fuera de lugar'};
  let total = 0;
  for (let i = 0; i < detail.parts.length; i++) {
    let bytes = 0;
    for (let n = 0; n < detail.parts[i].chunks; n++) {
      let plain;
      try { plain = await anOpenChunk(cek, hid, id, i, n, await anGetChunk(db, id, i, n)); } catch (e) { return {ok: false, m, why: 'fragmento alterado'}; }
      bytes += plain.length; total += plain.length; plain.fill(0);
    }
    if (bytes !== detail.parts[i].bytes) return {ok: false, m, why: 'tamaño'};
  }
  try { logDiag('Audio cifrado: revisión completa de ' + total + ' bytes en ' + Math.round((globalThis.performance || Date).now() - t0) + ' ms'); } catch (e) {}
  return {ok: true, m, detail, cek};
}
/* Prepara la parte nueva de un audio que ya existe. Si el audio está dañado, incompleto o no se puede abrir, no lo toca. */
async function anOpenForPart(db, kAudio, hid, target){
  if (anDamaged.has(target.id)) return null;
  const h = await anAudioHealth(db, kAudio, hid, target.id);
  if (!h.ok) { if (h.m) { anDamaged.add(target.id); logDiag('Audio cifrado: no se amplía un audio con problemas (' + h.why + '); se conserva sin cambios.'); } return null; }
  return {m: h.m, old: h.detail, cek: h.cek};
}
const AN_DAMAGED_MSG = 'El audio de esta nota está dañado o incompleto: se conserva como está, sin cambios. Lo nuevo no se guarda como audio (el texto sí).';

function anBeginRecording(mime){
  anBusyN++;
  const r = {id: null, part: 0, saved: 0, bytes: 0, base: null, detail: null, cek: null, failed: false, warned: false, mime, hid: vault.header.id, kAudio: vault.audioKey,
    ctx: convCtx, baseParts: null};
  const target = anTargetNow();
  r.q = (async () => {
    if (k2ReplaceMark() || !(await anLockOk())) { r.failed = true; r.warned = true; return; }
    const db = r.db = await anDb();
    if (k2ReplaceMark()) {r.failed=true;r.warned=true;return;}
    const part = {mime: String(mime || 'audio/webm').slice(0, 99), chunks: 0, bytes: 0, ms: null, origin: 'grabado', complete: false};
    if (target.mode === 'parte') {
      const current=await anGetMeta(db,target.id);
      if(anIsPlainMeta(current)){
        r.failed=true;r.warned=true;
        flash('Esta nota conserva audio SIN CIFRAR. Con la protección abierta no se puede ampliarlo como si estuviera cifrado. El audio anterior se conserva intacto; no se marcó dañado.');
        return;
      }
      const o = await anOpenForPart(db, r.kAudio, r.hid, target);
      if (o) {
        r.id = o.m.id; r.part = o.m.parts; r.cek = o.cek;
        if (target.obligatorio) r.baseParts = o.m.parts;
        r.detail = {parts: o.old.parts.concat(part)};
        r.base = {...anSetState(o.m, 'grabando'), parts: o.m.parts + 1, sealed: await anSealDetail(r.kAudio, r.hid, o.m.id, r.detail)};
        return;
      }
      // El audio de una nota guardada nunca se reemplaza por otro: se conserva y esta grabación queda sin audio.
      if (target.obligatorio) { r.failed = true; r.warned = true; logDiag('Audio: el audio de la nota no se pudo ampliar; se conserva sin cambios.'); flash(AN_DAMAGED_MSG); return; }
      logDiag('Audio: el audio pendiente no se pudo ampliar; se guarda uno nuevo.');
    }
    r.id = anNewId(); const k = await anNewCek(r.kAudio, r.hid, r.id); r.cek = k.cek;
    r.detail = {parts: [part]};
    r.base = {...anNewMeta(r.id, Date.now(), 'grabando'), parts: 1, key: k.box, sealed: await anSealDetail(r.kAudio, r.hid, r.id, r.detail)};
  })().catch(e => anRecErr(r, e));
  return r;
}
function anRecErr(r, e){
  r.failed = true;
  logDiag('Audio cifrado: error técnico de guardado (' + anErrName(e) + ')');
  if (r.warned) return; r.warned = true;
  flash(r.saved > 0
    ? 'El audio quedó incompleto (' + anErrName(e) + '): se guardó solo hasta ahí y queda marcado como incompleto. La transcripción sigue igual.'
    : 'No se pudo guardar el audio cifrado (' + anErrName(e) + '): esta grabación queda sin audio. La transcripción sigue igual.');
}
/* Falló el último paso (la ficha final: no hay espacio u otro error). Los fragmentos YA están guardados, pero la ficha sigue «grabando»:
   NO está marcada como incompleta ni cerrada. Se recupera sola al abrir DictaVoz (revisión al abrir). El aviso dice exactamente eso. */
function anRecFinishErr(r, e){
  r.failed = true;
  logDiag('Audio cifrado: no se pudo escribir la ficha final (' + anErrName(e) + '); queda sin cerrar y se recupera al abrir.');
  if (r.finishWarned) return; r.finishWarned = true;
  flash('El audio se guardó hasta donde llegó, pero no se pudo cerrar su ficha (' + anErrName(e) + '). Queda sin cerrar y se recupera la próxima vez que abras DictaVoz: no borres los datos del sitio. La transcripción sigue igual.');
}
/* Cada fragmento de 10 s se cifra apenas llega; ante un corte se pierden como mucho esos 10 s. */
function anRecChunk(r, data){
  const size = data.size;
  r.q = r.q.then(async () => {
    if (r.failed || !r.id || k2ReplaceMark()) return;
    const n = r.saved, blob = await anSealChunk(r.cek, r.hid, r.id, r.part, n, data);
    await anPutChunkMeta(r.db, {...r.base, bytes: r.base.bytes + r.bytes + size}, r.part, n, blob);
    r.saved = n + 1; r.bytes += size;
    // Se anota en el borrador desde el primer fragmento: si se corta todo, al abrir sigue unido a su nota pendiente.
    if (n === 0 && r.id !== convAudioId) anLinkPending(r, r.id, null);
  }).catch(e => anRecErr(r, e));
}
/* Al detener. Si algún fragmento no se pudo guardar (falta de espacio u otro error), la parte queda marcada
   «incompleta» y sin duración: nunca se presenta como si tuviera todo lo grabado. */
function anRecFinish(r, ms, complete){
  r.q = r.q.then(async () => {
    if (!r.id || !r.saved) return;
    const parts = r.detail.parts.slice();
    parts[r.part] = {...parts[r.part], chunks: r.saved, bytes: r.bytes, complete: true,
      ...(r.failed ? {ms: null, incompleta: true} : {ms: Math.max(0, Math.round(ms || 0))}), ...(complete ? {} : {interrumpida: true})};
    const detail = {parts};
    const meta = {...anSetState(r.base, 'cerrado'), bytes: r.base.bytes + r.bytes, sealed: await anSealDetail(r.kAudio, r.hid, r.id, detail)};
    await anPutMeta(r.db, meta);
    anLinkPending(r, r.id, anTotalMs(detail));
    logDiag('Audio cifrado: cerrado · parte ' + (r.part + 1) + ' · ' + r.saved + ' fragmentos · ' + r.bytes + ' bytes' + (r.failed ? ' · incompleta' : ''));
    if (!r.failed) flash(convEditingId ? 'Audio guardado cifrado. Queda unido a la nota al guardar los cambios.' : 'Audio guardado cifrado. Queda unido a la nota al tocar Guardar.');
  }).catch(e => anRecFinishErr(r, e)).finally(() => { anBusyN = Math.max(0, anBusyN - 1); });
  return r.q;
}
/* Grabación sin contraseña: misma biblioteca de audio por nota que E2, sin cifrar.
   Cada fragmento se guarda con su huella SHA-256, manteniendo la ficha y el fragmento juntos. */
function startAudioClaro(recorder){
  anBusyN++;
  const target=anTargetNow();
  const r={id:null,part:0,saved:0,bytes:0,base:null,detail:null,failed:false,warned:false,
    ctx:convCtx,baseParts:null,db:null};
  const fail=e=>{
    r.failed=true;
    logDiag('Audio sin cifrar: error de guardado ('+anErrName(e)+')');
    if(!r.warned){r.warned=true;flash('No se pudo guardar completo el audio sin cifrar ('+anErrName(e)+'). El texto sigue disponible; se conserva lo que alcanzó a guardarse.');}
  };
  r.q=(async()=>{
    if(k2ReplaceMark() || vault.state!=='off' || !(await anLockOk())) {r.failed=true;return;}
    r.db=await anDb();
    const part={mime:String(recorder.mimeType||'audio/webm').slice(0,99),chunks:0,bytes:0,
      ms:null,origin:'grabado',complete:false,hashes:[]};
    if(target.mode==='parte'){
      const h=await anPlainHealth(r.db,target.id);
      if(h.ok){
        r.id=h.m.id;r.part=h.m.parts;r.detail={parts:h.m.plain.parts.concat(part)};
        r.base={...h.m,state:'grabando',parts:h.m.parts+1,plain:r.detail};
        if(target.obligatorio)r.baseParts=h.m.parts;
        return;
      }
      if(target.obligatorio){
        r.failed=true;r.warned=true;flash('El audio anterior no se puede ampliar sin alterarlo. No se guardará esta grabación; el texto queda disponible.');
        return;
      }
    }
    r.id=anNewId();r.detail={parts:[part]};
    r.base={...anNewMeta(r.id,Date.now(),'grabando'),mode:AN_PLAIN_MODE,parts:1,plain:r.detail};
  })().catch(fail);
  recorder._deltaStopRequested=false;
  recorder.onerror=e=>{
    audioStoppedEarly=true;refreshCaptureWarning();
    logDiag('Audio sin cifrar: MediaRecorder indicó un error.');
  };
  recorder.ondataavailable=e=>{
    if(!e.data||!e.data.size)return;
    r.q=r.q.then(async()=>{
      if(r.failed||!r.id||k2ReplaceMark())return;
      const hash=await anPlainHash(e.data);
      const parts=r.detail.parts.slice(), old=parts[r.part];
      parts[r.part]={...old,chunks:r.saved+1,bytes:r.bytes+e.data.size,hashes:old.hashes.concat(hash)};
      const next={...r.base,bytes:r.base.bytes+r.bytes+e.data.size,plain:{parts}};
      await anPutChunkMeta(r.db,next,r.part,r.saved,e.data);
      r.saved++;r.bytes+=e.data.size;r.detail={parts};
      if(r.saved===1 && r.id!==convAudioId)anLinkPending(r,r.id,null);
    }).catch(fail);
  };
  recorder.onstop=()=>{
    const expected=recorder._deltaStopRequested;
    if(!expected){audioStoppedEarly=true;refreshCaptureWarning();}
    r.q=r.q.then(async()=>{
      if(!r.id||!r.saved)return;
      const parts=r.detail.parts.slice();
      parts[r.part]={...parts[r.part],complete:true,ms:r.failed?null:Math.max(0,Math.round(elapsedMs())),
        ...(r.failed?{incompleta:true}:{}),...(expected?{}:{interrumpida:true})};
      const m={...r.base,state:'cerrado',bytes:r.base.bytes+r.bytes,plain:{parts}};
      await anPutMeta(r.db,m);
      if(!r.failed) {
        anLinkPending(r,r.id,anTotalMs(m.plain));
        flash('Audio guardado sin cifrar. Queda unido a la nota al tocar Guardar.');
      }
      logDiag('Audio sin cifrar: parte cerrada · '+r.saved+' fragmentos · '+r.bytes+' bytes');
    }).catch(fail).finally(()=>{anBusyN=Math.max(0,anBusyN-1);});
  };
  try{recorder.start(10000);logDiag('Audio sin cifrar: se guarda unido a la nota ('+recorder.mimeType+')');}
  catch(e){mr=null;fail(e);r.q.finally(()=>{anBusyN=Math.max(0,anBusyN-1);});}
}
function startAudioNota(recorder){
  const r = anBeginRecording(recorder.mimeType || audioMime);
  recorder._deltaStopRequested = false;
  recorder.onerror = e => {
    audioStoppedEarly = true;
    logDiag('Audio: el grabador informó un error (' + ((e && e.error && e.error.name) || 'Error del grabador') + '); se intentará conservar lo recibido.');
    refreshCaptureWarning();
  };
  recorder.ondataavailable = e => { if (e.data && e.data.size) anRecChunk(r, e.data); };
  recorder.onstop = () => {
    const expected = recorder._deltaStopRequested;
    if (!expected) { audioStoppedEarly = true; logDiag('Audio: el grabador del navegador terminó inesperadamente; se conserva lo recibido.'); refreshCaptureWarning(); }
    anRecFinish(r, elapsedMs(), expected);
  };
  try { recorder.start(10000); logDiag('Audio: se guarda cifrado, unido a la nota (' + (recorder.mimeType || audioMime) + ')'); }
  catch (e) { mr = null; anRecFinish(r, 0, false); flash('Este navegador no puede guardar el audio.'); logDiag('Audio: ' + (e.message || e)); }
}

/* Archivo cargado: se guarda cifrado en partes de 1 MB, sin leerlo entero. Antes se mira si hay lugar. */
async function anSaveFile(f, ms){
  if (!anAudioReady() || !$('saveAudio').checked) return null;
  if(k2ReplaceMark()) {flash('Esperá a que termine la restauración antes de cargar un audio.');return null;}
  if (vault.state === 'off') {
    anBusyN++;
    const job={ctx:convCtx,baseParts:null};
    let stagedId=null,db=null;
    try {
      if(!(await anLockOk()) || k2ReplaceMark()) return null;
      db=await anDb();const target=anTargetNow();
      let id=null;
      if(target.mode==='parte'){
        const h=await anPlainHealth(db,target.id);
        if(h.ok){
          if(target.obligatorio)job.baseParts=h.m.parts;
          id=await anPlainAppendFile(db,target.id,f,Math.max(0,Math.round(ms||0)));
        } else if(target.obligatorio){
          flash('El audio anterior no se puede ampliar. El archivo se transcribe, pero no se agregó a la nota.');
          return null;
        }
      }
      if(!id){
        stagedId=anNewId();
        id=await anPlainStageFile(db,f,Math.max(0,Math.round(ms||0)),stagedId);
      }
      const checked=await anPlainHealth(db,id);
      if(!checked.ok)throw new Error('audio guardado pero no verificable: se conserva sin vincular');
      if(anLinkPending(job,id,anTotalMs(checked.m.plain)))flash('Audio guardado sin cifrar. Queda unido a la nota al tocar Guardar.');
      return id;
    } catch(e) {
      logDiag('Audio sin cifrar: error al guardar archivo ('+anErrName(e)+')');
      if(stagedId && db){
        try{
          const m=await anGetMeta(db,stagedId);
          if(m){
            if(m.state==='escribiendo' && !e3Used(stagedId)){
              await anDelete(db,stagedId); // no había sido confirmado ni enlazado
            }else{
              flash('Es posible que el archivo haya quedado guardado sin vincular. Revisá Ajustes > Espacio y audios antes de intentar de nuevo. No se borró.');
              return null;
            }
          }
        }catch(cleanup){
          flash('No se pudo comprobar el archivo después del error. Podría quedar audio sin cifrar en Ajustes: revisalo antes de repetir.');
          return null;
        }
      }
      if(String(e&&e.message||'').includes('PODRÍA')){
        flash(e.message+' La transcripción se conserva.');return null;
      }
      flash('No se pudo guardar el audio sin cifrar ('+anErrName(e)+'). Se conserva la transcripción.');
      return null;
    } finally {anBusyN=Math.max(0,anBusyN-1);}
  }
  anBusyN++;
  const hid = vault.header.id, kAudio = vault.audioKey, target = anTargetNow(), job = {ctx: convCtx, baseParts: null};
  let db = null, id = null, part = 0, isNew = true;
  try {
    if (!(await anLockOk()) || k2ReplaceMark()) return null;
    try {
      const e = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
      if (e && Number.isFinite(e.quota) && Number.isFinite(e.usage) && e.quota - e.usage < f.size * 1.2) {
        flash('No hay lugar para guardar este archivo: se transcribe igual, pero no se guarda.'); return null;
      }
    } catch (e) {}
    db = await anDb();
    const plan = anFilePlan(f.size);
    const p = {mime: String(f.type || 'application/octet-stream').slice(0, 99), chunks: plan.length, bytes: f.size, ms: Math.max(0, Math.round(ms || 0)),
      origin: 'cargado', name: String(f.name || '').slice(0, 255), complete: true};
    let cek, meta;
    if (target.mode === 'parte') {
      if(anIsPlainMeta(await anGetMeta(db,target.id))){
        flash('El audio anterior de esta nota está SIN CIFRAR y sigue íntegro. No se puede anexar el archivo mientras la bóveda está abierta; el archivo original sigue en tu dispositivo. No se marcó dañado.');
        return null;
      }
      const o = await anOpenForPart(db, kAudio, hid, target);
      if (o) {
        id = o.m.id; part = o.m.parts; isNew = false; cek = o.cek;
        if (target.obligatorio) job.baseParts = o.m.parts;
        // La ficha sigue «cerrado» mientras se escriben los fragmentos: si se corta, la parte nueva no cuenta y se limpia al abrir.
        meta = {...o.m, parts: o.m.parts + 1, bytes: o.m.bytes + f.size, sealed: await anSealDetail(kAudio, hid, id, {parts: o.old.parts.concat(p)})};
      } else if (target.obligatorio) { flash(AN_DAMAGED_MSG); return null; }
    }
    if (isNew) {
      id = anNewId(); const k = await anNewCek(kAudio, hid, id); cek = k.cek;
      const first = {...anNewMeta(id, Date.now(), 'escribiendo'), parts: 1, bytes: f.size, key: k.box, sealed: await anSealDetail(kAudio, hid, id, {parts: [p]})};
      await anPutMeta(db, first);   // «escribiendo»: si se corta, se descarta al abrir (el usuario todavía tiene el archivo)
      meta = anSetState(first, 'cerrado');
    }
    for (const c of plan) {
      if(k2ReplaceMark())throw new Error('Restauración iniciada durante la carga del archivo.');
      await anPutChunk(db, id, part, c.n, await anSealChunk(cek, hid, id, part, c.n, f.slice(c.start, c.end)));
    }
    await anPutMeta(db, meta);
    const detail = await anOpenDetail(kAudio, hid, id, meta.sealed);
    if (anLinkPending(job, id, anTotalMs(detail))) flash('El archivo quedó guardado cifrado. Queda unido a la nota al tocar Guardar.');
    return id;
  } catch (e) {
    logDiag('Audio cifrado: no se guardó el archivo (' + anErrName(e) + ')');
    flash('No se pudo guardar el archivo cifrado (' + anErrName(e) + '). La transcripción sigue igual.');
    if (db && id) { try { if (isNew) await anDelete(db, id); else await anDeletePartsFrom(db, id, part); } catch (e2) {} }
    return null;
  } finally { anBusyN = Math.max(0, anBusyN - 1); }
}
/* Borrar el audio de una nota borrada o descartada. Si no se puede, queda «sin nota»: nunca se pierde nada más. */
async function anDeleteAudio(id){
  if (typeof id !== 'string' || !id) return false;
  try { if (!(await anLockOk())) return false; await anDelete(await anDb(), id); anDamaged.delete(id); return true; }
  catch (e) { logDiag('Audio cifrado: no se pudo borrar (' + anErrName(e) + ')'); return false; }
}
/* Cancelar una edición: el audio de la nota vuelve a tener solo las partes que tenía antes de editar. */
async function anTruncateAudio(id, keep){
  if (typeof id !== 'string' || !id || !anIsInt(keep) || keep < 1) return false;
  try {
    if (!anAudioReady() || !(await anLockOk())) return false;
    const db = await anDb(), m = await anGetMeta(db, id);
    if (!m || !anValidMeta(m) || m.state !== 'cerrado' || (!m.sealed && !anIsPlainMeta(m))) return false;
    if (m.parts <= keep) return true;   // no hay nada por encima de lo confirmado
    if (anIsPlainMeta(m)) {
      const h=await anPlainHealth(db,id);
      if (!h.ok) return 'danado';
      const parts=h.m.plain.parts.slice(0,keep);
      await anTruncate(db,{...m,parts:keep,bytes:parts.reduce((n,p)=>n+p.bytes,0),plain:{parts}},keep);
      return true;
    }
    const hid = vault.header.id, kAudio = vault.audioKey;
    // Antes de recortar se comprueba que el audio esté sano; si no, no se toca nada.
    if (anDamaged.has(id)) return 'danado';
    const h = await anAudioHealth(db, kAudio, hid, id);
    if (!h.ok) { anDamaged.add(id); logDiag('Audio cifrado: no se recorta un audio con problemas (' + h.why + ').'); return 'danado'; }
    const fixed = anTruncateDetail(h.detail, keep);
    await anTruncate(db, {...m, parts: keep, bytes: fixed.parts.reduce((t, p) => t + p.bytes, 0), sealed: await anSealDetail(kAudio, hid, id, fixed)}, keep);
    return true;
  } catch (e) { logDiag('Audio cifrado: no se pudo quitar la parte agregada (' + anErrName(e) + ')'); return false; }
}
/* ¿Cuántos audios hay en la base de audios por nota? Sin crearla si no existe. null: no se pudo saber. */
function anStoredCount(){
  const audio = globalThis.dictaVozAndroidStore?.audio;
  if (audio) return anTx(audio, ['meta'], 'readonly', t => t.objectStore('meta').count()).catch(() => null);
  if (!globalThis.indexedDB) return Promise.resolve(0);
  return new Promise(res => {
    let creating = false;
    const r = indexedDB.open(AN_DB);
    r.onupgradeneeded = () => { creating = true; try { r.transaction.abort(); } catch (e) {} };
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('meta')) { db.close(); return res(0); }
      anTx(db, ['meta'], 'readonly', t => t.objectStore('meta').count()).then(n => { db.close(); res(n); }, () => { db.close(); res(null); });
    };
    r.onerror = () => res(creating ? 0 : null);
  });
}
/* Audios guardados, separados en cifrados y sin cifrar (ensayo P2). Sin crear la base. null: no se pudo saber.
   Solo cuenta como «sin cifrar» lo que anIsPlainMeta reconoce; todo lo demás, aun dañado, cuenta como cifrado. */
function anStoredKinds(){
  const audio = globalThis.dictaVozAndroidStore?.audio;
  if (audio) return anListMeta(audio).then(metas => {
    const claros = metas.filter(anIsPlainMeta).length;
    return {total: metas.length, cifrados: metas.length - claros, claros, metas};
  }, () => null);
  if (!globalThis.indexedDB) return Promise.resolve({total: 0, cifrados: 0, claros: 0, metas: []});
  return new Promise(res => {
    let creating = false;
    const r = indexedDB.open(AN_DB);
    r.onupgradeneeded = () => { creating = true; try { r.transaction.abort(); } catch (e) {} };
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('meta')) { db.close(); return res({total: 0, cifrados: 0, claros: 0, metas: []}); }
      anTx(db, ['meta'], 'readonly', t => t.objectStore('meta').getAll()).then(metas => {
        db.close();
        const claros = metas.filter(anIsPlainMeta).length;
        res({total: metas.length, cifrados: metas.length - claros, claros, metas});
      }, () => { db.close(); res(null); });
    };
    r.onerror = () => res(creating ? {total: 0, cifrados: 0, claros: 0, metas: []} : null);
  });
}
/* Quitar la protección haría ilegibles los audios cifrados (su clave sale de la protección). Hasta AO, se impide.
   Los audios sin cifrar (ensayo P2) no dependen de la protección: no la traban. */
vault.disableGuard = async () => {
  const k = await anStoredKinds();
  if (k === null) return 'No se pudo comprobar si hay audios guardados cifrados. Por seguridad, la protección sigue activa.';
  const n = k.cifrados;
  if (n === 0) return '';
  return 'La protección no se puede quitar todavía: hay ' + (n === 1 ? 'un audio guardado' : n + ' audios guardados') + ' con tus notas, y solo se pueden abrir con ella. ' +
    'Si la quitaras ahora, esos audios no se podrían volver a escuchar nunca. Más adelante, la app va a ofrecer una copia y borrar esos audios antes de quitarla. Por ahora sigue activa.';
};
/* Revisión al desbloquear (tabla 2.5). Solo cierra grabaciones cortadas y descarta archivos a medio guardar.
   No crea la base si no existe y no borra nada más (D8). Un audio dañado (no se abre su clave o su detalle, o le
   faltan fragmentos) se cuenta y se conserva tal cual: no se cierra, no se limpia, no se sobrescribe. */
const anDamaged = new Set();
async function anReviewOnOpen(){
  if (!anUsable()) return;
  try {
    if (!globalThis.dictaVozAndroidStore?.audio && indexedDB.databases) { const list = await indexedDB.databases(); if (!list.some(d => d.name === AN_DB)) return; }
    if (!(await anLockOk())) return;
    const db = await anDb(), metas = await anListMeta(db), counts = {};
    // El recorrido E2 solo sabe abrir audios cifrados. Nunca borrar ni declarar dañada
    // una ficha P2 legítima de audio en claro al activar la bóveda; lo ambiguo o corrupto sí se revisa.
    const cifrados = metas.filter(m => !anIsPlainMeta(m));
    for (const m of cifrados) if (m && typeof m.id === 'string') counts[m.id] = await anCountChunks(db, m.id);
    const notes = convStore.data ? convStore.data.entries.map(e => e.audioId).filter(Boolean) : [];
    const r = anReview(cifrados, counts, notes, [convAudioId]);
    const byId = new Map(cifrados.filter(m => m && typeof m.id === 'string').map(m => [m.id, m]));
    const hid = vault.header.id, kAudio = vault.audioKey; let closed = 0;
    for (const a of r.audios) {
      const m = byId.get(a.id);
      if (a.action === 'danado' || !m) { if (a.id) anDamaged.add(a.id); continue; }
      if (a.action === 'descartar') { await anDelete(db, m.id); continue; }
      let detail;
      try { detail = await anOpenDetail(kAudio, hid, m.id, m.sealed); await anOpenCek(kAudio, hid, m.id, m.key); }
      catch (e) { anDamaged.add(m.id); continue; }
      if (a.action === 'cerrar-interrumpida') {
        const last = m.parts - 1, blobs = await anPartChunks(db, m.id, last);
        const lastBytes = blobs.reduce((t, b) => t + Math.max(0, b.size - AN_IV - AN_TAG), 0);
        const fixed = anCloseDetail(detail, m.parts, blobs.length, lastBytes);
        if (!fixed.parts.length) { await anDelete(db, m.id); continue; }
        if (blobs.length === 0) await anDeletePartsFrom(db, m.id, fixed.parts.length);
        await anPutMeta(db, {...anSetState(m, 'cerrado'), parts: fixed.parts.length, bytes: fixed.parts.reduce((t, p) => t + p.bytes, 0),
          sealed: await anSealDetail(kAudio, hid, m.id, fixed)});
        closed++;
      } else if (m.state === 'cerrado') {
        if (detail.parts.length !== m.parts) { anDamaged.add(m.id); continue; }
        let missing = false;
        for (let i = 0; i < detail.parts.length && !missing; i++) if (await anCountPartChunks(db, m.id, i) < detail.parts[i].chunks) missing = true;
        if (missing) { anDamaged.add(m.id); continue; }
        await anDeletePartsFrom(db, m.id, m.parts);   // restos de una parte cargada que nunca se confirmó
      }
    }
    if (closed) flash(closed === 1 ? 'Se recuperó una grabación interrumpida: quedó guardada con lo que alcanzó a grabarse.' : 'Se recuperaron ' + closed + ' grabaciones interrumpidas.');
    if (anDamaged.size) {
      logDiag('Audio cifrado: ' + anDamaged.size + ' audio(s) dañado(s), conservados sin cambios.');
      flash((anDamaged.size === 1 ? 'Hay un audio dañado' : 'Hay ' + anDamaged.size + ' audios dañados') + ': se conserva' + (anDamaged.size === 1 ? '' : 'n') + ' tal cual, sin borrarlo' + (anDamaged.size === 1 ? '' : 's') + ' ni sobrescribirlo' + (anDamaged.size === 1 ? '' : 's') + '.');
    }
  } catch (e) { logDiag('Audio cifrado: revisión al abrir no terminó (' + anErrName(e) + ')'); }
}
