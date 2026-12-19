/* ====================================================================
   Copia cifrada — paso K1 (17/11/2026; ver docs/DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md, 2.6)
   Arma y comprueba un archivo .dictanota (formato 1). NO restaura (eso es K2) y no modifica nada
   de lo guardado: los registros y los fragmentos de audio se copian tal como están, sin recifrar.
   Archivo:  "DICTANOTA-COPIA\n" · formato (u32) · largo (u32) + cabecera JSON en claro · bloques.
   Bloque:   tipo (1 byte: R, C, M, A o F) · largo del nombre (u32) · nombre · largo de datos (u64) · datos.
   Los números van en orden de red (big-endian). Cada audio es un bloque M seguido de sus bloques A, en orden.
   El bloque F (cifrado) cierra la copia: repite los totales y lleva «cadena», una huella encadenada de la
   cabecera y de todos los bloques anteriores. Así también quedan autenticados los nombres, el orden y las fichas.
   ==================================================================== */
/*COPIA-START*/
const COPIA_MAGIC = 'DICTANOTA-COPIA\n', COPIA_FORMATO = 1, COPIA_TIPOS = 'RCMAF';
const COPIA_MAX_CABECERA = 65536, COPIA_MAX_NOMBRE = 200, COPIA_MAX_BLOQUE = 64 * 1024 * 1024, COPIA_MAX_BLOQUES = 5000000;
const COPIA_MSG = {
  NoEsCopia: 'Ese archivo no es una copia de DictaVoz.',
  FormatoNuevo: 'Esta copia es de una versión más nueva de DictaVoz. Actualizá la app para abrirla.',
  Clave: 'La contraseña o el código no abren esta copia.',
  Cortada: 'La copia está incompleta: el archivo se cortó. Volvé a crearla o a descargarla.',
  Alterada: 'La copia está dañada o fue modificada: no pasó la comprobación.',
  Cancelada: 'Comprobación cancelada.'
};
function copiaError(code){ const e = new Error(COPIA_MSG[code]); e.name = 'Copia' + code; e.copia = code; return e; }
const copiaU32 = n => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const copiaU64 = n => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
function copiaJoin(list){ const out = new Uint8Array(list.reduce((t, x) => t + x.length, 0)); let o = 0; for (const x of list) { out.set(x, o); o += x.length; } return out; }
const copiaSha = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const copiaAad = (id, kind) => vaultAad(id, 'copia|' + kind);
function copiaHead(tipo, nombre, largo){
  const n = vaultEnc.encode(nombre);
  if (typeof tipo !== 'string' || tipo.length !== 1 || !COPIA_TIPOS.includes(tipo) || n.length < 1 || n.length > COPIA_MAX_NOMBRE || !Number.isSafeInteger(largo) || largo < 0 || largo > COPIA_MAX_BLOQUE) throw new Error('bloque de copia inválido');
  return copiaJoin([new Uint8Array([tipo.charCodeAt(0)]), copiaU32(n.length), n, copiaU64(largo)]);
}
function copiaName(now){
  const d = new Date(now), p = n => String(n).padStart(2, '0');
  return 'DictaVoz-copia-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.dictanota';
}
function copiaCount(text){
  try { const d = JSON.parse(text); return {cuadernos: Array.isArray(d.conversations) ? d.conversations.length : null, notas: Array.isArray(d.entries) ? d.entries.length : null}; }
  catch (e) { return {cuadernos: null, notas: null}; }
}
/* Arma una copia. header: cabecera de la protección (viaja sin «bio»: la huella es de cada dispositivo).
   key: clave de datos (AES-GCM). Los datos de cada bloque se leen una vez para su huella y no quedan en memoria. */
function copiaWriter(header, key, contenido, creado){
  if (contenido !== 'completa' && contenido !== 'solo-texto') throw new Error('contenido de copia inválido');
  const bloques = []; let registros = 0, audios = 0, fragmentos = 0;
  const add = async (tipo, nombre, datos) => {
    const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(await datos.arrayBuffer());
    bloques.push({head: copiaHead(tipo, nombre, bytes.length), hash: await copiaSha(bytes), datos, size: bytes.length});
  };
  const sealed = async (obj, kind) => vaultEnc.encode(JSON.stringify(await vaultSeal(key, vaultEnc.encode(JSON.stringify(obj)), copiaAad(header.id, kind))));
  return {
    // raw: el registro cifrado, exactamente como está guardado.
    async registro(nombre, raw){ await add('R', nombre, vaultEnc.encode(raw)); registros++; },
    async config(obj){ await add('C', 'config', await sealed(obj, 'config')); },
    // meta: la ficha tal como está; chunks: [{part, n, blob}] en orden, con los fragmentos cifrados tal como están.
    async audio(meta, chunks){
      if (contenido !== 'completa') throw new Error('una copia de solo texto no lleva audios');
      await add('M', meta.id, vaultEnc.encode(JSON.stringify(meta))); audios++;
      for (const c of chunks) { await add('A', meta.id + '|' + c.part + '|' + c.n, c.blob); fragmentos++; }
    },
    async finish(){
      const total = bloques.length + 1;
      const cab = vaultEnc.encode(JSON.stringify({formato: COPIA_FORMATO, creado, app: 'Delta 11', id: header.id, pw: header.pw, rec: header.rec, contenido, bloques: total}));
      const prefijo = copiaJoin([vaultEnc.encode(COPIA_MAGIC), copiaU32(COPIA_FORMATO), copiaU32(cab.length), cab]);
      let cadena = await copiaSha(prefijo), bytes = prefijo.length;
      for (const b of bloques) { cadena = await copiaSha(copiaJoin([cadena, b.head, b.hash])); bytes += b.head.length + b.size; }
      const fin = await sealed({bloques: total, bytes, registros, audios, fragmentos, cadena: vb64(cadena)}, 'fin');
      const parts = [prefijo]; for (const b of bloques) parts.push(b.head, b.datos);
      parts.push(copiaHead('F', 'fin', fin.length), fin);
      return new Blob(parts, {type: 'application/octet-stream'});
    }
  };
}
/* Abre la cabecera de una copia con la contraseña o con el código de recuperación que valían al crearla. */
async function copiaOpenWithSecret(h, secret){
  const header = {v: 1, id: h.id, pw: h.pw, rec: h.rec, bio: null};
  const tries = /^[0-9A-HJKMNP-TV-Z]{24}$/.test(vaultNormalizeRecovery(secret)) ? [vaultUnwrapRecovery, vaultUnwrapPassword] : [vaultUnwrapPassword];
  for (const f of tries) {
    let dek; try { dek = await f(header, secret); } catch (e) { continue; }
    try { return {key: await vaultImportDataKey(dek), audioKey: await vaultDeriveAudioKey(dek, h.id)}; } finally { dek.fill(0); }
  }
  throw copiaError('Clave');
}
/* Recorre y autentica TODA la copia, por tramos (nunca carga el archivo entero) y sin restaurar nada.
   abrir(cabecera) → {key, audioKey}. Devuelve un resumen o lanza un error con .copia = motivo. */
async function copiaVerify(file, abrir, onProgress){
  let pos = 0;
  const take = async n => {
    if (pos + n > file.size) throw copiaError('Cortada');
    const b = new Uint8Array(await file.slice(pos, pos + n).arrayBuffer());
    if (b.length !== n) throw copiaError('Cortada');
    pos += n; return b;
  };
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const bad = () => copiaError('Alterada');
  const magic = vaultEnc.encode(COPIA_MAGIC), first = await take(Math.min(magic.length, file.size));
  if (first.some((x, i) => x !== magic[i])) throw copiaError('NoEsCopia');
  if (first.length < magic.length) throw copiaError(first.length ? 'Cortada' : 'NoEsCopia');
  const fb = await take(4), formato = view(fb).getUint32(0);
  if (formato > COPIA_FORMATO) throw copiaError('FormatoNuevo');
  if (formato !== COPIA_FORMATO) throw bad();
  const lb = await take(4), largo = view(lb).getUint32(0);
  if (largo < 2 || largo > COPIA_MAX_CABECERA) throw bad();
  const cab = await take(largo);
  let h;
  try { h = JSON.parse(vaultDec.decode(cab)); vaultParseHeader(JSON.stringify({v: 1, id: h.id, pw: h.pw, rec: h.rec, bio: null})); } catch (e) { throw bad(); }
  if (h.formato !== COPIA_FORMATO || (h.contenido !== 'completa' && h.contenido !== 'solo-texto') || !Number.isSafeInteger(h.bloques) || h.bloques < 2 || h.bloques > COPIA_MAX_BLOQUES || !Number.isFinite(h.creado)) throw bad();
  const {key, audioKey} = await abrir(h);
  let cadena = await copiaSha(copiaJoin([magic, fb, lb, cab]));
  let registros = 0, audios = 0, fragmentos = 0, bytesAudio = 0, config = false, fin = false, stats = {cuadernos: null, notas: null}, cur = null;
  const names = new Set(), audioIds = new Set();
  // Partes sin fragmentos (no deberían existir) no esperan ningún bloque A.
  const skipEmpty = () => { while (cur && cur.part < cur.detail.parts.length && cur.detail.parts[cur.part].chunks === 0) { if (cur.detail.parts[cur.part].bytes !== 0) throw bad(); cur.part++; } };
  const closeAudio = () => { if (cur && cur.part < cur.detail.parts.length) throw bad(); cur = null; };
  for (let i = 0; i < h.bloques; i++) {
    const inicio = pos, tb = await take(1), nlb = await take(4), nl = view(nlb).getUint32(0);
    const tipo = String.fromCharCode(tb[0]);
    if (!COPIA_TIPOS.includes(tipo) || nl < 1 || nl > COPIA_MAX_NOMBRE) throw bad();
    const nb = await take(nl), dlb = await take(8), dl = Number(view(dlb).getBigUint64(0));
    if (!Number.isSafeInteger(dl) || dl > COPIA_MAX_BLOQUE) throw bad();
    const datos = await take(dl);
    if ((tipo === 'F') !== (i === h.bloques - 1)) throw bad();
    try {
      const nombre = vaultDec.decode(nb);
      if (tipo !== 'F') cadena = await copiaSha(copiaJoin([cadena, tb, nlb, nb, dlb, await copiaSha(datos)]));
      if (tipo === 'R') {
        closeAudio();
        if (!/^[a-z0-9.-]{1,60}$/.test(nombre) || names.has(nombre)) throw bad();
        names.add(nombre);
        const text = await vaultOpenRecord(key, h.id, nombre, vaultDec.decode(datos));
        registros++; if (nombre === 'conversaciones') stats = copiaCount(text);
      } else if (tipo === 'C') {
        closeAudio();
        if (config || nombre !== 'config') throw bad();
        JSON.parse(vaultDec.decode(await vaultOpen(key, JSON.parse(vaultDec.decode(datos)), copiaAad(h.id, 'config'))));
        config = true;
      } else if (tipo === 'M') {
        closeAudio();
        const m = JSON.parse(vaultDec.decode(datos));
        if (h.contenido !== 'completa' || !anValidMeta(m) || m.id !== nombre || audioIds.has(m.id) || m.state !== 'cerrado' || !m.key || !m.sealed || m.parts < 1) throw bad();
        audioIds.add(m.id);
        const cek = await anOpenCek(audioKey, h.id, m.id, m.key), detail = await anOpenDetail(audioKey, h.id, m.id, m.sealed);
        if (detail.parts.length !== m.parts) throw bad();
        cur = {id: m.id, cek, detail, part: 0, n: 0, bytes: 0}; skipEmpty(); audios++;
      } else if (tipo === 'A') {
        if (!cur || cur.part >= cur.detail.parts.length || nombre !== cur.id + '|' + cur.part + '|' + cur.n) throw bad();
        const plain = await anOpenChunk(cur.cek, h.id, cur.id, cur.part, cur.n, datos);
        cur.bytes += plain.length; bytesAudio += plain.length; plain.fill(0); cur.n++; fragmentos++;
        if (cur.n === cur.detail.parts[cur.part].chunks) {
          if (cur.bytes !== cur.detail.parts[cur.part].bytes) throw bad();
          cur.part++; cur.n = 0; cur.bytes = 0; skipEmpty();
        }
      } else {
        closeAudio();
        if (nombre !== 'fin') throw bad();
        const f = JSON.parse(vaultDec.decode(await vaultOpen(key, JSON.parse(vaultDec.decode(datos)), copiaAad(h.id, 'fin'))));
        if (!f || f.bloques !== h.bloques || f.bytes !== inicio || f.registros !== registros || f.audios !== audios || f.fragmentos !== fragmentos || f.cadena !== vb64(cadena)) throw bad();
        fin = true;
      }
    } catch (e) { throw e && e.copia ? e : bad(); }
    if (onProgress) { try { onProgress(pos, file.size); } catch (e) {} }
  }
  if (!fin || !config || pos !== file.size) throw bad();
  return {formato, creado: h.creado, contenido: h.contenido, id: h.id, bytes: file.size, registros, audios, fragmentos, bytesAudio, cuadernos: stats.cuadernos, notas: stats.notas};
}
/*COPIA-END*/
/* ---------- Respaldo formato 2: ensayo de compatibilidad, sin interfaz ni restauración ----------
   El formato 1 permanece intacto. La copia 2 cifra también fragmentos guardados en claro.
   AES-GCM de cada bloque y final + cadena SHA-256; autenticidad depende de la contraseña
   o código de recuperación del ARCHIVO, no del modo de los audios de origen. */
/*COPIA2-START*/
const COPIA2_FORMATO = 2, COPIA2_TIPOS = 'RCMAPBIF';
/* Motivos por los que un audio de la biblioteca NO entra en una copia 2. Toda ausencia queda declarada en el
   inventario (cifrado y encadenado): la copia nunca omite un audio en silencio ni se presenta como completa si falta alguno. */
const COPIA2_MOTIVOS = {
  'a-medio-guardar': 'quedó a medio guardar',
  'danado': 'está dañado o no pasó su comprobación',
  'cifrado-sin-clave': 'está cifrado y la protección no está abierta',
  'solo-texto': 'la copia es de solo texto'
};
/* Comprueba el inventario contra lo que se leyó. Pura: no toca almacenamiento. Lanza si algo no cierra. */
function copia2CheckInventory(inv, audios, contenido){
  const fail = () => { throw new Error('inventario inconsistente'); };
  if (!inv || typeof inv !== 'object' || inv.formato !== COPIA2_FORMATO || inv.contenido !== contenido ||
      !Array.isArray(inv.audios) || !Array.isArray(inv.exclusiones)) fail();
  if (JSON.stringify(inv.audios) !== JSON.stringify(audios)) fail();
  if (contenido !== 'completa' && audios.length) fail();
  const ids = new Set(audios.map(x => x.id));
  if (ids.size !== audios.length) fail();
  for (const x of inv.exclusiones) {
    if (!x || typeof x !== 'object' || Object.keys(x).sort().join() !== 'id,modo,motivo' || typeof x.id !== 'string' || !x.id || x.id.length > 64 ||
        (x.modo !== 'claro' && x.modo !== 'cifrado') || !Object.prototype.hasOwnProperty.call(COPIA2_MOTIVOS, x.motivo) || ids.has(x.id)) fail();
    if ((contenido === 'solo-texto') !== (x.motivo === 'solo-texto')) fail();
    if (x.motivo === 'cifrado-sin-clave' && x.modo !== 'cifrado') fail();
    ids.add(x.id);
  }
  // biblioteca: cuántos audios había al crearla. Lo que entró más lo excluido tiene que sumar exactamente eso.
  // Compatibilidad con el archivo fijo anterior de formato 2: solo se admite sin «biblioteca» si no hay exclusiones.
  if (inv.biblioteca === undefined) {
    if (inv.exclusiones.length > 0) fail();
  } else if (!Number.isSafeInteger(inv.biblioteca) || inv.biblioteca !== audios.length + inv.exclusiones.length) fail();
  return {exclusiones: inv.exclusiones.length, biblioteca: inv.biblioteca === undefined ? null : inv.biblioteca};
}
function copia2Head(tipo,nombre,largo){
  const n=vaultEnc.encode(nombre);
  if (!COPIA2_TIPOS.includes(tipo) || tipo.length !== 1 || n.length < 1 || n.length > COPIA_MAX_NOMBRE ||
      !Number.isSafeInteger(largo) || largo < 0 || largo > COPIA_MAX_BLOQUE) throw new Error('bloque de copia 2 inválido');
  return copiaJoin([new Uint8Array([tipo.charCodeAt(0)]),copiaU32(n.length),n,copiaU64(largo)]);
}
const copia2Seal = async (key,id,kind,bytes) => vaultEnc.encode(JSON.stringify(await vaultSeal(key,bytes,copiaAad(id,'v2-'+kind))));
const copia2Open = async (key,id,kind,bytes) => vaultOpen(key,JSON.parse(vaultDec.decode(bytes)),copiaAad(id,'v2-'+kind));
const copia2AudioIndex = m => ({id:m.id,mode:m.mode === AN_PLAIN_MODE ? 'claro' : 'cifrado',
  parts:m.parts,chunks:m.mode === AN_PLAIN_MODE ? m.plain.parts.reduce((t,p)=>t+p.chunks,0) : null,
  bytes:m.bytes});
function copia2Writer(header,key,contenido,creado){
  if (contenido !== 'completa' && contenido !== 'solo-texto') throw new Error('contenido inválido');
  const blocks=[], audios=[], exclusiones=[], seen=new Set(); let registros=0,fragmentos=0,config=false,phase=0,closed=false;
  // Los bloques se arman en «out» y se agregan juntos: si un audio falla a mitad, no queda medio audio en la copia.
  // Los fragmentos ya cifrados para la copia se guardan como Blob, no como memoria de JavaScript (audios largos).
  const make=async (tipo,nombre,datos,out) => {
    const b=datos instanceof Uint8Array ? datos : new Uint8Array(await datos.arrayBuffer());
    const block={head:copia2Head(tipo,nombre,b.length),hash:await copiaSha(b),data:tipo==='B' ? new Blob([b]) : datos,size:b.length};
    if (out) out.push(block); else blocks.push(block);
  };
  const add=(tipo,nombre,datos) => make(tipo,nombre,datos,null);
  const open1=() => { if (closed) throw new Error('la copia ya se cerró'); };
  return {
    async registro(nombre,raw){
      open1();
      if (phase>0 || !/^[a-z0-9.-]{1,60}$/.test(nombre)) throw new Error('orden de registros inválido');
      await add('R',nombre,vaultEnc.encode(raw)); registros++;
    },
    async config(obj){
      open1();
      if (phase>0 || config) throw new Error('orden de configuración inválido');
      await add('C','config',await vaultEnc.encode(JSON.stringify(await vaultSeal(key,vaultEnc.encode(JSON.stringify(obj)),copiaAad(header.id,'config')))));
      config=true;phase=1;
    },
    async audioCifrado(meta,chunks){
      open1();
      if (contenido !== 'completa' || phase!==1 || !config || !anValidMeta(meta) || meta.mode === AN_PLAIN_MODE ||
          meta.state!=='cerrado' || !meta.key || !meta.sealed || seen.has(meta.id) || !Array.isArray(chunks) ||
          chunks.some(c => !c || !(c.blob instanceof Blob) || !anIsInt(c.part) || !anIsInt(c.n))) throw new Error('audio cifrado inválido');
      const out=[];
      await make('M',meta.id,vaultEnc.encode(JSON.stringify(meta)),out);
      for (const c of chunks) await make('A',meta.id+'|'+c.part+'|'+c.n,c.blob,out);
      const index=copia2AudioIndex(meta); index.chunks=chunks.length;
      seen.add(meta.id); audios.push(index); blocks.push(...out); fragmentos+=chunks.length;
    },
    async audioClaro(meta,chunks){
      open1();
      if (contenido !== 'completa' || phase!==1 || !config || !anPlainValidMeta(meta) ||
          meta.state!=='cerrado' || seen.has(meta.id)) throw new Error('audio en claro inválido');
      const expected=[];
      meta.plain.parts.forEach((p,i)=>{for(let n=0;n<p.chunks;n++)expected.push([i,n,p.hashes[n]]);});
      if (chunks.length!==expected.length) throw new Error('audio incompleto');
      for(let i=0;i<chunks.length;i++){
        const c=chunks[i], x=expected[i];
        if(c.part!==x[0] || c.n!==x[1] || !(c.blob instanceof Blob) || await anPlainHash(c.blob)!==x[2])
          throw new Error('audio no coincide con su ficha');
      }
      const out=[];
      await make('P',meta.id,await copia2Seal(key,header.id,'meta|'+meta.id,vaultEnc.encode(JSON.stringify(meta))),out);
      for(let i=0;i<chunks.length;i++){
        const c=chunks[i], plain=new Uint8Array(await c.blob.arrayBuffer());
        // Se vuelve a comprobar lo que se cifra: si el fragmento cambió después de revisarlo, el audio no entra.
        if (anB64(await copiaSha(plain))!==expected[i][2]) { plain.fill(0); throw new Error('audio cambió durante la copia'); }
        try { await make('B',meta.id+'|'+c.part+'|'+c.n,await copia2Seal(key,header.id,'chunk|'+meta.id+'|'+c.part+'|'+c.n,plain),out); }
        finally { plain.fill(0); }
      }
      seen.add(meta.id); audios.push(copia2AudioIndex(meta)); blocks.push(...out); fragmentos+=chunks.length;
    },
    /* Un audio de la biblioteca que no entra. Siempre con motivo: queda escrito en el inventario. */
    exclusion(meta,modo,motivo){
      open1();
      const id=meta && typeof meta.id==='string' && meta.id ? meta.id.slice(0,64) : null;
      if (phase!==1 || !config || !id || seen.has(id) || (modo!=='claro' && modo!=='cifrado') ||
          !Object.prototype.hasOwnProperty.call(COPIA2_MOTIVOS,motivo) || (contenido==='solo-texto')!==(motivo==='solo-texto'))
        throw new Error('exclusión inválida');
      seen.add(id); exclusiones.push({id,modo,motivo});
    },
    resumen(){ return {audios:audios.length,exclusiones:exclusiones.map(x=>({...x}))}; },
    /* biblioteca: cuántos audios había al empezar (lo cuenta quien recorre la base). Si no cierra, no se arma la copia. */
    async finish(biblioteca){
      open1();
      if (!config) throw new Error('falta configuración');
      if (!Number.isSafeInteger(biblioteca) || biblioteca < 0) throw new Error('falta el total de la biblioteca');
      if (biblioteca !== audios.length + exclusiones.length) throw new Error('el inventario no coincide con la biblioteca');
      const inventario={formato:COPIA2_FORMATO,contenido,audios,exclusiones,biblioteca};
      copia2CheckInventory(inventario,audios,contenido);
      closed=true;
      await add('I','inventario',await copia2Seal(key,header.id,'inventario',vaultEnc.encode(JSON.stringify(inventario))));
      const total=blocks.length+1;
      const cab=vaultEnc.encode(JSON.stringify({formato:COPIA2_FORMATO,creado,app:'Delta 11',id:header.id,pw:header.pw,rec:header.rec,contenido,bloques:total}));
      const prefijo=copiaJoin([vaultEnc.encode(COPIA_MAGIC),copiaU32(COPIA2_FORMATO),copiaU32(cab.length),cab]);
      let cadena=await copiaSha(prefijo), bytes=prefijo.length;
      for(const b of blocks){cadena=await copiaSha(copiaJoin([cadena,b.head,b.hash]));bytes+=b.head.length+b.size;}
      const fin=vaultEnc.encode(JSON.stringify(await vaultSeal(key,vaultEnc.encode(JSON.stringify({
        bloques:total,bytes,registros,audios:audios.length,fragmentos,cadena:vb64(cadena)
      })),copiaAad(header.id,'fin'))));
      const parts=[prefijo];for(const b of blocks)parts.push(b.head,b.data);
      parts.push(copia2Head('F','fin',fin.length),fin);
      return new Blob(parts,{type:'application/octet-stream'});
    }
  };
}
/* Verifica versiones 1 y 2; nunca restaura. La versión 1 usa su lector original sin cambios.
   En la versión 2 se autentican fragmentos AES-GCM y fragmentos originalmente en claro,
   cada uno por sus nombres/posiciones; el manifiesto debe coincidir exactamente. */
async function copia2Verify(file,open,onProgress){
  const magic=vaultEnc.encode(COPIA_MAGIC);
  if(file.size<magic.length+8) throw copiaError('Cortada');
  const prefix=new Uint8Array(await file.slice(0,magic.length+4).arrayBuffer());
  if(prefix.subarray(0,magic.length).some((x,i)=>x!==magic[i]))throw copiaError('NoEsCopia');
  const format=new DataView(prefix.buffer,prefix.byteOffset+magic.length,4).getUint32(0);
  if(format===1)return copiaVerify(file,open,onProgress);
  if(format>COPIA2_FORMATO)throw copiaError('FormatoNuevo');
  if(format!==COPIA2_FORMATO)throw copiaError('Alterada');
  let pos=0;
  const bad=()=>copiaError('Alterada');
  const take=async n=>{
    if(!Number.isSafeInteger(n)||n<0 || pos+n>file.size)throw copiaError('Cortada');
    const bytes=new Uint8Array(await file.slice(pos,pos+n).arrayBuffer());if(bytes.length!==n)throw copiaError('Cortada');
    pos+=n;return bytes;
  };
  const num32=b=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);
  const num64=b=>Number(new DataView(b.buffer,b.byteOffset,b.byteLength).getBigUint64(0));
  await take(magic.length);
  const fb=await take(4),lb=await take(4),length=num32(lb);
  if(length<2||length>COPIA_MAX_CABECERA)throw bad();
  const cab=await take(length);let h;
  try{
    h=JSON.parse(vaultDec.decode(cab));
    vaultParseHeader(JSON.stringify({v:1,id:h.id,pw:h.pw,rec:h.rec,bio:null}));
    if(h.formato!==2 || !Number.isSafeInteger(h.bloques) || h.bloques<3 ||
       h.bloques>COPIA_MAX_BLOQUES || !Number.isFinite(h.creado) ||
       !['completa','solo-texto'].includes(h.contenido))throw bad();
  }catch(e){throw bad();}
  const {key,audioKey}=await open(h);
  if(!key)throw bad();
  let cadena=await copiaSha(copiaJoin([magic,fb,lb,cab]));
  let registros=0,fragmentos=0,config=false,inventory=null,footer=false,bytesAudio=0,stats={cuadernos:null,notas:null};
  let phase=0,cur=null;const names=new Set(),audioIds=new Set(),audios=[];
  const close=()=>{
    if(cur && (cur.part<cur.detail.parts.length))throw bad();
    cur=null;
  };
  const skip=()=>{
    while(cur && cur.part<cur.detail.parts.length && cur.detail.parts[cur.part].chunks===0){
      if(cur.detail.parts[cur.part].bytes!==0)throw bad();
      cur.part++;
    }
  };
  for(let i=0;i<h.bloques;i++){
    const start=pos,tb=await take(1),nbLen=await take(4),nl=num32(nbLen);
    const tipo=String.fromCharCode(tb[0]);
    if(!COPIA2_TIPOS.includes(tipo)||nl<1||nl>COPIA_MAX_NOMBRE)throw bad();
    const nameBytes=await take(nl),sizeBytes=await take(8),size=num64(sizeBytes);
    if(!Number.isSafeInteger(size)||size>COPIA_MAX_BLOQUE)throw bad();
    const data=await take(size),name=vaultDec.decode(nameBytes);
    if((tipo==='F')!==(i===h.bloques-1))throw bad();
    try{
      if(tipo!=='F')cadena=await copiaSha(copiaJoin([cadena,tb,nbLen,nameBytes,sizeBytes,await copiaSha(data)]));
      if(tipo==='R'){
        if(phase!==0||names.has(name)||!/^[a-z0-9.-]{1,60}$/.test(name))throw bad();
        names.add(name);const raw=await vaultOpenRecord(key,h.id,name,vaultDec.decode(data));
        if(name==='conversaciones')stats=copiaCount(raw);registros++;
      }else if(tipo==='C'){
        if(phase!==0||config||name!=='config')throw bad();
        JSON.parse(vaultDec.decode(await vaultOpen(key,JSON.parse(vaultDec.decode(data)),copiaAad(h.id,'config'))));
        config=true;phase=1;
      }else if(tipo==='M'||tipo==='P'){
        if(phase!==1||h.contenido!=='completa')throw bad();
        close();
        const m=JSON.parse(vaultDec.decode(tipo==='P' ? await copia2Open(key,h.id,'meta|'+name,data) : data));
        if(!anValidMeta(m)||m.id!==name||audioIds.has(m.id)||m.state!=='cerrado'||m.parts<1)throw bad();
        if(tipo==='P'&&!anPlainValidMeta(m))throw bad();
        if(tipo==='M'&&(m.mode===AN_PLAIN_MODE||!m.key||!m.sealed))throw bad();
        audioIds.add(m.id);
        const detail=tipo==='P' ? m.plain : await anOpenDetail(audioKey,h.id,m.id,m.sealed);
        const cek=tipo==='P' ? null : await anOpenCek(audioKey,h.id,m.id,m.key);
        if(detail.parts.length!==m.parts)throw bad();
        cur={meta:m,id:m.id,detail,cek,mode:tipo==='P'?'claro':'cifrado',part:0,n:0,bytes:0,seen:0};
        skip();audios.push(copia2AudioIndex(m));
      }else if(tipo==='A'||tipo==='B'){
        if(phase!==1||!cur||cur.part>=cur.detail.parts.length ||
           tipo!==(cur.mode==='claro'?'B':'A')||name!==cur.id+'|'+cur.part+'|'+cur.n)throw bad();
        const plain=tipo==='B' ? await copia2Open(key,h.id,'chunk|'+name,data) :
          await anOpenChunk(cur.cek,h.id,cur.id,cur.part,cur.n,data);
        if(tipo==='B' && anB64(new Uint8Array(await crypto.subtle.digest('SHA-256',plain)))!==cur.detail.parts[cur.part].hashes[cur.n])
          throw bad();
        cur.bytes+=plain.length;bytesAudio+=plain.length;plain.fill(0);fragmentos++;cur.seen++;cur.n++;
        if(cur.n===cur.detail.parts[cur.part].chunks){
          if(cur.bytes!==cur.detail.parts[cur.part].bytes)throw bad();
          cur.part++;cur.n=0;cur.bytes=0;skip();
        }
        audios[audios.length-1].chunks=cur.seen;
      }else if(tipo==='I'){
        if(phase!==1||inventory||name!=='inventario')throw bad();
        close();
        inventory=JSON.parse(vaultDec.decode(await copia2Open(key,h.id,'inventario',data)));
        copia2CheckInventory(inventory,audios,h.contenido);
        phase=2;
      }else{
        if(phase!==2||!inventory||name!=='fin')throw bad();
        const f=JSON.parse(vaultDec.decode(await vaultOpen(key,JSON.parse(vaultDec.decode(data)),copiaAad(h.id,'fin'))));
        if(f.bloques!==h.bloques||f.bytes!==start||f.registros!==registros||
           f.audios!==audios.length||f.fragmentos!==fragmentos||f.cadena!==vb64(cadena))throw bad();
        footer=true;
      }
    }catch(e){throw e && e.copia?e:bad();}
    if(onProgress){try{onProgress(pos,file.size)}catch(e){}}
  }
  if(!footer||!config||!inventory||pos!==file.size)throw bad();
  const excl=inventory.exclusiones, motivos={};
  for(const x of excl)motivos[x.motivo]=(motivos[x.motivo]||0)+1;
  return {formato:2,creado:h.creado,contenido:h.contenido,id:h.id,bytes:file.size,
    registros,audios:audios.length,fragmentos,bytesAudio,cuadernos:stats.cuadernos,notas:stats.notas,
    claro:audios.filter(x=>x.mode==='claro').length,cifrado:audios.filter(x=>x.mode==='cifrado').length,
    exclusiones:excl.length,motivos,biblioteca:inventory.biblioteca===undefined?null:inventory.biblioteca,
    // Solo es «todo incluido» si es una copia con audios y no falta ninguno.
    todoIncluido:h.contenido==='completa'&&excl.length===0};
}
/* Resumen en palabras de una copia 2 comprobada. Nunca dice «completa» si falta algún audio. */
function copia2Describe(r){
  const n=(k,uno,varios)=>k===1?uno:k+' '+varios;
  const out=[r.contenido==='completa' ? n(r.audios,'1 audio','audios')+' ('+n(r.cifrado,'1 cifrado','cifrados')+', '+n(r.claro,'1 guardado sin cifrar y cifrado en la copia','guardados sin cifrar y cifrados en la copia')+')' : 'solo texto, sin audios'];
  if(r.exclusiones){
    const det=Object.keys(r.motivos).sort().map(m=>n(r.motivos[m],'1 audio','audios')+' '+COPIA2_MOTIVOS[m]);
    out.push('INCOMPLETA: faltan '+n(r.exclusiones,'1 audio','audios')+' de la biblioteca ('+det.join('; ')+')');
  }else if(r.contenido==='completa')out.push('incluye todos los audios de la biblioteca');
  return out.join(' · ');
}
/*COPIA2-END*/
/* ---------- Respaldo formato 2 · recorrido de la biblioteca (ensayo de laboratorio; ningún botón lo llama) ----------
   Solo LEE. Cada audio de la biblioteca termina en uno de dos lugares: dentro de la copia, o en la lista de
   exclusiones con su motivo. Al final se compara con la cantidad de audios que había: si no cierra, no hay copia. */
/*COPIA2-USO-START*/
async function copia2Audios(w, contenido, opts){
  opts = opts || {};
  const k = await anStoredKinds();
  if (k === null) throw new Error('no se pudieron leer los audios guardados');
  const kAudio = opts.kAudio || null, hid = opts.hid || null;
  const db = k.total ? await anDb() : null;
  for (let i = 0; i < k.metas.length; i++) {
    const m0 = k.metas[i], claro = anIsPlainMeta(m0), modo = claro ? 'claro' : 'cifrado';
    const ref = m0 && typeof m0.id === 'string' && m0.id ? m0 : {id: 'ficha-ilegible-' + (i + 1)};
    if (contenido !== 'completa') { w.exclusion(ref, modo, 'solo-texto'); continue; }
    // Se vuelve a leer la ficha: si cambió desde el recuento, se usa la actual.
    const m = typeof ref.id === 'string' && m0 === ref ? await anGetMeta(db, ref.id) : null;
    if (!m || !anValidMeta(m)) { w.exclusion(ref, modo, 'danado'); continue; }
    if (m.state !== 'cerrado') { w.exclusion(m, modo, 'a-medio-guardar'); continue; }
    try {
      if (claro) {
        const h = await anPlainHealth(db, m.id);
        if (!h.ok) { w.exclusion(m, modo, 'danado'); continue; }
        const chunks = [];
        for (let part = 0; part < h.m.plain.parts.length; part++)
          for (let n = 0; n < h.m.plain.parts[part].chunks; n++) chunks.push({part, n, blob: await anGetChunk(db, m.id, part, n)});
        await w.audioClaro(h.m, chunks);
      } else {
        if (!kAudio || !hid) { w.exclusion(m, modo, 'cifrado-sin-clave'); continue; }
        const h = await anAudioHealth(db, kAudio, hid, m.id);
        if (!h.ok) { w.exclusion(m, modo, 'danado'); continue; }
        const chunks = [];
        for (let part = 0; part < h.detail.parts.length; part++)
          for (let n = 0; n < h.detail.parts[part].chunks; n++) chunks.push({part, n, blob: await anGetChunk(db, m.id, part, n)});
        await w.audioCifrado(h.m, chunks);
      }
    } catch (e) {
      // El escritor agrega cada audio entero o nada: un fallo a mitad no deja medio audio en la copia.
      logDiag('Copia 2: un audio no entró (' + anErrName(e) + ').');
      w.exclusion(m, modo, 'danado');
    }
  }
  return k.total;
}
/*COPIA2-USO-END*/

/* K2: restauración experimental SOLO en una instalación vacía. No mezcla ni reemplaza.
   Dos lecturas: la primera autentica la copia entera; la segunda prepara las escrituras.
   El registro de recuperación contiene exclusivamente identificadores de datos NUEVOS. */
/*K2-START*/
const K2_JOURNAL = 'notasvoz.k2.restauracion.v1';
/* K2 de reemplazo: diario propio del reemplazo («respaldo» → «borrando» → «borrado») y marca «restauración en curso».
   La marca NO es copiaBusyN: bloquea el autobloqueo, las copias y cualquier otro reemplazo hasta que termina. */
const K2R_JOURNAL = 'notasvoz.k2.reemplazo.v1';
let k2ReplaceActive = false;
const k2ReplaceMark = () => k2ReplaceActive || localStorage.getItem(K2R_JOURNAL) !== null;
/* El borrador vacío que la app guarda sola al abrirse (sin texto, título, etiquetas, nota ni audio) no cuenta como dato. */
function k2DraftEmpty(raw){
  try{const d=JSON.parse(raw);return !!d&&typeof d==='object'&&!String(d.text||'').trim()&&!String(d.title||'').trim()&&
    !(Array.isArray(d.tags)&&d.tags.length)&&!d.cur&&!(d.conv&&d.conv.audioId)&&!(d.conv&&d.conv.editing);}catch(e){return false;}
}
function k2LocalEmpty(){
  if (vault.state !== 'off') return false;
  if (vault.records.any()) return false;   // los registros cifrados se consultan por su capa, donde sea que estén guardados
  const disk = globalThis.dictaVozAndroidStore?.disk || localStorage;
  for (let i=0;i<disk.length;i++){
    const name=disk.key(i);
    if (name===DRAFT && k2DraftEmpty(disk.getItem(name))) continue;
    if (name && name.startsWith('notasvoz.') && name !== K2_JOURNAL && name !== K2R_JOURNAL) return false;
  }
  return true;
}
async function k2StorageEmpty(){
  if (!k2LocalEmpty() || localStorage.getItem(K2_JOURNAL)) return false;
  const fresh=await anDb();
  if ((await anTx(fresh,['meta'],'readonly',t=>t.objectStore('meta').count())) ||
      (await anTx(fresh,['chunks'],'readonly',t=>t.objectStore('chunks').count()))) return false;
  return k2LocalEmpty();
}
async function k2ReadPlan(file,verified,key){
  let pos=0;
  const take=async n=>{
    if (!Number.isSafeInteger(n) || n<0 || pos+n>file.size) throw copiaError('Cortada');
    const bytes=new Uint8Array(await file.slice(pos,pos+n).arrayBuffer());
    if(bytes.length!==n) throw copiaError('Cortada');
    pos+=n;return bytes;
  };
  const u32=b=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);
  const u64=b=>Number(new DataView(b.buffer,b.byteOffset,b.byteLength).getBigUint64(0));
  const magic=await take(vaultEnc.encode(COPIA_MAGIC).length);
  if (vaultDec.decode(magic)!==COPIA_MAGIC) throw copiaError('NoEsCopia');
  const format=u32(await take(4)),n=u32(await take(4));
  if(n<2||n>COPIA_MAX_CABECERA)throw copiaError('Alterada');
  const h=JSON.parse(vaultDec.decode(await take(n)));
  if(format!==verified.formato||h.formato!==format||h.id!==verified.id||
     h.contenido!==verified.contenido||!Number.isSafeInteger(h.bloques)||
     h.bloques> COPIA_MAX_BLOQUES)throw copiaError('Alterada');
  const header=vaultParseHeader(JSON.stringify({v:1,id:h.id,pw:h.pw,rec:h.rec,bio:null}));
  const plan={header,records:new Map(),cfg:null,audios:[],chunks:[]};
  let current=null;
  for(let i=0;i<h.bloques;i++){
    const type=String.fromCharCode((await take(1))[0]),nameLen=u32(await take(4));
    if(nameLen<1||nameLen>COPIA_MAX_NOMBRE)throw copiaError('Alterada');
    const name=vaultDec.decode(await take(nameLen)),size=u64(await take(8)),start=pos;
    if(!Number.isSafeInteger(size)||size>COPIA_MAX_BLOQUE||pos+size>file.size)throw copiaError('Alterada');
    pos+=size;
    if(type==='R'||type==='C'||type==='M'||type==='P'){
      const bytes=new Uint8Array(await file.slice(start,pos).arrayBuffer());
      if(type==='R'){
        if(!/^[a-z0-9.-]{1,60}$/.test(name)||plan.records.has(name))throw copiaError('Alterada');
        const raw=vaultDec.decode(bytes);
        await vaultOpenRecord(key,h.id,name,raw);
        plan.records.set(name,raw);
      }else if(type==='C'){
        if(name!=='config'||plan.cfg)throw copiaError('Alterada');
        plan.cfg=JSON.parse(vaultDec.decode(await vaultOpen(key,JSON.parse(vaultDec.decode(bytes)),copiaAad(h.id,'config'))));
        if(!plan.cfg||typeof plan.cfg!=='object'||(plan.cfg.cfg!==null&&typeof plan.cfg.cfg!=='string')||
           (plan.cfg.generador!==null&&typeof plan.cfg.generador!=='string'))throw copiaError('Alterada');
      }else{
        const plain=type==='P' ? await copia2Open(key,h.id,'meta|'+name,bytes):bytes;
        const meta=JSON.parse(vaultDec.decode(plain));
        if(meta.id!==name||meta.state!=='cerrado'||!anValidMeta(meta)||
           (type==='P'&&!anPlainValidMeta(meta))||
           (type==='M'&&(!meta.key||!meta.sealed||meta.mode===AN_PLAIN_MODE)))throw copiaError('Alterada');
        if(plan.audios.some(m=>m.id===meta.id))throw copiaError('Alterada');
        current=meta;plan.audios.push(meta);
      }
    }else if(type==='A'||type==='B'){
      if(!current||type===(current.mode===AN_PLAIN_MODE?'A':'B'))throw copiaError('Alterada');
      const prefix=current.id+'|';
      if(!name.startsWith(prefix))throw copiaError('Alterada');
      const parts=name.slice(prefix.length).split('|');
      if(parts.length!==2||!/^(0|[1-9][0-9]*)$/.test(parts[0])||!/^(0|[1-9][0-9]*)$/.test(parts[1]))throw copiaError('Alterada');
      plan.chunks.push({type,name,id:current.id,part:Number(parts[0]),index:Number(parts[1]),start,size});
    }else if(type!=='I'&&type!=='F')throw copiaError('Alterada');
  }
  if(!plan.cfg||pos!==file.size||plan.audios.length!==verified.audios||
     plan.records.size!==verified.registros||plan.chunks.length!==verified.fragmentos)throw copiaError('Alterada');
  return plan;
}
/* Limpieza de un lote interrumpido. Solo se llama con el candado tomado (nadie más escribe) y sin cabecera.
   Lote formato 2: cada audio lleva su «firma» (fecha de creación y tamaño de la ficha restaurada); si la ficha que hay no coincide,
   no se borra NADA y se avisa. Los registros solo pueden ser nombres conocidos de la bóveda. Un lote desconocido o alterado no se toca. */
function k2ParseJournal(raw){
  const j=JSON.parse(raw);
  const bad=()=>{throw new Error('Lote de restauración desconocido o alterado; no se tocó.');};
  if(!j||(j.version!==2&&j.version!==3)||!Array.isArray(j.audios)||!Array.isArray(j.names)||j.audios.length>5000)bad();
  if(j.version===3&&(!Array.isArray(j.preexisting)||j.preexisting.length>5000||j.preexisting.some(x=>typeof x!=='string')))bad();
  const known=new Set(Object.values(VAULT_KEYS)),ids=new Set(),names=new Set();
  for(const a of j.audios){
    if(!a||typeof a.id!=='string'||!a.id||a.id.length>64||ids.has(a.id)||!Number.isFinite(a.createdAt)||!anIsInt(a.bytes))bad();
    ids.add(a.id);
  }
  for(const n of j.names){ if(typeof n!=='string'||!known.has(n)||names.has(n))bad(); names.add(n); }
  return j;
}
async function k2Rollback(){
  const raw=localStorage.getItem(K2_JOURNAL);
  if(!raw||(globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER))return false; // cabecera escrita = confirmación
  if(!(await vaultTakeTabLock())||vault.readOnly)throw new Error('Sin el candado de pestaña no se limpia nada.');
  const j=k2ParseJournal(raw);
  const db=await anDb();
  // Primero comprobar TODO; recién después borrar.
  // Deshacer distingue lo que creó el lote de lo que YA existía (diario v3): un id que ya existía nunca se borra.
  const before=new Set(j.version===3?j.preexisting:[]);
  const mine=j.audios.filter(a=>!before.has(a.id));
  for(const a of mine){
    const m=await anGetMeta(db,a.id);
    if(m&&(m.createdAt!==a.createdAt||m.bytes!==a.bytes))throw new Error('Un audio del lote no coincide con lo restaurado; no se tocó nada.');
  }
  for(const a of mine) await anDelete(db,a.id);
  for(const name of j.names) await vault.records.remove(name);
  localStorage.removeItem(CKEY);localStorage.removeItem(GKEY);   // la instalación estaba vacía antes de restaurar
  localStorage.removeItem(K2_JOURNAL);
  return true;
}
async function k2RestoreEmpty(file,secret){
  if(!(file instanceof Blob)||!secret)throw new Error('Seleccioná una copia y escribí su contraseña o código.');
  if(vaultBusy()||convSaving||copiaBusyN||k2ReplaceActive)throw new Error('Primero terminá de grabar, transcribir o guardar.');
  if(!globalThis.navigator?.locks?.request)throw new Error('Este navegador no permite impedir escrituras de otra pestaña.');
  // Candado ANTES de cualquier limpieza o escritura: desde acá ninguna otra pestaña puede escribir (candado universal).
  if(!(await vaultTakeTabLock())||vault.readOnly||vault.otherTab)throw new Error('Cerrá las otras pestañas antes de restaurar.');
  // El borrador vacío de arranque (sin bóveda, pasa directo) no debe quedar en claro junto a la bóveda restaurada.
  try{const d=vaultStore.getItem(DRAFT);if(d!==null&&k2DraftEmpty(d))await vaultStore.removeItem(DRAFT);}catch(e){}
  // Mientras se restaura, esta misma pestaña tampoco escribe (borrador, ajustes): solo escribe el restaurador.
  vault.otherTab=true;
  try{return await k2RestoreLocked(file,secret);}
  catch(e){vault.otherTab=false;throw e;}   // si terminó bien, la pantalla se recarga y el candado se vuelve a tomar
}
async function k2RestoreLocked(file,secret){
  if(localStorage.getItem(K2_JOURNAL))await k2Rollback();
  if(!(await k2StorageEmpty()))throw new Error('Esta instalación ya contiene datos o ajustes. No se mezcló ni reemplazó nada.');
  const open=h=>copiaOpenWithSecret(h,secret);
  const verified=await copia2Verify(file,open);  // primera pasada: autenticar archivo COMPLETO
  // Revisión externa 17/11: una copia formato 2 incompleta (con exclusiones) no se restaura como si estuviera entera.
  if(verified.exclusiones>0)throw new Error('Esta copia está INCOMPLETA ('+copia2Describe(verified)+'). Por ahora no se restaura; no se escribió nada.');
  if(!(await k2StorageEmpty()))throw new Error('Aparecieron datos mientras se verificaba la copia. No se escribió nada.');
  const {key,audioKey}=await open((await k2Header(file)));
  const plan=await k2ReadPlan(file,verified,key);
  if(!(await k2StorageEmpty()))throw new Error('La instalación dejó de estar vacía. No se escribió nada.');
  const db=await anDb();
  // Un id de la copia que ya está guardado se rechaza ANTES de escribir: nunca se pisa un audio que ya existía.
  const preexisting=[];
  for(const m of plan.audios) if(await anGetMeta(db,m.id)) preexisting.push(m.id);
  if(preexisting.length)throw new Error('Un audio de la copia repite el identificador de uno que ya está guardado. No se escribió nada.');
  // A11: un audio que estaba sin cifrar en la copia se cifra al restaurar con la clave de la copia; nunca se escribe descifrado.
  const sealedOf=new Map();
  for(const m of plan.audios) if(anIsPlainMeta(m)) sealedOf.set(m.id,await anNewCek(audioKey,plan.header.id,m.id));
  const asSealed=async(m,state)=>{
    const k=sealedOf.get(m.id);
    if(!k)return {...m,state};
    const parts=m.plain.parts.map(p=>({mime:p.mime,chunks:p.chunks,bytes:p.bytes,ms:p.ms,origin:p.origin,complete:true,...(p.name!=null?{name:p.name}:{})}));
    return {id:m.id,state,createdAt:m.createdAt,bytes:m.bytes,parts:m.parts,key:k.box,sealed:await anSealDetail(audioKey,plan.header.id,m.id,{parts})};
  };
  const journal={version:3,audios:plan.audios.map(m=>({id:m.id,createdAt:m.createdAt,bytes:m.bytes})),names:[...plan.records.keys()],preexisting};
  k2ParseJournal(JSON.stringify(journal));   // IDs repetidos o registros desconocidos: la copia está alterada, no se escribe nada
  localStorage.setItem(K2_JOURNAL,JSON.stringify(journal));
  if(localStorage.getItem(K2_JOURNAL)!==JSON.stringify(journal))throw new Error('No pudo confirmarse el lote de restauración.');
  let committed=false;
  try{
    for(const meta of plan.audios) await anPutMeta(db,await asSealed(meta,'importando'));
    for(const c of plan.chunks){
      const bytes=new Uint8Array(await file.slice(c.start,c.start+c.size).arrayBuffer());
      if(c.type==='B'){
        // Decisión de Ignacio (A11): lo que estaba sin cifrar se cifra al restaurar. El fragmento se abre, se comprueba contra su huella
        // y se vuelve a cifrar con la clave del audio antes de tocar el almacenamiento: al disco solo llega texto cifrado.
        const plain=await copia2Open(key,plan.header.id,'chunk|'+c.name,bytes);
        const owner=plan.audios.find(m=>m.id===c.id),hash=anB64(new Uint8Array(await crypto.subtle.digest('SHA-256',plain)));
        if(!owner||!owner.plain||hash!==(owner.plain.parts[c.part]||{hashes:[]}).hashes[c.index])throw new Error('Un fragmento de audio de la copia no coincide con su huella; no se restauró.');
        const blob=await anSealChunk(sealedOf.get(c.id).cek,plan.header.id,c.id,c.part,c.index,plain);
        plain.fill(0);
        await anPutChunk(db,c.id,c.part,c.index,blob);
        continue;
      }
      await anPutChunk(db,c.id,c.part,c.index,new Blob([bytes],{type:'application/octet-stream'}));
    }
    for(const meta of plan.audios){
      const closed=await asSealed(meta,'cerrado');
      await anPutMeta(db,closed);
      const health=await anAudioHealth(db,audioKey,plan.header.id,meta.id);
      if(!health.ok)throw new Error('El audio '+meta.id+' no se guardó íntegro.');
    }
    for(const [name,raw] of plan.records){
      await vault.records.set(name,raw);
      if(vault.records.get(name)!==raw)throw new Error('Registro sin confirmar.');
    }
    if(plan.cfg.cfg!==null)localStorage.setItem(CKEY,plan.cfg.cfg);
    if(plan.cfg.generador!==null)localStorage.setItem(GKEY,plan.cfg.generador);
    // Punto de confirmación: todos los registros y audios ya fueron escritos y verificados.
    const serialized=JSON.stringify(plan.header);
    await (globalThis.dictaVozAndroidStore?.disk || localStorage).setItem(VAULT_HEADER,serialized);
    if((globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER)!==serialized)throw new Error('Cabecera sin confirmar.');
    committed=true;
    try{localStorage.removeItem(K2_JOURNAL)}catch(e){}
    try{localStorage.removeItem(K2R_JOURNAL)}catch(e){}
    return verified;
  }catch(e){
    // Confirmación clara: si la cabecera quedó escrita completa, la restauración SÍ terminó (aunque fallara algo después).
    let header=null;try{header=(globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER)}catch(e2){}
    if(!committed&&header===JSON.stringify(plan.header)){try{localStorage.removeItem(K2_JOURNAL)}catch(e3){}try{localStorage.removeItem(K2R_JOURNAL)}catch(e3){}return verified;}
    if(!committed&&header!==null)throw new Error('Restauración en estado dudoso: no borres los datos del sitio y recargá DictaVoz. '+((e&&e.message)||''));
    if(!committed)try{await k2Rollback()}catch(cleanup){throw new Error('Restauración no confirmada; no borres los datos del sitio. Reintentá desde esta pestaña. '+cleanup.message);}
    throw e;
  }
}
async function k2Header(file){
  const magic=vaultEnc.encode(COPIA_MAGIC).length;
  const first=new Uint8Array(await file.slice(magic+4,magic+8).arrayBuffer());
  if(first.length!==4)throw copiaError('Cortada');
  const length=new DataView(first.buffer).getUint32(0);
  if(length<2||length>COPIA_MAX_CABECERA)throw copiaError('Alterada');
  return JSON.parse(vaultDec.decode(new Uint8Array(await file.slice(magic+8,magic+8+length).arrayBuffer())));
}
async function k2ResumeCleanup(){
  try{
    if(!localStorage.getItem(K2_JOURNAL))return;
    if(!(await vaultTakeTabLock())||vault.otherTab)return;   // solo la pestaña con el candado limpia
    if((globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER)){localStorage.removeItem(K2_JOURNAL);return;}
    await k2Rollback();
  }catch(e){console.warn('K2: el lote interrumpido se conserva para recuperación, sin publicar datos.',e&&e.name);}
}
void k2ResumeCleanup();
/* ---------- K2 de reemplazo: restaurar una copia sobre una instalación que YA tiene datos ----------
   El todo o nada lo garantiza el respaldo previo, no el almacenamiento. Orden fijo, sin atajos:
   1) comprobar la copia entera y mirar qué se perdería; 2) primera confirmación; 3) respaldo previo completo, comprobado y descargado;
   4) segunda confirmación; 5) diario «borrando» → borrado guiado → diario «borrado» (reanudable); 6) restauración con el código de K2 vacío.
   Un respaldo previo con exclusiones (audios dañados, sin cifrar, datos apartados) se rechaza antes de borrar nada. */
const K2R_PHASES = ['respaldo', 'borrando', 'borrado'];
function k2rParse(raw){
  const j = JSON.parse(raw);
  if (!j || j.version !== 1 || !K2R_PHASES.includes(j.phase) || !Number.isFinite(j.started)) throw new Error('Diario de reemplazo desconocido o alterado; no se tocó nada.');
  return j;
}
function k2rSet(phase, started, previo){
  const raw = JSON.stringify({version: 1, phase, started, previo: previo || null});
  localStorage.setItem(K2R_JOURNAL, raw);
  if (localStorage.getItem(K2R_JOURNAL) !== raw) throw new Error('No pudo confirmarse el diario del reemplazo.');
  return JSON.parse(raw);
}
const k2rCancelled = () => Object.assign(new Error('Cancelaste: no se cambió nada.'), {cancelled: true});
/* Espacio: lo que se necesita (el tamaño de la copia con margen) contra lo libre MÁS lo que el borrado libera. Sin poder medir, no se sigue. */
function k2SpaceCheck(m){
  if (!m || ![m.quota, m.usage, m.freed, m.need].every(x => Number.isFinite(x) && x >= 0)) return {ok: false, free: null, need: m && m.need, why: 'No se pudo medir el espacio libre del navegador.'};
  const free = m.quota - m.usage + m.freed;
  return {ok: free >= m.need, free, need: m.need, why: free >= m.need ? '' : 'No hay espacio suficiente para restaurar la copia: hacen falta ' + mb(m.need) + ' y hay ' + mb(Math.max(0, free)) + '.'};
}
async function k2LegacyInfo(){
  return {count: 0, bytes: 0};
}
async function k2CurrentBytes(){
  const modern = await anListMeta(await anDb());
  return vault.records.bytes() + modern.reduce((t, m) => t + (m.bytes || 0), 0) + (await k2LegacyInfo()).bytes;
}
async function k2Space(verified){
  const need = Math.ceil(verified.bytes * 1.1) + 262144;
  const nativeDisk = globalThis.dictaVozAndroidStore;
  if (nativeDisk) return k2SpaceCheck({quota: await nativeDisk.freeBytes(), usage: 0, freed: await k2CurrentBytes(), need});
  const e = globalThis.navigator && navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
  return k2SpaceCheck({quota: e && e.quota, usage: e && e.usage, freed: await k2CurrentBytes(), need});
}
/* Qué se perdería: notas más nuevas que la copia o que la copia no tiene, audios que la copia no tiene, audio antiguo (que ninguna copia lleva). */
async function k2Compare(plan, verified, key){
  const inCopy = new Set(), raw = plan.records.get('conversaciones');
  if (raw) { try { for (const e of (JSON.parse(await vaultOpenRecord(key, plan.header.id, 'conversaciones', raw)).entries || [])) inCopy.add(e.id); } catch (e) {} }
  let now = []; try { now = (JSON.parse(vaultStore.getItem(CONV_KEY)) || {}).entries || []; } catch (e) {}
  const t = e => Math.max(Number.isFinite(e.savedAt) ? e.savedAt : 0, Number.isFinite(e.textEditedAt) ? e.textEditedAt : 0);
  const newer = now.filter(e => t(e) > verified.creado), missing = now.filter(e => !inCopy.has(e.id));
  const lost = now.filter(e => t(e) > verified.creado || !inCopy.has(e.id));
  const cur = await anListMeta(await anDb()), copyIds = new Set(plan.audios.map(m => m.id));
  const legacy = await k2LegacyInfo();
  return {
    copiaCreada: verified.creado, copiaId: verified.id, copiaFormato: verified.formato, copiaNotas: verified.notas, copiaAudios: verified.audios, copiaBytes: verified.bytes,
    otraInstalacion: !vault.header || vault.header.id !== verified.id, protegidaAhora: vault.state === 'open',
    notasActuales: now.length, notasNuevas: newer.length, notasSinCopia: missing.length, notasPerdidas: lost.length,
    audiosActuales: cur.length, audiosSinCopia: cur.filter(m => !copyIds.has(m.id)).length, audiosRepetidos: cur.filter(m => copyIds.has(m.id)).length,
    audiosSinCifrarAhora: cur.filter(anIsPlainMeta).length, audioAntiguo: legacy.count, audiosSinCifrarEnCopia: verified.claro || 0
  };
}
function k2ReplaceText(i){
  const n = (x, one, many) => x === 1 ? '1 ' + one : x + ' ' + many;
  const out = ['La copia es del ' + convStamp(i.copiaCreada) + (i.copiaNotas != null ? ' y trae ' + n(i.copiaNotas, 'nota', 'notas') : '') + ' y ' + n(i.copiaAudios, 'audio', 'audios') + '.',
    i.otraInstalacion ? 'ATENCIÓN: esta copia viene de OTRA instalación (otro identificador).' : 'Esta copia es de esta misma instalación.',
    'Se va a BORRAR todo lo que hay ahora y a reemplazarlo por la copia. Se perdería:',
    '· ' + n(i.notasPerdidas, 'nota más nueva o ausente en la copia', 'notas más nuevas o ausentes en la copia') + ' (de ' + i.notasActuales + ' notas actuales; ' + i.notasNuevas + ' posteriores a la copia, ' + i.notasSinCopia + ' que la copia no tiene)',
    '· ' + n(i.audiosSinCopia, 'audio que la copia no tiene', 'audios que la copia no tiene') + (i.audiosRepetidos ? ' (y ' + n(i.audiosRepetidos, 'audio con el mismo identificador será reemplazado', 'audios con el mismo identificador serán reemplazados') + ' por el de la copia)' : '')];
  if (i.audioAntiguo) out.push('· ' + n(i.audioAntiguo, 'audio antiguo', 'audios antiguos') + ': ninguna copia los lleva, NO se podrían recuperar ni con el respaldo previo');
  out.push('Al terminar, la contraseña y el código de recuperación de la COPIA pasan a ser los de esta instalación; los actuales dejan de servir.');
  if (i.audiosSinCifrarEnCopia) out.push('Los ' + i.audiosSinCifrarEnCopia + ' audios que la copia tiene sin cifrar se guardan CIFRADOS.');
  return out.join('\n');
}
/* Respaldo previo: completo o nada. Devuelve la copia ya comprobada; si saldría con exclusiones, lanza antes de borrar. */
/* Huella lógica del inventario moderno. Nunca incluye ni borra audios históricos
   por accidente; las fichas modernas se reexaminan antes y después del respaldo
   y otra vez justo antes del borrado K2. */
async function k2AudioInventory(){
  const kinds=await anStoredKinds();
  if(kinds===null)throw new Error('No se pudo revisar el inventario de audios. No se borró nada.');
  return JSON.stringify(kinds.metas.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))));
}
async function k2PriorBackup(ui){
  const audioInventory=await k2AudioInventory();
  const open = vault.state === 'open', kinds = await anStoredKinds();
  if (kinds === null) throw new Error('No se pudieron leer los audios guardados: no se puede asegurar el respaldo previo. No se borró nada.');
  const gaps = [];
  // Solo las fichas cifradas requieren la bóveda abierta. Las fichas P2 sin cifrar
  // se incluyen en un respaldo de formato 2 que SÍ cifra el audio en el archivo.
  if (!open && kinds.cifrados > 0) gaps.push('hay audios cifrados que solo se pueden copiar con la protección abierta');
  if (vault.frozen.size || vault.damaged.length || vault.records.quarantined()) gaps.push('hay datos dañados o apartados que el respaldo no puede incluir');
  if (gaps.length) throw new Error('El respaldo previo saldría INCOMPLETO (' + gaps.join('; ') + '). No se borró nada.');
  let pw = null;
  if (!open) { pw = await ui.backupPassword(); if (!pw) throw k2rCancelled(); }
  const made = await copiaMake(pw, {completa: true});
  // El respaldo no es suficiente por el solo hecho de superar su verificación
  // criptográfica: TODOS los audios actuales deben figurar en su inventario.
  const expectedFormat = kinds.claros ? 2 : 1;
  const missing = made.r.audios !== kinds.total || made.r.formato !== expectedFormat ||
    (expectedFormat === 2 && (made.r.claro !== kinds.claros || made.r.exclusiones !== 0));
  if (made.omitidos || made.faltan.sinCifrar || missing)
    throw new Error('El respaldo previo salió INCOMPLETO: había ' + kinds.total + ' audios en la biblioteca y se incluyeron ' +
      made.r.audios + '. No se borró nada.');
  if(await k2AudioInventory()!==audioInventory)
    throw new Error('Los audios cambiaron mientras se preparaba el respaldo previo. No se borró nada.');
  return {...made,audioInventory};
}
/* Borrado guiado. Solo con el candado tomado, el diario en «borrando» y el respaldo previo ya hecho. Se puede repetir entero. */
async function k2rWipe(){
  const db = await anDb();
  await anTx(db, ['meta', 'chunks'], 'readwrite', t => { t.objectStore('meta').clear(); t.objectStore('chunks').clear(); });
  await purgeLegacyAudioDb();
  await vault.records.clear();
  const disk = globalThis.dictaVozAndroidStore?.disk || localStorage;
  const names = [];
  for (let i = 0; i < disk.length; i++) { const k = disk.key(i); if (k && k.startsWith('notasvoz.') && k !== K2R_JOURNAL && k !== VAULT_HEADER && !vault.records.owns(k)) names.push(k); }
  for (const k of names) await disk.removeItem(k);
  await (globalThis.dictaVozAndroidStore?.disk || localStorage).removeItem(VAULT_HEADER);
  vault.state = 'off'; vault.header = null; vault.key = null; vault.audioKey = null; vault.cache = new Map(); vault.pending.clear();
  vault.frozen.clear(); vault.damaged = []; vault.leftovers = [];
  if (!(await k2StorageEmpty())) throw new Error('El borrado no quedó completo.');
}
/* ui: {progress(texto), confirm(paso, info, nombreRespaldo) → bool, saveBackup(file), backupPassword() → texto|null} */
async function k2Replace(file, secret, ui){
  if (!(file instanceof Blob) || !secret) throw new Error('Seleccioná una copia y escribí su contraseña o código.');
  if (k2ReplaceActive) throw new Error('Ya hay un reemplazo en curso.');
  const pending = localStorage.getItem(K2R_JOURNAL) !== null ? k2rParse(localStorage.getItem(K2R_JOURNAL)) : null;
  if (!pending && vault.state !== 'open' && vault.state !== 'off') throw new Error('Desbloqueá DictaVoz con tu contraseña antes de reemplazar.');
  if (vaultBusy() || convSaving || copiaBusyN || anBusyN>0 || recording || feeding) throw new Error('Primero terminá de grabar, transcribir o guardar.');
  if (!globalThis.navigator?.locks?.request) throw new Error('Este navegador no permite impedir escrituras de otra pestaña.');
  if (!(await vaultTakeTabLock()) || vault.readOnly || vault.otherTab) throw new Error('Cerrá las otras pestañas antes de reemplazar.');
  if (vaultBusy() || convSaving || copiaBusyN || anBusyN>0 || recording || feeding)
    throw new Error('Se inició una grabación o guardado mientras se tomaba el candado. No se reemplazó nada.');
  const say = t => { try { ui.progress(t); } catch (e) {} };
  k2ReplaceActive = true;   // la marca: desde acá no se autobloquea, no se crean ni comprueban copias, no empieza otro reemplazo
  let journal = pending, info = null, destroyed = false;   // destroyed: el borrado ya empezó (desde ahí esta pestaña queda sin escribir hasta recargar)
  try {
    if (vault.state === 'open') { await vault.flush(); if (vault.pending.size) throw new Error('Hay cambios que todavía no se pudieron guardar cifrados. No se hizo nada.'); }
    vault.otherTab = true;   // esta pestaña tampoco escribe (borrador, ajustes) mientras dura el reemplazo
    if (!journal) {
      journal = k2rSet('respaldo', Date.now());
      say('Comprobando la copia entera…');
      const open = h => copiaOpenWithSecret(h, secret);
      const verified = await copia2Verify(file, open);
      if (verified.exclusiones > 0) throw new Error('Esta copia está INCOMPLETA (' + copia2Describe(verified) + '). Por ahora no se restaura; no se cambió nada.');
      const {key} = await open(await k2Header(file));
      const plan = await k2ReadPlan(file, verified, key);
      info = await k2Compare(plan, verified, key);
      const space = await k2Space(verified);
      if (!space.ok) throw new Error(space.why + ' No se cambió nada.');
      if (!(await ui.confirm(1, info))) throw k2rCancelled();
      say('Creando y comprobando el respaldo previo…');
      const made = await k2PriorBackup(ui);
      await ui.saveBackup(made.file);
      if (!(await ui.confirm(2, info, made.file.name))) throw k2rCancelled();
      // El usuario pudo dejar la confirmación abierta; nada puede borrarse si
      // la biblioteca ganó, perdió o cambió una ficha desde el respaldo previo.
      if(await k2AudioInventory()!==made.audioInventory)
        throw new Error('Los audios cambiaron después del respaldo previo. Cancelá la restauración y volvé a intentar; no se borró nada.');
      journal = k2rSet('borrando', journal.started, {name: made.file.name, bytes: made.file.size});
      say('Borrando lo que había…');
      destroyed = true;
      await k2rWipe();
      journal = k2rSet('borrado', journal.started, journal.previo);
    } else if (journal.phase === 'respaldo') {
      throw new Error('Quedó un reemplazo sin empezar. Recargá DictaVoz.');
    } else {
      if (journal.phase === 'borrando') {
        if (!(await ui.confirm('retomar', info, journal.previo && journal.previo.name))) throw k2rCancelled();
        say('Terminando el borrado…');
        destroyed = true;
        await k2rWipe();
        journal = k2rSet('borrado', journal.started, journal.previo);
      }
    }
    say('Restaurando la copia…');
    destroyed = true;
    const summary = await k2RestoreLocked(file, secret);
    return {summary, info};
  } catch (e) {
    // Antes del borrado no se tocó nada: se limpia el diario y esta pestaña vuelve a escribir.
    if (journal && journal.phase === 'respaldo') { try { localStorage.removeItem(K2R_JOURNAL); } catch (x) {} }
    if (!destroyed && journal && (journal.phase === 'respaldo' || journal.phase === 'borrando' || journal.phase === 'borrado')) vault.otherTab = false;
    throw e;
  } finally { k2ReplaceActive = false; }
}
/* Al abrir: un diario «respaldo» (corte antes de borrar) se limpia solo; «borrado» con la cabecera ya escrita significa que la restauración terminó. */
async function k2rBoot(){
  try {
    const raw = localStorage.getItem(K2R_JOURNAL);
    if (!raw) return;
    const j = k2rParse(raw);
    if (!(await vaultTakeTabLock()) || vault.otherTab) return;
    if (j.phase === 'respaldo') { localStorage.removeItem(K2R_JOURNAL); return; }
    if (j.phase === 'borrado' && (globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER)) localStorage.removeItem(K2R_JOURNAL);   // cabecera escrita = restauración confirmada (igual que K2)
  } catch (e) { console.warn('K2: el diario de reemplazo se conserva para recuperación.', e && e.name); }
}
void k2rBoot();
/*K2-END*/



/* ---------- Copia cifrada en uso (K1): solo lee lo guardado; nunca escribe ni borra ---------- */
/*COPIA-USO-START*/
let copiaBusyN = 0;
const copiaEl = id => document.getElementById(id);
const copiaSay = t => { copiaEl('copiaMsg').textContent = t || ''; };
function copiaSummary(r){
  const out = ['creada el ' + convStamp(r.creado)];
  if (Number.isInteger(r.cuadernos)) out.push(r.cuadernos === 1 ? '1 cuaderno' : r.cuadernos + ' cuadernos');
  if (Number.isInteger(r.notas)) out.push(r.notas === 1 ? '1 nota' : r.notas + ' notas');
  out.push(r.contenido === 'completa' ? (r.audios === 1 ? '1 audio incluido y cifrado en la copia' : r.audios + ' audios incluidos y cifrados en la copia') : 'solo texto, sin audios');
  out.push('archivo de ' + (r.bytes < 104858 ? Math.max(1, Math.round(r.bytes / 1024)) + ' KB' : mb(r.bytes)));
  return out.join(' · ');
}
/* Pide un dato secreto en el formulario propio de la copia. Devuelve null si se cancela. */
function copiaAsk(title){
  return new Promise(resolve => {
    const f = copiaEl('copiaClaveForm'), input = copiaEl('copiaClave');
    f.hidden = false; copiaEl('copiaClaveTitle').textContent = title; input.value = ''; input.focus();
    const done = value => { f.hidden = true; f.onsubmit = null; copiaEl('copiaClaveCancel').onclick = null; input.value = ''; resolve(value); };
    f.onsubmit = ev => { ev.preventDefault(); done(input.value); };
    copiaEl('copiaClaveCancel').onclick = () => done(null);
  });
}
/* Audios por nota para una copia completa. Cada audio se comprueba entero antes de entrar: uno dañado o a medio
   guardar no entra (se cuenta y se avisa), así la copia siempre pasa su propia comprobación.
   El formato 1 solo lleva audios cifrados: los audios sin cifrar del ensayo P2 no entran y se cuentan aparte
   (sinCifrar), para no confundirlos con audios dañados ni presentar la copia como completa. */
async function copiaAudios(w){
  if (!anUsable()) return {omitidos: 0, sinCifrar: 0};
  const n = await anStoredCount();
  if (n === null) throw new Error('no se pudieron leer los audios guardados');
  if (n === 0) return {omitidos: 0, sinCifrar: 0};
  const db = await anDb(), hid = vault.header.id, kAudio = vault.audioKey; let omitidos = 0, sinCifrar = 0;
  for (const m of await anListMeta(db)) {
    if (anIsPlainMeta(m)) { sinCifrar++; continue; }
    try {
      if (!anValidMeta(m) || m.state !== 'cerrado' || !m.key || !m.sealed || m.parts < 1) throw new Error('ficha');
      const cek = await anOpenCek(kAudio, hid, m.id, m.key), detail = await anOpenDetail(kAudio, hid, m.id, m.sealed), chunks = [];
      if (detail.parts.length !== m.parts) throw new Error('partes');
      for (let part = 0; part < detail.parts.length; part++) {
        const blobs = await anPartChunks(db, m.id, part); let bytes = 0;
        if (blobs.length !== detail.parts[part].chunks) throw new Error('fragmentos');
        for (let i = 0; i < blobs.length; i++) { const plain = await anOpenChunk(cek, hid, m.id, part, i, blobs[i]); bytes += plain.length; plain.fill(0); chunks.push({part, n: i, blob: blobs[i]}); }
        if (bytes !== detail.parts[part].bytes) throw new Error('tamaño');
      }
      await w.audio(m, chunks);
    } catch (e) { omitidos++; logDiag('Copia cifrada: un audio no entró en la copia (' + anErrName(e) + ').'); }
  }
  if (sinCifrar) logDiag('Copia cifrada: ' + sinCifrar + ' audio(s) sin cifrar no entran en el formato 1.');
  return {omitidos, sinCifrar};
}
/* Texto de lo que la copia NO lleva. Vacío solo si no falta nada. */
function copiaFaltantes(omitidos, sinCifrar, completa){
  const out = [];
  if (omitidos) out.push(omitidos === 1 ? 'un audio dañado o a medio guardar no entró en la copia' : omitidos + ' audios dañados o a medio guardar no entraron en la copia');
  if (sinCifrar) out.push((sinCifrar === 1 ? 'un audio guardado sin cifrar no entró' : sinCifrar + ' audios guardados sin cifrar no entraron') +
    (completa ? ' (este tipo de copia solo lleva audios cifrados)' : ''));
  return out.length ? 'Atención, la copia NO está completa: ' + out.join('; ') + '.\n' : '';
}
/* Arma la copia y la comprueba entera con las claves ya abiertas. No descarga ni toca el estado de «ocupado»: lo usan copiaCreate
   y el respaldo previo del reemplazo (K2). completa: solo cuenta con la protección abierta. Los avisos sin excepción llevan .plain. */
async function copiaMake(filePassword, opts){
  if (vault.state !== 'off' && vault.state !== 'open') throw Object.assign(new Error(''), {plain: true, silent: true});
  const abierta = vault.state === 'open', completa = !!opts.completa;
  let header, key;
  if (abierta) {
    await vault.flush();
    if (vault.pending.size) throw Object.assign(new Error('Hay cambios que todavía no se pudieron guardar cifrados. No se creó la copia.'), {plain: true});
    header = vault.header; key = vault.key;
  } else {
    if (vault.nativeStorage) {
      await vault.flush();
      if (Object.keys(VAULT_KEYS).some(k => !vault.saved(k)))
        throw Object.assign(new Error('Hay cambios todavía sin confirmar. No se creó la copia.'), {plain: true});
    }
    copiaSay('Preparando la contraseña de la copia…');
    const c = await vaultCreate(filePassword);
    try { key = await vaultImportDataKey(c.dek); } finally { c.dek.fill(0); }
    header = c.header;
  }
  copiaSay('Armando la copia…');
  const kinds=await anStoredKinds();
  if(kinds === null)throw new Error('no se pudieron leer los audios guardados');
  // En esta beta el formato 2 (compatible con K2) incluye los audios sin cifrar, cifrándolos dentro del archivo.
  // Sin audios sin cifrar se conserva sin modificaciones el formato 1 ya publicado.
  const withPlain=completa && kinds.claros>0;
  const now = Date.now(), w = withPlain
    ? copia2Writer(header,key,'completa',now)
    : copiaWriter(header,key,completa?'completa':'solo-texto',now);
  if (abierta) { for (const [name, raw] of vault.records.all()) await w.registro(name, raw); }
  else for (const [k, name] of Object.entries(VAULT_KEYS)) { const plain = vaultStore.getItem(k); if (plain !== null) await w.registro(name, await vaultSealRecord(key, header.id, name, plain)); }
  await w.config({cfg: localStorage.getItem(CKEY), generador: localStorage.getItem(GKEY)});
  let omitidos=0, faltan={omitidos:0,sinCifrar:0}, blob;
  if(withPlain){
    const total=await copia2Audios(w,'completa',{kAudio:abierta?vault.audioKey:null,hid:abierta?vault.header.id:null});
    blob=await w.finish(total);
  }else{
    faltan = completa && abierta ? await copiaAudios(w) : {omitidos:0,sinCifrar:kinds.claros};
    omitidos=faltan.omitidos;blob=await w.finish();
  }
  const file = new File([blob], copiaName(now), {type:'application/octet-stream'});
  copiaSay('Comprobando la copia…');
  const r = withPlain
    ? await copia2Verify(file,async()=>({key,audioKey:abierta?vault.audioKey:null}))
    : await copiaVerify(file,async()=>({key,audioKey:abierta?vault.audioKey:null}));
  if(withPlain){omitidos=r.exclusiones;faltan={omitidos:r.exclusiones,sinCifrar:0};}
  return {file,r,abierta,completa,omitidos,faltan,now};
}
/* Crea la copia. filePassword: solo con la protección apagada (contraseña elegida para el archivo). */
async function copiaCreate(filePassword){
  if (copiaBusyN) return null;
  if (vaultBusy() || convSaving || k2ReplaceMark()) { copiaSay('Primero terminá de grabar, transcribir o guardar (o de reemplazar con una copia).'); return null; }
  if (vault.state !== 'off' && vault.state !== 'open') return null;
  copiaBusyN++;
  try {
    const {file, r, abierta, completa, omitidos, faltan} = await copiaMake(filePassword, {completa: copiaEl('copiaCompleta').checked});
    const nativeExport = typeof androidFileExporter === 'function' && !!androidFileExporter();
    await download(file);
    document.dispatchEvent(new CustomEvent('dictavoz:copia-creada'));   // U16: Ajustes anota la fecha; este bloque no escribe nada
    logDiag('Copia cifrada: creada · ' + r.contenido + ' · ' + r.registros + ' registros · ' + r.audios + ' audios · ' + r.bytes + ' bytes' + (omitidos ? ' · ' + omitidos + ' audios omitidos' : '') + (faltan.sinCifrar ? ' · ' + faltan.sinCifrar + ' sin cifrar no incluidos' : ''));
    copiaSay('Copia creada y comprobada: ' + copiaSummary(r) + '.\n' +
      copiaFaltantes(omitidos, faltan.sinCifrar, completa) +
      (vault.frozen.size ? 'Atención: hay datos dañados en este navegador que la copia no pudo incluir.\n' : '') +
      (nativeExport
        ? 'Archivo guardado y confirmado («' + file.name + '»). '
        : 'Se solicitó la descarga de «' + file.name + '». Buscalo en Descargas: si no aparece, no tenés una copia fuera de la aplicación. ') +
      (abierta ? 'Se abre con tu contraseña actual o con tu código de recuperación (aunque después cambies la contraseña).' : 'Se abre solo con la contraseña que acabás de elegir.') +
      '\nPara confirmar que la descarga terminó bien, tocá «Verificar una copia» y elegí ese archivo. Guardalo fuera del celular.');
    return file;
  } catch (e) {
    if (e && e.code === 'DV_EXPORT_CANCEL') { copiaSay('No se guardó la copia (se canceló la elección de carpeta).'); return null; }
    if (e && e.plain) { if (e.message) copiaSay(e.message); return null; }
    logDiag('Copia cifrada: no se creó (' + anErrName(e) + ')');
    copiaSay('No se pudo crear la copia (' + ((e && e.message) || 'error') + '). No se cambió nada de lo guardado.');
    return null;
  } finally { copiaBusyN = Math.max(0, copiaBusyN - 1); }
}
/* Comprueba un archivo elegido por el usuario. No restaura ni guarda nada. */
async function copiaCheck(file){
  if (copiaBusyN || !file) return null;
  if (vaultBusy() || convSaving || k2ReplaceMark()) { copiaSay('Primero terminá de grabar, transcribir o guardar.'); return null; }
  copiaBusyN++;
  try {
    copiaSay('Leyendo «' + file.name + '»…');
    let last = 0;
    const r = await copia2Verify(file, async h => {
      const secret = await copiaAsk('Contraseña o código de recuperación de esta copia');
      if (secret === null) throw copiaError('Cancelada');
      copiaSay('Abriendo la copia…');
      return copiaOpenWithSecret(h, secret);
    }, (pos, size) => { const now = Date.now(); if (now - last > 400) { last = now; copiaSay('Comprobando la copia… ' + Math.floor(pos / size * 100) + ' %'); } });
    logDiag('Copia cifrada: comprobada · ' + r.registros + ' registros · ' + r.audios + ' audios · ' + r.bytes + ' bytes');
    copiaSay('Copia correcta: ' + copiaSummary(r) + '.\nEstá entera y se abre con lo que escribiste. No se cargó ni se cambió nada en la app.');
    return r;
  } catch (e) {
    const code = e && e.copia;
    logDiag('Copia cifrada: la comprobación falló (' + (code || anErrName(e)) + ')');
    copiaSay(code ? e.message : 'No se pudo leer el archivo (' + anErrName(e) + ').');
    return null;
  } finally { copiaBusyN = Math.max(0, copiaBusyN - 1); }
}
copiaEl('copiaCrear').onclick = async () => {
  if (copiaBusyN) return;
  if (vaultBusy() || convSaving) return copiaSay('Primero terminá de grabar, transcribir o guardar.');
  if (vault.state === 'open') {
    // Se pide la contraseña en Copias de seguridad (no en la subpantalla oculta de Protección).
    const pw = await copiaAsk('Escribí tu contraseña (la copia se va a abrir con ella)'); if (pw === null) return;
    copiaSay('Comprobando la contraseña…');
    try { (await vault.checkPassword(pw)).fill(0); } catch (e) { return copiaSay('La contraseña no es correcta. No se creó la copia.'); }
    return copiaCreate(null);
  }
  if (vault.state !== 'off') return;
  copiaSay(''); copiaEl('copiaPw1').value = ''; copiaEl('copiaPw2').value = ''; copiaEl('copiaPwForm').hidden = false; copiaEl('copiaPw1').focus();
};
copiaEl('copiaPwCancel').onclick = () => { copiaEl('copiaPw1').value = ''; copiaEl('copiaPw2').value = ''; copiaEl('copiaPwForm').hidden = true; };
copiaEl('copiaPwForm').onsubmit = async ev => {
  ev.preventDefault();
  const a = copiaEl('copiaPw1').value, problem = vaultPasswordProblem(a, copiaEl('copiaPw2').value);
  if (problem) return copiaSay(problem);
  copiaEl('copiaPw1').value = ''; copiaEl('copiaPw2').value = ''; copiaEl('copiaPwForm').hidden = true;
  await copiaCreate(a);
};
copiaEl('copiaVerificar').onclick = () => { if (!copiaBusyN) copiaEl('copiaArchivo').click(); };
copiaEl('copiaArchivo').addEventListener('change', () => {
  const f = copiaEl('copiaArchivo').files && copiaEl('copiaArchivo').files[0];
  copiaEl('copiaArchivo').value = '';
  if (f) copiaCheck(f);
});

/* K2 interfaz: la contraseña se solicita después de elegir el archivo y se comprueba
   antes de mostrar la confirmación. Sin opción para reemplazar o combinar. */
copiaEl('copiaRestaurar').onclick=()=>{
  if(copiaBusyN)return;
  if(!confirm('Antes de restaurar: cerrá todas las otras pestañas de DictaVoz. Con la bóveda apagada, otras pestañas antiguas todavía pueden escribir y el candado no las bloquea. ¿Confirmás que solo queda abierta esta pestaña?'))return;
  copiaEl('copiaRestArchivo').click();
};
copiaEl('copiaRestArchivo').addEventListener('change',async()=>{
  const el=copiaEl('copiaRestArchivo'),file=el.files&&el.files[0];el.value='';
  if(!file||copiaBusyN)return;
  if(vaultBusy()||convSaving||(k2ReplaceActive))return copiaSay('Terminá primero la grabación, transcripción o guardado.');
  copiaBusyN++;
  try{
    if(!(await k2StorageEmpty()))throw new Error('Esta instalación ya contiene datos o ajustes. No se reemplazó nada.');
    const secret=await copiaAsk('Contraseña o código de recuperación de la copia que vas a restaurar');
    if(secret===null)return;
    copiaSay('Comprobando la integridad antes de escribir…');
    const summary=await copia2Verify(file,h=>copiaOpenWithSecret(h,secret));
    if(summary.exclusiones>0)throw new Error('La copia está INCOMPLETA ('+copia2Describe(summary)+'). Por ahora no se restaura; no se cambió nada.');
    if(!confirm('Se restaurarán '+(summary.notas??'las')+' notas y '+summary.audios+' audios en esta instalación VACÍA. '+(summary.contenido==='solo-texto'?'Esta copia NO contiene audios. ':'')+'No se pueden mezclar ni reemplazar datos. ¿Continuar?'))return;
    copiaBusyN--;
    const result=await k2RestoreEmpty(file,secret);
    copiaBusyN++;
    copiaSay('Restauración confirmada: '+copiaSummary(result)+'. Recargando para abrir la bóveda…');
    location.reload();
  }catch(e){copiaSay('No se restauró: '+((e&&e.message)||'error')+'. No borres manualmente datos del navegador.');}
  finally{copiaBusyN=Math.max(0,copiaBusyN-1);}
});

/*COPIA-USO-END*/
/*K2-UI-START*/
/* K2 de reemplazo, interfaz: dos confirmaciones con las cifras, el respaldo previo se descarga ANTES de borrar, y al terminar se ofrece un código nuevo. */
const K2R_OFFER = 'k2.ofrecerCodigoNuevo';
const k2rUi = () => ({
  progress: copiaSay,
  confirm: async (step, info, backup) => {
    if (step === 'retomar') return confirm('Un reemplazo anterior quedó a medias: ya se hizo un respaldo previo' + (backup ? ' («' + backup + '»)' : '') + ' y el borrado empezó. ¿Terminar el borrado y restaurar la copia elegida?');
    if (step === 1) return confirm(k2ReplaceText(info) + '\n\nPrimero se va a crear y descargar un respaldo completo de lo que hay ahora. ¿Seguir?');
    return confirm('El respaldo previo «' + backup + '» ya se creó y se comprobó; se solicitó la descarga, pero el navegador no permite confirmar que terminó. Comprobá que el archivo esté en Descargas y guardalo fuera del celular. Si no aparece, elegí Cancelar.\n\n' +
      k2ReplaceText(info) + '\n\nÚLTIMA CONFIRMACIÓN: ¿BORRAR lo que hay ahora y reemplazarlo por la copia?');
  },
  saveBackup: async file => {
    const nativeExport = typeof androidFileExporter === 'function' && !!androidFileExporter();
    await download(file);
    copiaSay(nativeExport
      ? 'Respaldo previo guardado y confirmado («' + file.name + '»).'
      : 'Respaldo previo comprobado. Se solicitó descargar «' + file.name + '». Confirmá el archivo en Descargas antes de permitir cualquier reemplazo.');
  },
  backupPassword: async () => {
    const a = await copiaAsk('Elegí una contraseña para el respaldo previo (al menos 8 caracteres)'); if (a === null) return null;
    const b = await copiaAsk('Repetí la contraseña del respaldo previo'); if (b === null) return null;
    const problem = vaultPasswordProblem(a, b); if (problem) throw new Error(problem);
    return a;
  }
});
copiaEl('copiaReemplazar').onclick = () => {
  if (copiaBusyN || k2ReplaceActive) return;
  if (!confirm('Antes de reemplazar: cerrá todas las otras pestañas de DictaVoz. ¿Confirmás que solo queda abierta esta pestaña?')) return;
  copiaEl('copiaReempArchivo').click();
};
copiaEl('copiaReempArchivo').addEventListener('change', async () => {
  const el = copiaEl('copiaReempArchivo'), file = el.files && el.files[0]; el.value = '';
  if (!file || copiaBusyN || k2ReplaceActive) return;
  try {
    if (vault.state === 'open') {
      const pw = await copiaAsk('Escribí tu contraseña actual (el respaldo previo se abre con ella)'); if (pw === null) return;
      try { (await vault.checkPassword(pw)).fill(0); } catch (e) { return copiaSay('La contraseña no es correcta. No se cambió nada.'); }
    }
    const secret = await copiaAsk('Contraseña o código de recuperación de la copia con la que vas a reemplazar');
    if (secret === null) return;
    const {summary} = await k2Replace(file, secret, k2rUi());
    try { sessionStorage.setItem(K2R_OFFER, '1'); } catch (e) {}
    copiaSay('Reemplazo confirmado: ' + copiaSummary(summary) + '. Recargando para abrir la bóveda…');
    location.reload();
  } catch (e) {
    const rest = localStorage.getItem(K2R_JOURNAL) !== null && !(e && e.cancelled);
    copiaSay((e && e.cancelled ? '' : 'No se reemplazó: ') + ((e && e.message) || 'error') + (rest ? '\nEl borrado ya empezó: recargá DictaVoz y volvé a elegir la copia (o el respaldo previo) con «Reemplazar»; no borres datos del navegador.' : ''));
  }
});
if (localStorage.getItem(K2R_JOURNAL) !== null) {
  try {
    const j = k2rParse(localStorage.getItem(K2R_JOURNAL));
    // «borrando»: el borrado empezó (puede quedar la cabecera, que se borra al final). «borrado»: ya está vacío; con la cabecera escrita, la restauración terminó.
    if (j.phase === 'borrando' || (j.phase === 'borrado' && !(globalThis.dictaVozAndroidStore?.disk || localStorage).getItem(VAULT_HEADER)))
      copiaSay('Quedó un reemplazo a medias: el borrado ' + (j.phase === 'borrado' ? 'ya se hizo' : 'empezó') + (j.previo ? ' y el respaldo previo se llama «' + j.previo.name + '»' : '') + '. Tocá «Reemplazar» y elegí la copia nueva o ese respaldo para terminar.');
  } catch (e) {}
}
vaultWhenReady(() => {
  let offer = null; try { offer = sessionStorage.getItem(K2R_OFFER); sessionStorage.removeItem(K2R_OFFER); } catch (e) {}
  if (offer && vault.state === 'open' && confirm('La copia se restauró. Su código de recuperación puede haberse compartido o guardado en otro lado. ¿Querés generar uno nuevo ahora? (el anterior dejará de servir)')) {
    chooseDeltaView('ajustes');
    if (window.ajShow) window.ajShow('proteccion', false);
    vaultEl('vaultNewCode').click();
  }
});

/*K2-UI-END*/

/*AJUSTES-NAV-START*/
/* U16 · Ajustes: lista de secciones con subpantallas dentro de la misma pestaña. Solo navega y muestra estado: no guarda nada salvo
   la fecha de la última copia (campo lastBackupAt de la configuración existente, ver SEGURIDAD.md, regla 7) y no toca K2 ni el cifrado. */
const AJ_SUBS = ['proteccion', 'copias', 'espacio', 'calidad', 'diccionario', 'diagnostico', 'borrar'];
let ajCurrent = 'home';
function ajShow(name, focus = true){
  const sub = AJ_SUBS.includes(name) ? name : 'home';
  const from = ajCurrent;
  ajCurrent = sub;
  $('ajHome').hidden = sub !== 'home';
  AJ_SUBS.forEach(n => { $('ajSub-' + n).hidden = n !== sub; });
  window.scrollTo({top: 0, behavior: 'auto'});
  if (sub === 'home') { ajRefresh(); if (focus) { const r = AJ_SUBS.includes(from) ? $('ajRow-' + from) : null; if (r) r.focus({preventScroll: true}); } }
  else {
    if (focus) $('ajT-' + sub).focus({preventScroll: true});
    if (sub === 'copias') void ajRestoreHint();
    if (sub === 'espacio' || sub === 'borrar') void e3RefreshSpace();
  }
}
function ajRefresh(){
  const st = document.getElementById('ajStatus'); if (!st) return;
  const on = typeof vault !== 'undefined' && vault.state === 'open';
  st.dataset.on = on ? '1' : '0';
  $('ajStatusTitle').textContent = on ? 'Protección activada' : 'Protección desactivada';
  $('ajStatusLine').textContent = on ? (globalThis.Capacitor?.isNativePlatform?.() ? 'Se bloquea sola al salir o sin uso.' : 'Se bloquea sola tras 15 minutos sin uso.') : 'Sin protección no hay autobloqueo: tus notas se guardan sin cifrar.';
  $('ajLock').hidden = !on; $('ajProtect').hidden = on;
  const days = cfgLastBackup ? Math.max(0, Math.floor((Date.now() - cfgLastBackup) / 86400000)) : null;
  $('ajLastCopy').textContent = days === null ? 'Todavía no preparaste ninguna copia.'
    : 'Última copia preparada: ' + (days === 0 ? 'hoy' : days === 1 ? 'hace 1 día' : 'hace ' + days + ' días') + '. Confirmá que esté descargada y verificada; conviene hacer una por semana.';
}
/* El botón único de restaurar elige el camino; no cambia ninguno de los dos (siguen siendo k2RestoreEmpty y k2Replace con sus confirmaciones). */
async function ajRestoreMode(){ try { return (await k2StorageEmpty()) ? 'vacia' : 'reemplazo'; } catch (e) { return null; } }
async function ajRestoreHint(){
  const m = await ajRestoreMode(), h = $('ajRestoreHint');
  h.textContent = m === 'vacia' ? 'Esta instalación está vacía: la copia se restaura sin borrar nada.'
    : m === 'reemplazo' ? 'Esta instalación ya tiene datos: se va a reemplazar TODO por la copia. Antes se crea y se descarga un respaldo de lo actual y se piden dos confirmaciones.'
    : 'No se pudo comprobar si esta instalación está vacía. No se cambió nada.';
}
document.querySelectorAll('[data-aj-open]').forEach(b => b.addEventListener('click', () => ajShow(b.dataset.ajOpen)));
document.querySelectorAll('[data-aj-back]').forEach(b => b.addEventListener('click', () => ajShow('home')));
document.querySelectorAll('[data-delta-view="ajustes"]').forEach(a => a.addEventListener('click', () => ajShow('home', false)));
$('ajCopy').addEventListener('click', () => ajShow('copias'));
$('ajProtect').addEventListener('click', () => ajShow('proteccion'));
$('ajLock').addEventListener('click', () => $('vaultLockBtn').click());
$('ajRestoreBtn').addEventListener('click', async () => {
  if (copiaBusyN || k2ReplaceActive) return;
  const m = await ajRestoreMode();
  if (!m) return copiaSay('No se pudo comprobar si esta instalación está vacía. No se cambió nada.');
  $(m === 'vacia' ? 'copiaRestaurar' : 'copiaReemplazar').click();
});
document.addEventListener('dictavoz:copia-creada', () => { cfgLastBackup = Date.now(); saveCfg(); ajRefresh(); });
/*AJUSTES-NAV-END*/
