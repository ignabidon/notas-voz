// Motorola · Android simulado en Chrome
import {spawn} from 'node:child_process';
import {createAppServer} from './serve.mjs';
import {loadApp} from './load-app.mjs';
import {readFileSync, mkdtempSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const profile = mkdtempSync(tmpdir() + '/dictavoz-u5-');
const shots = process.env.CAPTURA_DIR || mkdtempSync(tmpdir() + '/dictavoz-u5-capturas-');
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
    window.exits=0;
    window.Capacitor={isNativePlatform:()=>true,Plugins:{
      DictaVozNavigation:{appearance:async()=>{},exit:async()=>{exits++}}
    }};
  `});
  await reset({theme:'light'});
  await ir('ajustes');
  const back=()=>run("window.dispatchEvent(new Event('dictavozBack'));document.body.dataset.view");
  await run("document.getElementById('pick-mic').click();1");
  assert.equal(await run("document.getElementById('hfSheet').open"),true);
  assert.equal(await back(),'ajustes');
  assert.equal(await run("document.getElementById('hfSheet').open"),false);
  await run("document.getElementById('hfRules').click();1");
  assert.equal(await run("document.body.dataset.view"),'anonimizar');
  assert.equal(await run("document.getElementById('studioAnonConfig').open"),true);
  await run("document.getElementById('hideXNew').value='Norte, Taller, Norte';document.querySelector('#hideXNew + button').click();1");
  assert.equal(await run("document.getElementById('hideX').value"),'Norte, Taller');
  await run("document.querySelector('.hf-tags button').click();1");
  assert.equal(await run("document.getElementById('hideX').value"),'Taller');
  await ir('ajustes');
  await run("ajShow('calidad');1");
  assert.equal(await back(),'ajustes');
  assert.equal(await run('ajCurrent'), 'home');
  assert.equal(await back(),'grabacion');
  await back();
  assert.equal(await run('exitPrompt.open'),true);
  assert.equal(await run('exitTitle.textContent.trim()'),'¿Seguro que querés salir?');
  await back();
  assert.equal(await run('exitPrompt.open'),false);
  for (const view of ['anonimizar','transcripcion']) {
    await ir(view);
    assert.equal(await back(),'grabacion');
  }
  await run('androidModelBusy=true');
  await back();
  assert.equal(await run('exitYes.onclick().then(()=>exits)'),0);
  await run('androidModelBusy=false');
  await back();
  assert.equal(await run("exitNo.click();exits"),0);
  await back();
  assert.equal(await run("exitYes.onclick().then(()=>exits)"),1);
  await run("convOpen(convStore.data.conversations[0].id)");
  const pt=await run(`(()=>{const r=document.querySelector('[data-delta-view="transcripcion"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  for (const type of ['mousePressed','mouseReleased']) await call('Input.dispatchMouseEvent',{type,...pt,button:'left',clickCount:1});
  assert.equal(await run("document.body.dataset.view==='transcripcion' && !convListView.hidden"),true);
  await run(`window.DICTAVOZ_BUNDLED_MODELS=['Xenova/whisper-base'];
    document.getElementById('model').value='Xenova/whisper-base';
    window.installed=false;window.Capacitor.Plugins.DictaVozModels={
    listModels: async()=>({catalog:[{id:'Xenova/whisper-small',installed}],installed:installed?['Xenova/whisper-small']:[]}),
    downloadModel:async()=>{}
  };initAndroidModels()`);
  const download=()=>run("androidModelsList.querySelector('button').onclick()");
  await download();
  assert.match(await run('androidModelsMsg.textContent'),/No se confirmó/);
  await run('Capacitor.Plugins.DictaVozModels.downloadModel=async()=>{installed=true};1');
  await download();
  assert.match(await run('androidModelsMsg.textContent'),/verificado/);
  const model = () => run("document.getElementById('model').value");
  const base = 'Xenova/whisper-base', small = 'Xenova/whisper-small';
  assert.equal(await model(),base,'descargar no activa');
  const action = label => run(`[...androidModelsList.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(label)}).onclick()`);
  await action('Usar Precisa');
  assert.equal(await model(),small);
  await run(`window.confirm=()=>true;Capacitor.Plugins.DictaVozModels.deleteModel=async()=>{
    window.beforeDelete=JSON.parse(localStorage.getItem(CKEY)).model;installed=false
  };lockUI(true);1`);
  assert.ok(await run("[...androidModelsList.querySelectorAll('button')].every(b=>b.disabled)"));
  await run("lockUI(false);window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('prueba')};1");
  await action('Quitar');
  assert.equal(await model(),small);
  assert.equal(await run('installed'),true);
  await run('Storage.prototype.setItem=originalSet;1');
  await action('Quitar');
  assert.equal(await run('beforeDelete'),base);
  assert.equal(await model(),base);
  assert.equal(await run("installed"),false);
  await run(`document.getElementById('model').value='Xenova/whisper-small';saveCfg();
    window.realList=Capacitor.Plugins.DictaVozModels.listModels;
    Capacitor.Plugins.DictaVozModels.listModels=async()=>{throw Error('sin catálogo')};
    initAndroidModels()`);
  assert.equal(await model(),small,'un error de consulta no demuestra que falte el modelo');
  assert.equal(await run('JSON.parse(localStorage.getItem(CKEY)).model'),small);
  await run("Capacitor.Plugins.DictaVozModels.listModels=realList;androidModelsList.querySelector('button').click();androidCatalogReady");
  assert.equal(await model(),base,'recuperación de preferencia ausente');
  assert.equal(await run('JSON.parse(localStorage.getItem(CKEY)).model'),base);
  await run(`Capacitor.Plugins.DictaVozModels.downloadModel=()=>new Promise((resolve,reject)=>{
    Capacitor.Plugins.DictaVozModels.cancelDownload=async()=>reject({code:'DV_MODEL_CANCEL'})
  });window.dl=androidModelsList.querySelector('button').onclick();1`);
  assert.equal(await run('androidModelBusy && !vaultBusy()'),true);
  await action('Cancelar descarga');
  await run('window.dl');
  assert.match(await run('androidModelsMsg.textContent'),/cancelada/);
  assert.equal(await model(),base);
  await run("document.getElementById('vaultLock').hidden=false;1");
  assert.ok(await run("document.getElementById('vaultLockPass').offsetWidth>130"));
  await run("document.getElementById('vaultLock').hidden=true;1");
  await run(`(async()=>{const v=await vault.enable('clave ficticia de laboratorio 701');v.dek.fill(0);await vaultTakeTabLock();vaultRefreshPanel();sessionStorage.removeItem('exitState');Capacitor.Plugins.DictaVozNavigation.exit=async()=>sessionStorage.setItem('exitState',vault.state)})()`);
  await back();
  await back();
  await run('exitYes.click();1');
  await sleep(1200);
  assert.equal(await run("sessionStorage.getItem('exitState')"),'locked');
  assert.equal(await run("document.getElementById('vaultLock').hidden"),false);
  console.log('Motorola OK');
} finally {
  try { ws && ws.close(); } catch (e) {}
  chrome.kill('SIGKILL'); server.close();
  try { rmSync(profile, {recursive: true, force: true}); } catch (e) {}
}
process.exit(0);
