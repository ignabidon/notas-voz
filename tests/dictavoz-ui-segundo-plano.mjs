// Bloqueo al salir, reproducción y grabación en segundo plano y aviso de micrófono silenciado.
// Puente Android simulado en Chrome, datos inventados.
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {loadApp} from './load-app.mjs';
import {readFileSync, mkdtempSync, rmSync, } from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-salida-');
const server = createAppServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://localhost:' + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless', '--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank']);
const PA = 'frase inventada de prueba 111';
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

  const load = async () => {
    await call('Page.navigate', {url: ORIGIN + '/'});
    for (let i = 0; i < 150; i++) { try { if (await run('document.readyState==="complete" && typeof convInit==="function" && typeof ajShow==="function" && !!convStore.data')) return; } catch (e) {} await sleep(100); }
    throw Error('la app no cargó');
  };
  await call('Page.addScriptToEvaluateOnNewDocument', {source: `
    window.puente = [];
    const anota = n => async o => { puente.push(n + (o && o.paused ? ' pausa' : '')); };
    window.Capacitor = {isNativePlatform: () => true, Plugins: {
      DictaVozNavigation: {appearance: async () => {}, exit: async () => {}, clearCache: async () => sessionStorage.setItem('cacheLimpia', String(document.getElementById('vaultLock').inert))},
      DictaVozRecording: {prepare: anota('preparar'), start: anota('graba'), stop: anota('graba-fin')},
      DictaVozPlayback: {start: anota('suena'), stop: anota('suena-fin')}
    }};
  `});
  const PASS = 'frase de prueba larga';
  const waitFor = async (expr, what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await run(expr)) return; } catch (e) {} await sleep(100); } throw Error('No se cumplió: ' + what); };
  const visibilidad = v => run(`Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'${v}'});document.dispatchEvent(new Event('visibilitychange'));1`);
  const marca = () => run(`window.__viejo=true;sessionStorage.removeItem('cacheLimpia');1`);
  const recargada = () => waitFor(`!window.__viejo && typeof vault!=='undefined' && vault.state==='locked' && !document.getElementById('vaultLock').hidden`, 'queda bloqueada');
  const entrar = async () => {
    await run(`document.getElementById('vaultLockPass').value=${JSON.stringify(PASS)};document.getElementById('vaultLockGo').click();1`);
    await waitFor(`vault.state==='open' && document.getElementById('vaultLock').hidden && !!convStore.data`, 'desbloquea');
  };
  const abierta = () => run(`window.__viejo===true && vault.state==='open' && !document.getElementById('vaultLock').hidden`);

  await load();
  await run(`ajShow('proteccion');document.getElementById('vaultEnable').click();document.getElementById('vaultNew').value=${JSON.stringify(PASS)};document.getElementById('vaultNew2').value=${JSON.stringify(PASS)};document.getElementById('vaultSetupGo').click();1`);
  await waitFor(`!document.getElementById('vaultRecoveryBox').hidden`, 'código visible');
  // Salir con el código en pantalla: se tapa, pero no se pierde.
  await visibilidad('hidden'); await sleep(2500); await visibilidad('visible');
  assert.equal(await run(`!document.getElementById('vaultLock').hidden && vault.state==='open' && document.getElementById('vaultRecoveryCode').textContent.length===29`), true, 'el código sobrevive');
  await run(`document.getElementById('vaultLockPass').value=${JSON.stringify(PASS)};document.getElementById('vaultLockGo').click();1`);
  await waitFor(`document.getElementById('vaultLock').hidden`, 'destapa con contraseña');
  await run(`document.getElementById('vaultRecoverySaved').click();document.getElementById('vaultRecoveryDone').click();1`);
  assert.equal(await run(`document.getElementById('lockAfter').value`), 'exit', 'predeterminado: al salir');
  assert.equal(await run(`!document.getElementById('pick-lockAfter').hidden`), true);

  // Sin nada en curso: salir bloquea enseguida y limpia la caché.
  await marca(); await visibilidad('hidden'); await recargada();
  assert.equal(await run(`sessionStorage.getItem('cacheLimpia')`), 'true', 'limpia la caché al bloquear, con la pantalla ya inutilizable');
  await visibilidad('visible'); await entrar();

  // Con plazo de 1 minuto, volver enseguida no bloquea; pasado el plazo, sí.
  await run(`const s=document.getElementById('lockAfter');s.value='1';s.dispatchEvent(new Event('change',{bubbles:true}));1`);
  await visibilidad('hidden'); await sleep(200); await visibilidad('visible');
  assert.equal(await run(`vault.state==='open' && document.getElementById('vaultLock').hidden`), true, 'dentro del plazo sigue abierta');
  await marca(); await visibilidad('hidden'); await run(`const real=Date.now;Date.now=()=>real()+61000;1`); await visibilidad('visible');
  await recargada(); await entrar();
  assert.equal(await run(`document.getElementById('lockAfter').value`), '1', 'la elección persiste');
  await run(`const s=document.getElementById('lockAfter');s.value='exit';s.dispatchEvent(new Event('change',{bubbles:true}));1`);

  // Elegir un archivo no cuenta como salir.
  await run(`vaultExternal();1`); await visibilidad('hidden'); await sleep(300); await visibilidad('visible');
  assert.equal(await run(`vault.state==='open' && document.getElementById('vaultLock').hidden`), true, 'pantalla externa propia');

  // Audio real (tono generado) sonando: se tapa sin cortar y se bloquea recién al terminar.
  const sonar = segundos => run(`(async()=>{
    const rate=8000,n=rate*${segundos},b=new DataView(new ArrayBuffer(44+n*2));
    const t=(o,x)=>[...x].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
    t(0,'RIFF');b.setUint32(4,36+n*2,true);t(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);
    b.setUint32(24,rate,true);b.setUint32(28,rate*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);t(36,'data');b.setUint32(40,n*2,true);
    for(let i=0;i<n;i++)b.setInt16(44+i*2,Math.sin(i/6)*3000,true);
    const url=URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}));
    const s=e3Current={loading:false,audio:new Audio(url),url,timer:null,epoch:e3Epoch,root:document.body.appendChild(document.createElement('div')),
      button:document.createElement('button'),status:document.createElement('small')};
    e3Watch(s);s.audio.onended=()=>e3Stop();window.__s=s;await s.audio.play();return true;
  })()`);
  await sonar(6);
  await waitFor(`puente.includes('suena')`, 'servicio de reproducción');
  await marca(); await visibilidad('hidden'); await sleep(1500);
  assert.equal(await abierta(), true, 'tapada y con la bóveda todavía en memoria');
  assert.equal(await run(`!__s.audio.paused && __s.audio.currentTime > 1`), true, 'sigue sonando');
  // Pausar y reanudar desde la notificación.
  await run(`window.dispatchEvent(new Event('dictavozPlaybackToggle'));1`); await sleep(2500);
  assert.equal(await run(`__s.audio.paused && puente.at(-1)==='suena pausa' && __s.button.textContent==='Reanudar'`), true, 'pausa remota');
  assert.equal(await abierta(), true, 'en pausa breve no se bloquea');
  await run(`window.dispatchEvent(new Event('dictavozPlaybackToggle'));1`); await waitFor(`!__s.audio.paused`, 'reanuda');
  // Auriculares desconectados: pausa y no reanuda solo.
  await run(`window.dispatchEvent(new Event('dictavozPlaybackPause'));window.dispatchEvent(new Event('dictavozPlaybackPause'));1`);
  assert.equal(await run(`__s.audio.paused`), true);
  await run(`__s.audio.play();1`);
  await recargada();   // termina el tono y recién entonces se completa el bloqueo
  await visibilidad('visible'); await entrar();

  // «Detener» de la notificación de reproducción: corta y bloquea.
  await sonar(20); await marca(); await visibilidad('hidden'); await sleep(500);
  assert.equal(await abierta(), true);
  await run(`window.dispatchEvent(new Event('dictavozPlaybackStop'));1`);
  await recargada(); await visibilidad('visible'); await entrar();

  // Grabación: servicio, aviso de micrófono silenciado y «Detener» sin preguntar.
  await run(`recordingPrepare().then(()=>{recordingService(true);recordingService(true,true);recordingService(true)})`);
  await run(`recording=true;paused=false;recEng='whisper';window.__detuvo=0;window.stopWhisper=()=>{window.__detuvo++};window.confirm=()=>{throw Error('no debe preguntar')};window.dispatchEvent(new Event('dictavozMicSilenced'));1`);
  assert.match(await run(`document.getElementById('captureWarning').hidden ? '' : document.getElementById('captureWarning').textContent`), /silenció el micrófono/);
  await run(`window.dispatchEvent(new Event('dictavozMicRestored'));1`);
  assert.doesNotMatch(await run(`document.getElementById('captureWarning').textContent`), /silenció/);
  await run(`tAcc=120000;window.dispatchEvent(new Event('dictavozStopRecording'));1`);
  assert.equal(await run(`window.__detuvo===1 && recording===false`), true);
  assert.deepEqual(JSON.parse(await run(`JSON.stringify(puente.filter(x=>x.startsWith('graba')||x==='preparar'))`)), ['preparar', 'graba', 'graba pausa', 'graba', 'graba-fin']);
  console.log('OK bloqueo al salir y segundo plano');
} finally {
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.close();
  try { rmSync(profile, {recursive: true, force: true}); } catch (e) {}
}
process.exit(0);
