// Ajustes de audio y menús: micrófono por defecto en Android, «Compatibilidad» escondida y cierre de hojas al tocar el fondo.
// Chrome real a 360 px de ancho, sin dependencias (CDP nativo). Android simulado con un Capacitor falso. Solo datos inventados.
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-ajaudio-');
const server = createAppServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://localhost:' + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank']);
const CFG = 'notasvoz.gamma.cfg.v1';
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
  await call('Emulation.setDeviceMetricsOverride', {width: 360, height: 740, deviceScaleFactor: 1, mobile: true});
  // Android simulado solo si localStorage trae la marca de la prueba (la marca no es parte de la app).
  await call('Page.addScriptToEvaluateOnNewDocument', {source: `if (localStorage.getItem('__android') === '1') window.Capacitor = {isNativePlatform: () => true, isPluginAvailable: () => false, Plugins: {}};`});
  const load = async () => {
    await call('Page.navigate', {url: ORIGIN + '/'});
    for (let i = 0; i < 150; i++) { try { if (await run('document.readyState==="complete" && typeof ajShow==="function"')) { await sleep(300); return; } } catch (e) {} await sleep(100); }
    throw Error('la app no cargó');
  };
  // Parte de cero: perfil limpio, marca de Android opcional y configuración guardada opcional.
  const arrancar = async ({android, cfg}) => {
    await call('Page.navigate', {url: 'about:blank'}); await sleep(300);
    await call('Storage.clearDataForOrigin', {origin: ORIGIN, storageTypes: 'all'});
    await call('Page.navigate', {url: ORIGIN + '/'}); await sleep(400);
    await run(`localStorage.clear(); ${android ? `localStorage.setItem('__android','1');` : ''} ${cfg ? `localStorage.setItem('${CFG}', ${JSON.stringify(JSON.stringify(cfg))});` : ''} 1`);
    await load();
  };
  const estado = () => run(`JSON.stringify({mic: document.getElementById('mic').value, accel: document.getElementById('accel').value,
    cpuOculta: document.getElementById('accel').querySelector('[value=cpu]').hidden, guardado: JSON.parse(localStorage.getItem('${CFG}') || '{}')})`).then(JSON.parse);
  const elegir = (id, v) => run(`const s=document.getElementById('${id}');s.value='${v}';s.dispatchEvent(new Event('change',{bubbles:true}));1`);
  const opcionesHoja = id => run(`document.querySelector('[data-pick="${id}"]').click(); JSON.stringify([...document.querySelectorAll('#hfOptions button')].map(b => b.firstChild.firstChild.textContent))`).then(JSON.parse);
  const clickAt = (x, y) => call('Input.dispatchMouseEvent', {type: 'mousePressed', x, y, button: 'left', clickCount: 1}).then(() => call('Input.dispatchMouseEvent', {type: 'mouseReleased', x, y, button: 'left', clickCount: 1}));
  const cerrarHoja = () => run(`document.getElementById('hfClose').click();1`);

  // A1 · Android, instalación nueva: «Audio natural».
  await arrancar({android: true});
  let e = await estado();
  assert.equal(e.mic, 'raw', 'Android nuevo: Audio natural por defecto');
  // A2 · «Compatibilidad» escondida (en el <select> y en la hoja de Ajustes).
  assert.equal(e.cpuOculta, true, 'Compatibilidad escondida');
  assert.deepEqual(await opcionesHoja('accel'), ['Automática (usa la placa de video si puede)'], 'la hoja no la ofrece');
  // A3 · Tocar el fondo de la hoja la cierra; tocar adentro no.
  const caja = JSON.parse(await run(`(()=>{const r=document.getElementById('hfSheet').getBoundingClientRect(),t=document.getElementById('hfTitle').getBoundingClientRect();return JSON.stringify({x:t.left+t.width/2,y:t.top+t.height/2,top:r.top})})()`));
  await clickAt(caja.x, caja.y); await sleep(150);
  assert.equal(await run(`document.getElementById('hfSheet').open`), true, 'tocar adentro no cierra');
  assert.ok(caja.top > 12, 'queda fondo visible arriba de la hoja: ' + caja.top);
  await clickAt(180, 4); await sleep(150);
  assert.equal(await run(`document.getElementById('hfSheet').open`), false, 'tocar el fondo cierra la hoja');
  // La opción «Reducción de ruido» sigue en la lista del micrófono.
  assert.deepEqual(await opcionesHoja('mic'), ['Reducción de ruido', 'Volumen automático', 'Audio natural']);
  await cerrarHoja();
  // Plan B: si el motor deja 'cpu' elegida, se ve.
  await elegir('accel', 'cpu');
  assert.equal((await estado()).cpuOculta, false, 'si es la elegida, se ve');
  assert.equal((await opcionesHoja('accel')).length, 2);
  await cerrarHoja();

  // Migración única: 'std' guardado → 'raw' una vez; después manda la elección de la persona.
  await arrancar({android: true, cfg: {mic: 'std', theme: 'light'}});
  assert.equal((await estado()).mic, 'raw', "Android con 'std' viejo: pasa a Audio natural");
  await elegir('mic', 'std');
  e = await estado();
  assert.equal(e.guardado.mic, 'std'); assert.equal(e.guardado.micRaw, true, 'queda la marca de migración');
  await load();
  assert.equal((await estado()).mic, 'std', 'una elección posterior no se pisa');

  // Quien ya eligió otra cosa no se toca; «Compatibilidad» elegida se conserva visible.
  await arrancar({android: true, cfg: {mic: 'agc', accel: 'cpu'}});
  e = await estado();
  assert.equal(e.mic, 'agc', 'Volumen automático guardado se respeta');
  assert.equal(e.accel, 'cpu'); assert.equal(e.cpuOculta, false);

  // Web: nada cambia.
  await arrancar({android: false});
  e = await estado();
  assert.equal(e.mic, 'std', 'web: Reducción de ruido'); assert.equal(e.cpuOculta, false, 'web: Compatibilidad visible');
  await elegir('mic', 'agc');
  assert.equal((await estado()).guardado.micRaw, undefined, 'web: sin marca de migración');
  await arrancar({android: false, cfg: {mic: 'std'}});
  assert.equal((await estado()).mic, 'std', "web: 'std' guardado se conserva");
  assert.equal((await opcionesHoja('accel')).length, 2, 'web: hoja con las dos opciones');

  console.log('OK ajustes de audio y menús');
} finally {
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.close();
  try { rmSync(profile, {recursive: true, force: true}); } catch (e) {}
}
process.exit(0);
