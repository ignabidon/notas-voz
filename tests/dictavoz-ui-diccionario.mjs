// Diccionario seguro: nada se aprende sin confirmación. Chrome real a 360 px, solo frases inventadas. CAPTURA_DIR=<carpeta> guarda capturas.
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {readFileSync, mkdtempSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-dicc-');
const shots = process.env.CAPTURA_DIR || mkdtempSync(tmpdir() + '/dictavoz-dicc-capturas-');
mkdirSync(shots, {recursive: true});
const server = createAppServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://localhost:' + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank']);
let ws;
try {
  const endpoint = await new Promise((resolve, reject) => {
    let log = ''; const t = setTimeout(() => reject(Error('Chrome timeout: ' + log)), 30000);
    chrome.on('error', reject); chrome.stderr.on('data', d => { log += d; const m = log.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
  });
  ws = new WebSocket(endpoint); await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Page.javascriptDialogOpening') call('Page.handleJavaScriptDialog', {accept: true}).catch(() => {});
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, {resolve, reject}); ws.send(JSON.stringify({id, method, params, ...(sessionId ? {sessionId} : {})})); });
  const {targetInfos} = await send('Target.getTargets');
  const {sessionId} = await send('Target.attachToTarget', {targetId: targetInfos.find(t => t.type === 'page').targetId, flatten: true});
  const call = (m, p = {}) => send(m, p, sessionId);
  const run = async expression => {
    const m = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (m.exceptionDetails) throw Error(JSON.stringify(m.exceptionDetails).slice(0, 600));
    return m.result.value;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await call('Page.enable'); await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', {width: 360, height: 740, deviceScaleFactor: 2, mobile: true});

  const load = async () => {
    await sleep(300);
    await call('Page.navigate', {url: ORIGIN + '/'});
    for (let i = 0; i < 150; i++) { try { if (await run('document.readyState==="complete" && typeof convInit==="function" && typeof offerRules==="function" && !!convStore.data')) return; } catch (e) {} await sleep(100); }
    throw Error('la app no cargó');
  };
  const reset = async diccionario => {
    await call('Page.navigate', {url: 'about:blank'}); await sleep(400);
    await call('Storage.clearDataForOrigin', {origin: ORIGIN, storageTypes: 'all'});
    await load();
    if (diccionario !== undefined) { await run(`localStorage.setItem(DKEY, ${JSON.stringify(diccionario)})`); await load(); }
  };
  const guardado = () => run(`localStorage.getItem(DKEY) || ''`);
  const ir = v => run(`document.querySelector('[data-delta-view="${v}"]').click(); 1`);
  /* Escribe un texto «de máquina» (base) y después la corrección de la persona. */
  const corregir = (base, nuevo) => run(`(()=>{const t=$('text');baseline=${JSON.stringify(base)};t.value=${JSON.stringify(nuevo)};t.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
  const propuestas = () => run(`[...document.querySelectorAll('#learn .learned b')].map(e=>e.textContent)`);
  const tocarEn = (sel, texto) => run(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)}+' button')].find(x=>x.textContent===${JSON.stringify(texto)});if(!b)return false;b.click();return true})()`);
  const captura = async nombre => { const r = await call('Page.captureScreenshot', {format: 'png'}); writeFileSync(shots + '/' + nombre + '.png', Buffer.from(r.data, 'base64')); };
  const medidas = sel => run(`(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.closest('[hidden]')};
    const els=[...document.querySelectorAll(${JSON.stringify(sel)}+' button, '+${JSON.stringify(sel)}+' summary')].filter(vis);
    return {n:els.length,chicos:els.filter(e=>e.getBoundingClientRect().height<47.5).map(e=>e.textContent),ancho:document.documentElement.scrollWidth}})()`);

  // 1. Corregir propone, no guarda. «No» no insiste; «Recordar» guarda.
  await reset(); await ir('transcripcion');
  await run(`document.getElementById('convExpandEditor').click()`);
  await corregir('Hoy refiere afecto aplanado.', 'Hoy refiere efecto aplanado.');
  assert.equal((await propuestas()).length, 1);
  assert.match((await propuestas())[0], /¿Recordar este cambio\? «refiere afecto» → «refiere efecto»/);
  assert.match(await run(`document.querySelector('#learn small').textContent`), /puede modificar el sentido/);
  assert.equal(await guardado(), '', 'nada se guarda sin confirmar');
  assert.equal(await run(`applyDict('Hoy refiere afecto.', D)`), 'Hoy refiere afecto.');
  await run(`document.querySelector('#learn').scrollIntoView({block:'center'})`); await captura('1-propuesta');
  const m1 = await medidas('#learn'); assert.ok(m1.n >= 2); assert.deepEqual(m1.chicos, []); assert.equal(m1.ancho, 360);
  assert.ok(await tocarEn('#learn', 'No'));
  await corregir('Hoy refiere afecto aplanado.', 'Hoy refiere efecto aplanado.');
  assert.deepEqual(await propuestas(), [], 'lo rechazado no se vuelve a proponer');
  assert.equal(await guardado(), '');
  await corregir('Hablamos de la contra transferencia hoy.', 'Hablamos de la contratransferencia hoy.');
  assert.ok(await tocarEn('#learn', 'Recordar'));
  assert.match(await guardado(), /# Correcciones que confirmaste\ncontra transferencia => contratransferencia/);
  // deshacer el cambio a mano retira la propuesta pendiente
  await corregir('Sentía tenes ganas.', 'Sentía tenés ganas.'); assert.equal((await propuestas()).length, 1);
  await corregir('Sentía tenés ganas.', 'Sentía tenes ganas.'); assert.deepEqual(await propuestas(), []);

  // 2. La propuesta sigue a la vista después de tocar Guardar.
  await run(`document.getElementById('text').value=''; baseline=''`);
  await corregir('Menciona ideas de muerte hoy.', 'Menciona ideas de suerte hoy.');
  await run(`document.getElementById('save').click()`); await sleep(900);
  const caja = await run(`(()=>{const e=document.querySelector('#learn .learned');if(!e)return null;const r=e.getBoundingClientRect();return {h:r.height,w:r.width}})()`);
  assert.ok(caja && caja.h > 0 && caja.w > 0, 'la propuesta se ve después de guardar: ' + JSON.stringify(caja));
  await captura('2-despues-de-guardar');
  assert.doesNotMatch(await guardado(), /suerte/);

  // 3. Diccionario de una versión anterior: se conserva, lo dudoso no se aplica y se gestiona desde la lista.
  const viejo = 'pasiente => paciente\n\n# Aprendido de tus correcciones\nde muerte => de suerte\ncontra transferencia => contratransferencia\n\nsesión';
  await reset(viejo); await ir('ajustes'); await run(`document.getElementById('ajRow-diccionario').click()`); await sleep(100);
  assert.equal(await guardado(), viejo, 'abrir la app no reescribe el diccionario');
  assert.equal(await run(`applyDict('Ideas de muerte, la contra transferencia, el pasiente.', D)`), 'Ideas de muerte, la contratransferencia, el paciente.');
  assert.match(await run(`$('dictInfo').textContent`), /1 por revisar/);
  assert.equal(await run(`document.querySelectorAll('#dictRules .dict-rule[data-state="revisar"]').length`), 1);
  await run(`document.getElementById('dictRules').scrollIntoView()`); await captura('3-lista');
  const m3 = await medidas('#dictRules'); assert.deepEqual(m3.chicos, []); assert.equal(m3.ancho, 360);
  const card = '#dictRules .dict-rule:first-of-type';
  assert.ok(await tocarEn(card, 'Activar'));
  assert.equal(await run(`applyDict('Ideas de muerte.', D)`), 'Ideas de suerte.');
  const deMuerte = () => run(`(()=>{const c=[...document.querySelectorAll('#dictRules .dict-rule')].find(x=>x.querySelector('b')?.textContent.includes('de muerte'));c.id='probar';return c.dataset.state})()`);
  await deMuerte(); assert.ok(await tocarEn('#probar', 'Desactivar'));
  assert.match(await guardado(), /^#off de muerte => de suerte$/m);
  assert.equal(await run(`applyDict('Ideas de muerte.', D)`), 'Ideas de muerte.');
  await load(); await ir('ajustes'); await run(`document.getElementById('ajRow-diccionario').click()`); await sleep(100);
  assert.equal(await deMuerte(), 'desactivada', 'sigue desactivada al volver a abrir');
  assert.ok(await tocarEn('#probar', 'Editar'));
  await run(`(()=>{const i=document.querySelectorAll('#probar input');i[0].value='de muerte';i[1].value='de Muerte';return 1})()`); await captura('4-editar');
  assert.ok(await tocarEn('#probar', 'Guardar'));
  assert.match(await guardado(), /de muerte => de Muerte/);
  await deMuerte(); assert.ok(await tocarEn('#probar', 'Eliminar'));
  await sleep(200);
  assert.doesNotMatch(await guardado(), /de muerte/);
  for (const queda of ['pasiente => paciente', 'contra transferencia => contratransferencia', 'sesión']) assert.ok((await guardado()).includes(queda), queda);

  // 4. «Aplicar al texto actual» pregunta por los parecidos y no los cambia solo.
  await run(`$('text').value='Tiene una lesión.'; baseline=$('text').value; $('applyDict').click()`);
  assert.equal(await run(`$('text').value`), 'Tiene una lesión.');
  assert.match(await run(`$('dictDoubts').textContent`), /¿Era «sesión»\?/);
  assert.ok(await tocarEn('#dictDoubts', 'Cambiar'));
  assert.equal(await run(`$('text').value`), 'Tiene una sesión.');

  // 5. Con las propuestas apagadas, se ofrecen recién al guardar y tampoco se guardan solas.
  await reset(); await ir('transcripcion');
  await run(`$('learnAuto').checked=false; document.getElementById('convExpandEditor').click()`);
  await corregir('Se nota la elusión del tema.', 'Se nota la alusión del tema.');
  assert.deepEqual(await propuestas(), []);
  await run(`document.getElementById('save').click()`); await sleep(900);
  assert.equal((await propuestas()).length, 1);
  assert.equal(await guardado(), '');

  console.log('Diccionario: propuestas con confirmación, lista de reglas y parecidos OK. Capturas en ' + shots);
} finally {
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.close();
  try { rmSync(profile, {recursive: true, force: true}); } catch (e) {}
}
