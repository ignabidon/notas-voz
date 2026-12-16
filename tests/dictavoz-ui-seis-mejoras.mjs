// Seis mejoras probadas en el Motorola (compilación 79): bloqueo al salir, huella en dos pasos, hojas, íconos,
// menú del editor y servicio de grabación. Android simulado en Chrome, datos inventados.
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {loadApp} from './load-app.mjs';
import {readFileSync, mkdtempSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-seis-');
const shots = process.env.CAPTURA_DIR || mkdtempSync(tmpdir() + '/dictavoz-seis-capturas-');
mkdirSync(shots, {recursive: true});
const server = createAppServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://localhost:' + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank']);
const PA = 'frase inventada de prueba 111';
const BG = {light: 'rgb(255, 250, 246)', dark: 'rgb(23, 22, 34)'};
const TC = {light: '#FFFAF6', dark: '#171622'};
const tabla = [];   // filas de la tabla de contrastes: [apariencia, pantalla, par, contraste]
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
  const sistema = v => call('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: v}]});

  // Notas ficticias en formato viejo (la app las migra a cuadernos).
  const viejas = [
    {id: 'v1', title: 'Paciente ficticio P-001', text: 'Sesión del lunes, texto inventado para la prueba de apariencia.', ts: Date.UTC(2026, 10, 9, 13, 0), tags: ['prueba']},
    {id: 'v2', title: 'Cuaderno de ejemplo', text: 'Otra nota inventada, sin datos reales.', ts: Date.UTC(2026, 10, 10, 13, 0), tags: []},
    {id: 'v3', title: 'Lista de tareas inventada', text: 'Comprar yerba ficticia. Llamar al taller inventado.', ts: Date.UTC(2026, 10, 11, 13, 0), tags: []}];
  const load = async (bloqueada = false, hash = '') => {
    await sleep(300);
    await call('Page.navigate', {url: ORIGIN + '/' + hash});
    for (let i = 0; i < 150; i++) { try { if (await run('document.readyState==="complete" && typeof convInit==="function" && typeof ajShow==="function" && (' + bloqueada + ' || !!convStore.data)')) return; } catch (e) {} await sleep(100); }
    throw Error('la app no cargó');
  };
  const reset = async (cfg, conDatos = true) => {
    await call('Page.navigate', {url: 'about:blank'}); await sleep(400);
    await call('Storage.clearDataForOrigin', {origin: ORIGIN, storageTypes: 'all'});
    await call('Page.navigate', {url: ORIGIN + '/'}); await sleep(500);
    await run(`localStorage.clear(); ${cfg ? `localStorage.setItem('notasvoz.gamma.cfg.v1', ${JSON.stringify(JSON.stringify(cfg))});` : ''} ${conDatos ? `localStorage.setItem('notasvoz.gamma.v1', ${JSON.stringify(JSON.stringify(viejas))});` : ''} 1`);
    await load();
  };
  const ir = v => run(`document.querySelector('[data-delta-view="${v}"]').click(); document.body.dataset.view`);

  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.servicio=[];
    window.Capacitor={isNativePlatform:()=>true,Plugins:{
      DictaVozNavigation:{appearance:async()=>{},exit:async()=>{}},
      DictaVozRecording:{start:async o=>{servicio.push(o.paused?'pausa':'graba')},stop:async()=>{servicio.push('fin')}}
    }};
  `});
  const PASS = 'frase de prueba larga';
  const waitFor = async (expr, what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await run(expr)) return; } catch (e) {} await sleep(100); } throw Error('No se cumplió: ' + what); };
  const visibilidad = v => run(`Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'${v}'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>'${v}'==='hidden'});document.dispatchEvent(new Event('visibilitychange'));1`);
  const clickAt = (x, y) => call('Input.dispatchMouseEvent', {type: 'mousePressed', x, y, button: 'left', clickCount: 1}).then(() => call('Input.dispatchMouseEvent', {type: 'mouseReleased', x, y, button: 'left', clickCount: 1}));
  const foto = async name => { const {data} = await call('Page.captureScreenshot', {format: 'png'}); writeFileSync(shots + '/' + name + '.png', Buffer.from(data, 'base64')); };

  await reset({theme:'light'});
  // Íconos: un color por categoría, distinto entre categorías, en claro y en nocturno.
  await ir('ajustes');
  const colores = () => run(`JSON.stringify(['#settingsReading','#settingsAudio','#settingsPrivacy','#hfStorage','#ajRow-diagnostico','#ajRow-borrar'].map(s=>getComputedStyle(document.querySelector(s+' .hf-icon')).backgroundColor))`).then(JSON.parse);
  const claros = await colores(); assert.equal(new Set(claros).size, 6, 'seis colores en claro'); await foto('ajustes-claro');
  await run(`document.getElementById('theme-dark').click();1`); await sleep(200);
  const oscuros = await colores(); assert.equal(new Set(oscuros).size, 6, 'seis colores en nocturno'); await foto('ajustes-nocturno');
  await run(`document.getElementById('theme-light').click();1`);

  // Hojas: tocar el fondo cierra.
  await run(`document.getElementById('pick-mic').click();1`); await sleep(200);
  await clickAt(180, 40); await sleep(150);
  assert.equal(await run(`document.getElementById('hfSheet').open`), false, 'la hoja se cierra al tocar afuera');

  // Huella en dos pasos.
  await run(`ajShow('proteccion');document.getElementById('vaultEnable').click();document.getElementById('vaultNew').value=${JSON.stringify(PASS)};document.getElementById('vaultNew2').value=${JSON.stringify(PASS)};document.getElementById('vaultSetupGo').click();1`);
  await waitFor(`!document.getElementById('vaultRecoveryBox').hidden`, 'código visible');
  await run(`document.getElementById('vaultRecoveryDone').click();1`);
  assert.equal(await run(`!document.getElementById('vaultRecoveryNeed').hidden && !document.getElementById('vaultRecoveryBox').hidden && document.getElementById('vaultBioOffer').hidden`), true, 'sin casilla: aviso y no avanza');
  // Salir con el código en pantalla: se tapa, pero no se pierde.
  await visibilidad('hidden'); await sleep(2500); await visibilidad('visible');
  assert.equal(await run(`!document.getElementById('vaultLock').hidden && vault.state==='open' && document.getElementById('vaultRecoveryCode').textContent.length===29`), true, 'el código sobrevive');
  await run(`document.getElementById('vaultLockPass').value=${JSON.stringify(PASS)};document.getElementById('vaultLockGo').click();1`);
  await waitFor(`document.getElementById('vaultLock').hidden`, 'destapa con contraseña');
  await run(`document.getElementById('vaultRecoverySaved').click();document.getElementById('vaultRecoveryDone').click();1`);
  assert.equal(await run(`!document.getElementById('vaultBioOffer').hidden && document.getElementById('vaultRecoveryBox').hidden`), true, 'recién ahora ofrece huella');
  await run(`document.getElementById('vaultBioLater').click();1`);
  assert.equal(await run(`document.getElementById('lockAfter').value`), 'exit', 'predeterminado: al salir');
  assert.equal(await run(`!document.getElementById('pick-lockAfter').hidden`), true);
  await foto('proteccion');

  const marca = () => run(`window.__viejo=true;1`);
  const recargada = () => waitFor(`!window.__viejo && typeof vault!=='undefined' && vault.state==='locked' && !document.getElementById('vaultLock').hidden`, 'queda bloqueada');
  const entrar = async () => { await run(`document.getElementById('vaultLockPass').value=${JSON.stringify(PASS)};document.getElementById('vaultLockGo').click();1`); await waitFor(`vault.state==='open' && document.getElementById('vaultLock').hidden && !!convStore.data`, 'abre'); };

  // 1 minuto: volver enseguida no bloquea.
  await run(`const s=document.getElementById('lockAfter');s.value='1';s.dispatchEvent(new Event('change',{bubbles:true}));1`);
  await visibilidad('hidden'); await sleep(200); await visibilidad('visible');
  assert.equal(await run(`vault.state==='open' && document.getElementById('vaultLock').hidden`), true, 'dentro del plazo sigue abierta');
  await run(`window.__ahora=Date.now;1`);
  await visibilidad('hidden'); await run(`Date.now=()=>window.__ahora()+61000;1`); await marca(); await visibilidad('visible');
  await recargada(); await entrar();
  assert.equal(await run(`document.getElementById('lockAfter').value`), '1', 'la elección persiste');
  await run(`const s=document.getElementById('lockAfter');s.value='exit';s.dispatchEvent(new Event('change',{bubbles:true}));1`);

  // Elegir un archivo no cuenta como salir.
  await run(`vaultExternal();1`); await visibilidad('hidden'); await sleep(300); await visibilidad('visible');
  assert.equal(await run(`vault.state==='open' && document.getElementById('vaultLock').hidden`), true, 'pantalla externa propia');

  // Audio sonando: tapa sin cortar y bloquea al terminar.
  await run(`window.__cortes=0;e3Current={loading:false,audio:{paused:false,pause(){window.__cortes++},removeAttribute(){},load(){}},root:document.createElement('div'),button:document.createElement('button'),epoch:e3Epoch};1`);
  await marca(); await visibilidad('hidden'); await sleep(2500);
  assert.equal(await run(`window.__viejo===true && vault.state==='open' && !document.getElementById('vaultLock').hidden && window.__cortes===0`), true, 'tapado y sigue sonando');
  await run(`e3Current.audio.paused=true;1`); await recargada(); await entrar();

  // Menú del editor: hoja inferior anclada, sin recortes, se cierra al tocar afuera.
  await ir('transcripcion'); await run(`convBeginNew();document.getElementById('convExpandEditor').click();document.getElementById('convToolsToggle').click();1`); await sleep(300);
  const caja = JSON.parse(await run(`(()=>{const d=document.getElementById('noteTools'),r=d.getBoundingClientRect();return JSON.stringify({open:d.open,left:r.left,right:r.right,bottom:r.bottom,top:r.top,w:innerWidth,h:innerHeight,scroll:d.scrollWidth-d.clientWidth})})()`));
  assert.ok(caja.open && caja.top >= 0 && Math.abs(caja.bottom - caja.h) < 1 && caja.left >= 0 && caja.right <= caja.w && caja.scroll <= 0, JSON.stringify(caja));
  await foto('hoja-editor');
  await clickAt(180, 30); await sleep(150);
  assert.equal(await run(`document.getElementById('noteTools').open`), false);
  // Con texto seleccionado, la hoja conserva la selección para corregirla.
  await run(`const t=document.getElementById('text');t.value='palabra inventada';t.dispatchEvent(new Event('input',{bubbles:true}));t.focus();t.setSelectionRange(0,7);t.dispatchEvent(new Event('select'));1`); await sleep(400);
  await run(`document.getElementById('convToolsToggle').click();document.getElementById('correctSelection').click();1`); await sleep(200);
  assert.equal(await run(`!document.getElementById('noteTools').open && document.getElementById('correctionDialog').open && document.getElementById('correctionOriginal').value`), 'palabra');
  await clickAt(180, 20); await sleep(150);
  assert.equal(await run(`document.getElementById('correctionDialog').open`), false, 'sin cambios, el fondo la cierra');
  await run(`document.getElementById('convDiscard') && (window.confirm=()=>true, document.getElementById('convDiscard').click());document.getElementById('convExpandEditor').click();1`);
  await run(`document.getElementById('convMinimizeEditor').click();document.getElementById('convBack').click();document.querySelector('#convList .conv-item').click();1`); await sleep(400);
  await run(`document.querySelector('.conv-more').click();1`); await sleep(300);
  assert.equal(await run(`[...document.querySelector('.conv-menu:not([hidden])').querySelectorAll('button')].at(-1).textContent.startsWith('Borrar')`), true, 'Borrar al final');
  await foto('menu-nota');
  await clickAt(180, 30); await sleep(150);
  assert.equal(await run(`!document.querySelector('.conv-menu:not([hidden])')`), true);

  // Servicio de grabación y «Detener» de la notificación.
  await run(`recordingService(true);recordingService(true,true);window.__detuvo=0;recording=true;recEng='whisper';window.stopWhisper=()=>{window.__detuvo++};window.confirm=()=>{throw Error('no debe preguntar')};tAcc=120000;window.dispatchEvent(new Event('dictavozStopRecording'));1`);
  assert.deepEqual(JSON.parse(await run(`JSON.stringify(servicio)`)), ['graba','pausa','fin']);
  assert.equal(await run(`window.__detuvo===1 && recording===false`), true);
  console.log('OK seis mejoras · capturas en ' + shots);
} finally {
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.close();
  try { rmSync(profile, {recursive: true, force: true}); } catch (e) {}
}
process.exit(0);
