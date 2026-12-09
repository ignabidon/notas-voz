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
