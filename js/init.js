/* ---------- Audio por nota y utilidades de captura (P6: A7/A8/A14) ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* P6 (A7/A8/A14): elimina la base histórica de audio suelto de prueba si existe; nunca toca AN_DB ni notas. */
function purgeLegacyAudioDb(){
  return new Promise(res => {
    if (!window.indexedDB || typeof indexedDB.deleteDatabase !== 'function') return res(false);
    try {
      const r = indexedDB.deleteDatabase('notasvoz-gamma-audio');
      r.onsuccess = () => res(true);
      r.onerror = r.onblocked = () => res(false);
    } catch (e) { res(false); }
  });
}
const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
/* Fuerza un fragmento recuperable antes de pausar o enviar el navegador al fondo. */
function checkpointRecordedAudio(reason){
  if (!mr || mr.state !== 'recording' || typeof mr.requestData !== 'function') return false;
  try { mr.requestData(); logDiag('Audio: fragmento de respaldo solicitado (' + reason + ')'); return true; }
  catch (e) { logDiag('Audio: no pudo solicitar fragmento de respaldo (' + reason + ')'); return false; }
}
function startAudioSave(stream){
  mr = null;
  if (k2ReplaceMark()) { flash('No se puede guardar audio mientras se reemplazan los datos.'); return; }
  if (!$('saveAudio').checked) return;
  if (!audioOk || !window.MediaRecorder) { flash('No se pudo preparar el guardado del audio: se graba igual, sin guardarlo.'); logDiag('Audio: no se guarda (no disponible).'); return; }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
  try { mr = new MediaRecorder(stream, Object.assign({audioBitsPerSecond: 32000}, mime ? {mimeType: mime} : {})); }
  catch (e) { mr = null; flash('Este navegador no puede guardar el audio.'); logDiag('Audio: ' + (e.message || e)); return; }
  audioMime = mr.mimeType || mime || 'audio/webm';
  if (anUsable()) return startAudioNota(mr);
  if (vault.state === 'off') return startAudioClaro(mr);
  return flash('Desbloqueá la protección para poder guardar el audio.');
}
/* Puntos de novedad en la barra inferior: se apagan al entrar en esa pantalla. */
const NAV_NAMES = {grabacion: 'Dictar', transcripcion: 'Cuadernos'};
function notifyNav(view, text){
  const link = document.querySelector('[data-delta-view="' + view + '"]');
  if (!link || document.body.dataset.view === view) return;
  link.dataset.badge = '1'; link.setAttribute('aria-label', NAV_NAMES[view] + ' · ' + text);
}
function clearNavBadge(view){
  const link = document.querySelector('[data-delta-view="' + view + '"]');
  if (link) { delete link.dataset.badge; link.removeAttribute('aria-label'); }
}
new MutationObserver(() => clearNavBadge(document.body.dataset.view)).observe(document.body, {attributes: true, attributeFilter: ['data-view']});
let armTextBadge = false;
function syncDictRetention(){
  const keep = $('saveAudio').checked;
  $('dictRetention').setAttribute('aria-checked', String(keep));
  $('dictRetention').querySelector('b').textContent = keep ? 'Sí' : 'No';
  $('dictRetention').disabled = $('saveAudio').disabled;
}
$('dictRetention').addEventListener('click', () => $('saveAudio').click());
const audioBusy = () => recording || busy || outstanding > 0 || feeding || copiaBusyN > 0;
$('saveAudio').addEventListener('change', syncDictRetention);
$('retryTranscription').onclick = () => {
  if (recording || busy || outstanding || feeding || !retryAudio.length) return;
  if (!confirm('¿Reintentar el audio? Se reemplazará el texto del editor. Guardá antes cualquier corrección.')) return;
  const parts = retryAudio;
  resetEngine(engineError('reinicio'));
  resetPipeline(); clearRetryAudio(); recEng = 'whisper'; doClear(true); baseline = $('text').value; resetEdit(); lockUI(true);
  $('rec').disabled = true; $('retryTranscription').hidden = true;
  timer = setInterval(refreshStatus, 500);
  for (const part of parts) onSegment(part.blocks, part.rate, part.info);
  refreshStatus();
};
/* Importar un archivo del celular: solo transcribir, con validación previa de peso y duración. */
const IMPORT_MAX_BYTES = 30 * 1024 * 1024, IMPORT_MAX_SEC = 15 * 60;
function validateImport(bytes, sec){
  if (!Number.isFinite(bytes) || bytes <= 0) throw new Error('el archivo está vacío');
  if (bytes > IMPORT_MAX_BYTES) throw new Error('el archivo supera 30 MB');
  if (!Number.isFinite(sec) || sec <= 0 || sec > IMPORT_MAX_SEC) throw new Error('la duración no es válida o supera 15 minutos');
}
function inspectImport(blob){
  validateImport(blob.size, 1);
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio'), url = URL.createObjectURL(blob);
    const finish = error => {
      clearTimeout(timeout); audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url);
      error ? reject(error) : resolve();
    };
    const timeout = setTimeout(() => finish(new Error('No se pudo leer la duración a tiempo.')), 10000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => { try { validateImport(blob.size, audio.duration); finish(); } catch (e) { finish(e); } };
    audio.onerror = () => finish(new Error('El archivo de audio está dañado o no es compatible.'));
    audio.src = url;
  });
}
async function decodePcm(blob, rate){
  if (Array.isArray(blob)) {   // audio de una nota con varias partes: se decodifica cada una y se unen en orden
    const pcms = []; let n = 0;
    for (const b of blob) { const p = await decodePcm(b, rate); pcms.push(p); n += p.length; }
    const all = new Float32Array(n); let o = 0;
    for (const p of pcms) { all.set(p, o); o += p.length; }
    return all;
  }
  const buf = await withDeadline(blob.arrayBuffer(), 15000, 'lectura del archivo');
  const ctx = new OfflineAudioContext(1, 1, rate);
  const ab = await withDeadline(new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej)), 30000, 'decodificación del archivo');
  return ab.getChannelData(0);
}
/* Transcribe un audio ya existente (audio de nota o cargado desde el celular) con el mismo proceso de siempre. */
async function transcribeBlob(getBlob, ms, what, imported = false){
  feeding = true; lockUI(true); $('rec').disabled = true; recEng = 'whisper'; setStatus('Leyendo ' + what + '…');
  let pcm, blob;
  try { blob = await getBlob(); if (imported) await inspectImport(blob); pcm = await decodePcm(blob, 16000); if (imported) validateImport(blob.size, pcm.length / 16000); }
  catch (e) { feeding = false; lockUI(false); $('rec').disabled = false; setStatus('No se pudo leer ' + what + ' (' + (e.message || e) + '). Probá abrirlo en otro reproductor o pasarlo a MP3.'); updProgress(); refreshRetry(); return; }
  if (pcm.length > LOAD_MAX_SEC * 16000) { feeding = false; lockUI(false); $('rec').disabled = false; setStatus('El audio dura más de ' + Math.round(LOAD_MAX_SEC / 60) + ' minutos: es demasiado largo para este celular. Cortalo en partes y cargalas de a una.'); updProgress(); refreshRetry(); return; }
  if (ms == null) ms = Math.round(pcm.length / 16 );
  clearRetryAudio(); resetPipeline();
  const epoch = processingEpoch;
  feed.len = pcm.length; prepareNew(); lockWake();
  if (imported) anSaveFile(blob, ms);   // E2/A13: en paralelo a la transcripción si «Conservar audio» está activado
  const rate = 16000, sg = makeSegmenter(rate, (blocks, info) => onSegment(blocks, rate, info), {onSkip: skipDiag});
  logDiag('Transcribiendo ' + what + ' · ' + fmtClock(ms) + ' · modelo ' + $('model').value.replace('Xenova/', ''));
  ensureModel().catch(() => {});
  timer = setInterval(refreshStatus, 500); refreshStatus();
  for (let i = 0; i < pcm.length && !dead && epoch === processingEpoch; i += 4096) {
    feed.pos = i;
    const b = new Float32Array(4096); b.set(pcm.subarray(i, i + 4096));
    sg.push(b);
    while (outstanding >= 3 && !dead && epoch === processingEpoch) await sleep(250);
  }
  if (dead || epoch !== processingEpoch) return;
  feed.pos = pcm.length; sg.flush(); feeding = false; unlockWake();
  if (!busy && outstanding === 0) maybeDone();
}
const LOAD_MAX_SEC = 90 * 60;
$('loadAudioFile').addEventListener('change', () => {
  const f = $('loadAudioFile').files && $('loadAudioFile').files[0];
  $('loadAudioFile').value = '';
  if (!f) return;
  if (audioBusy()) return flash('Esperá a que termine lo que se está haciendo.');
  if (f.size > IMPORT_MAX_BYTES) return flash('Ese archivo supera 30 MB. Cortalo en partes.');
  if (f.type && !/^(audio|video)\//.test(f.type)) return flash('Ese archivo no parece un audio. Elegí un archivo de sonido (MP3, M4A, WAV, OGG…).');
  const guardaCifrado = anUsable() && $('saveAudio').checked;
  const guardaClaro = !guardaCifrado && anAudioReady() && $('saveAudio').checked;
  const avisoGuardado = guardaCifrado
    ? 'El archivo se guarda cifrado en DictaVoz, unido a la nota.'
    : guardaClaro
      ? 'El archivo se guarda sin cifrar en DictaVoz, unido a la nota (activá la protección en Ajustes para cifrarlo).'
      : 'El archivo no se guarda en DictaVoz.';
  if (!confirm('¿Transcribir «' + f.name + '» (' + mb(f.size) + ')? ' + avisoGuardado + ' Guardá antes las correcciones del editor: el texto actual se reemplaza si «Empezar de cero al grabar» está activado.')) return;
  // El usuario inició la carga en Ajustes: la transcripción y sus errores siguen en Dictar.
  if(document.body.dataset.view==='ajustes')document.querySelector('[data-delta-view="grabacion"]').click();
  transcribeBlob(() => f, null, 'el audio cargado', true);
});

// D4 (revisión 22/11): «Subir un audio» en Dictar abre el mismo selector de archivo que antes estaba solo en Ajustes.
$('dictUpload').addEventListener('click', () => $('loadAudioFile').click());
function updateDockRecording(){
  const capture=$('studioDockCapture'),active=recording,ret=$('recRetention');
  $('studioDockNotes').hidden=active;
  capture.hidden=!active;
  if(ret){ret.hidden=!active;if(active){ret.textContent=$('saveAudio').checked?'Guardando audio':'Sin guardar audio';ret.dataset.keep=$('saveAudio').checked?'1':'0';}}
  if(!active)return;
  capture.classList.toggle('paused',paused);
  $('studioDockMode').textContent=paused?'En pausa':'Grabando';
  $('studioDockRetention').textContent=$('saveAudio').checked ? 'Guardando audio' : 'Sin guardar audio';
  $('studioDockRetention').dataset.keep=$('saveAudio').checked ? '1' : '0';
  $('studioDockClock').textContent=fmtClock(elapsedMs());
  $('studioDockPause').textContent=paused?'Reanudar':'Pausar';
  $('studioDockPause').disabled=$('pause').disabled;
  $('studioDockStop').disabled=$('rec').disabled;
}
// Reutiliza los controles principales, incluidas sus confirmaciones y estados.
$('studioDockPause').addEventListener('click',()=>$('pause').click());
$('studioDockStop').addEventListener('click',()=>$('rec').click());
function stopUI(){
  recordingService(false);
  recording = false; endClock(); paused = false; clearInterval(clockT); clockT = null;
  $('captureWarning').hidden = true; $('captureWarning').textContent = '';
  $('lv').style.display = 'none'; $('lvTxt').textContent = ''; $('rec').classList.remove('on'); $('rec').textContent = 'Grabar';
  setCtl(false); updClock();
}
function micErrorMessage(e){
  const name = e && e.name ? String(e.name) : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permiso de micrófono denegado. Habilitalo en los ajustes del navegador o del celular y volvé a intentar.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No se encontró ningún micrófono disponible en este dispositivo.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Otro programa está usando el micrófono o el sistema no pudo abrirlo.';
  }
  if (name === 'OverconstrainedError') {
    return 'El micrófono no admite la configuración de captura solicitada.';
  }
  return 'No se pudo usar el micrófono: ' + (e && e.message ? e.message : e);
}
// «Detener» de la notificación: la decisión ya está tomada, no vuelve a preguntar (la pantalla puede estar apagada).
let stopFromNotification = false;
window.addEventListener('dictavozStopRecording', () => {
  if (!recording) return recordingService(false);
  stopFromNotification = true;
  try { void $('rec').onclick(); } finally { stopFromNotification = false; }
});
// Aviso nativo (AudioRecordingCallback): Android silenció o devolvió el micrófono.
window.addEventListener('dictavozMicSilenced', () => {
  if (!recording) return;
  micSilenced = true; refreshCaptureWarning();
  logDiag('Micrófono silenciado por Android o por otra app.'); flash('⚠ Micrófono silenciado: no se está grabando tu voz.');
});
window.addEventListener('dictavozMicRestored', () => {
  if (!micSilenced) return;
  micSilenced = false; refreshCaptureWarning();
  logDiag('El micrófono volvió a estar disponible.'); flash('El micrófono volvió. Revisá si faltó algo.');
});
$('rec').onclick = async () => {
  if (!recording) {
    if (k2ReplaceMark()) {setStatus('Terminá la restauración antes de comenzar una grabación.');return;}
    if (!window.isSecureContext || !navigator.mediaDevices) { setStatus('El navegador no deja usar el micrófono con la página abierta de esta forma (' + location.protocol + '). Abrila desde una dirección que empiece con https.'); return; }
    if (feeding || busy || outstanding > 0) { setStatus('Todavía se está transcribiendo: esperá a que termine para grabar de nuevo.'); return; }
    if (anBusyN > 0) { setStatus('Esperá unos segundos: se está terminando de guardar el audio anterior.'); return; }
    if (convSaving) { setStatus('Esperá a que termine de guardarse la nota.'); return; }
    if (copiaBusyN > 0) { setStatus('Esperá a que termine la copia cifrada.'); return; }
    recEng = eng(); $('rec').disabled = true; audioOk = false;
    if (recEng === 'whisper' && $('saveAudio').checked) audioOk = anAudioReady();
    try {
      if (recEng === 'native') { startNative(); return; }
      recording = true;
      setStatus('Esperando permiso del micrófono…');
      await startWhisper();
      $('rec').classList.add('on'); $('rec').textContent = 'Detener'; beginClock(); setCtl(true); updateDockRecording();
    } catch (e) {
      if (cap) { stopCapture(cap); cap = null; }
      unlockWake();
      stopUI(); lockUI(false); clearInterval(timer); timer = null;
      setStatus(micErrorMessage(e));
    }
    $('rec').disabled = false;
    updateDockRecording();
  } else {
    if (!stopFromNotification && elapsedMs() > 60000 && !confirm('¿Detener la grabación? Lleva ' + fmtClock(elapsedMs()) + '.')) return;
    if (recEng === 'native') { stopNative(); return; }
    recording = false; stopUI();
    stopWhisper();
  }
};

/* Solo medidas de interfaz: nunca cambia la captura, el texto ni el foco del editor. */
function keyboardLayoutState(mobile, focused, layoutHeight, visualHeight, offsetTop, scale, baselineHeight){
  if (!mobile || !focused || scale > 1.05) return {open:false,inset:0};
  const inset = Math.max(0, Math.round(layoutHeight - visualHeight - offsetTop));
  return {open:inset > 120 || baselineHeight - visualHeight > 120, inset:inset > 120 ? inset : 0};
}
function initErgonomics(){
  const root = document.documentElement, dock = document.querySelector('.studio-dock'), viewport = window.visualViewport;
  let frame = 0, baselineHeight = window.innerHeight, lastWidth = window.innerWidth;
  const write = (name, value) => { if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name,value); };
  function measure(){
    frame = 0;
    const active = document.activeElement;
    const focused = !!(active && active.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button])'));
    const height = viewport ? viewport.height : window.innerHeight;
    const scale = viewport ? viewport.scale : 1;
    if (Math.abs(lastWidth - window.innerWidth) > 80) { baselineHeight = window.innerHeight; lastWidth = window.innerWidth; }
    else if (!focused) baselineHeight = Math.max(baselineHeight, window.innerHeight);
    const mobile = window.innerWidth <= 1024 && matchMedia('(pointer:coarse)').matches;
    const state = keyboardLayoutState(mobile, focused, window.innerHeight, height, viewport?.offsetTop || 0, scale, baselineHeight);
    document.body.classList.toggle('keyboard-open',state.open);
    write('--keyboard-inset',state.inset + 'px');
    write('--visual-height',Math.round(height) + 'px');
    write('--visual-top',Math.round(viewport?.offsetTop || 0) + 'px');
    write('--dock-height',Math.ceil(dock.getBoundingClientRect().height) + 'px');
    write('--dock-space',Math.ceil(dock.getBoundingClientRect().height + state.inset + 24) + 'px');
  }
  function schedule(){ if (!frame) frame = requestAnimationFrame(measure); }
  window.addEventListener('resize',schedule,{passive:true});
  document.addEventListener('focusin',schedule);
  document.addEventListener('focusout',schedule);
  viewport?.addEventListener('resize',schedule,{passive:true});
  viewport?.addEventListener('scroll',schedule,{passive:true});
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(dock);
  else new MutationObserver(schedule).observe(dock,{subtree:true,attributes:true,childList:true,characterData:true});
  schedule();
}
/* U5 · Apariencia. La aplica antes de pintar el script de la cabecera (dvTheme); acá solo se sincroniza la fila de Ajustes y se guarda en la configuración existente. */
function applyTheme(value){
  const p = ['light','dark','auto'].includes(value) ? value : 'light';
  dvTheme.set(p);
  const r = document.querySelector('input[name=theme][value=' + p + ']'); if (r) r.checked = true;
}
const themePref = () => ['light','dark','auto'].find(v => $('theme-' + v).checked) || 'light';
function applyTextSize(value){
  const size = ['compact','normal','large'].includes(value) ? value : 'normal';
  document.documentElement.dataset.textSize = size;
  $('textSize').value = size;
}

/* Ayudas explícitas: botones nativos operables con toque, Enter y Espacio. */
document.querySelectorAll('.info-toggle').forEach(button => {
  button.addEventListener('click', () => {
    const help = document.getElementById(button.getAttribute('aria-controls'));
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    help.hidden = !expanded;
  });
});

/* ---------- Ajustes guardados ---------- */
const MODEL_HELP = {
  'Xenova/whisper-tiny': 'Tiny: más liviano y generalmente más rápido; puede omitir o confundir más palabras. Ideal para pruebas.',
  'Xenova/whisper-base': 'Base: equilibrio entre precisión y velocidad. Recomendado para uso cotidiano en el celular.',
  'Xenova/whisper-small': 'Small: prioriza la precisión, pero puede tardar bastante y usar más memoria.',
  [ALTOQUE]: 'Al toque: el motor de Telegram. Es el más rápido y el que mejor escribe el español argentino.'
};
const isBundledModel = id => Array.isArray(window.DICTAVOZ_BUNDLED_MODELS) && window.DICTAVOZ_BUNDLED_MODELS.includes(id);
// Al toque (tinyasr) solo aparece donde viene incluido: la app Android. Va primero en la lista.
if (isBundledModel(ALTOQUE) && !hasOptEarly($('model'), ALTOQUE)) {
  const o = document.createElement('option'); o.value = ALTOQUE; o.textContent = 'Al toque · rápida y en español argentino';
  $('model').prepend(o);
}
function hasOptEarly(sel, v){ return [...sel.options].some(o => o.value === v); }
function updateModelHint(){
  const curModel = $('model').value;
  $('modelHint').textContent = (MODEL_HELP[curModel] || '') + (isBundledModel(curModel) ? ' Incluido en la app: funciona sin internet.' : '');
  if (androidModelPlugin() && !isBundledModel(curModel)) {
    $('modelHint').textContent += androidLocalModels.has(curModel) ? ' Listo sin internet.' : ' Falta descargarlo. Con Wi-Fi, tocá Descargar y esperá la confirmación antes de activar el modo avión.';
  }
  const now = document.getElementById('ajCalidadNow');
  if (now) { const motor = document.querySelector('input[name="eng"]:checked'); now.textContent = motor?.value === 'native' ? 'Dictado local del navegador' : ($('model').selectedOptions[0]?.textContent || ''); }
  const quick = document.getElementById('betaWhisperLabel');
  if (quick) {
    const motor = document.querySelector('input[name="eng"]:checked');
    const modelo = $('model').selectedOptions[0]?.textContent.split(' · ')[0] || 'Small';
    quick.textContent = motor?.value === 'native' ? 'Dictado local' : $('model').value === ALTOQUE ? 'Al toque' : 'Whisper · ' + modelo;
  }
}
if (globalThis.Capacitor?.isPluginAvailable?.('DictaVozWhisper')) {
  $('accel').querySelector('[value="auto"]').textContent = 'Automática';
  $('accel').querySelector('[value="cpu"]').textContent = 'Compatibilidad';
}
// En la app Android, «Compatibilidad» ('cpu') no se ofrece salvo que ya sea la elegida: sigue existiendo como plan B automático.
const isAndroidApp = () => Boolean(globalThis.Capacitor?.isNativePlatform?.());
function syncCompatOption(){
  const cpu = $('accel').querySelector('[value="cpu"]');
  if (cpu) cpu.hidden = isAndroidApp() && $('accel').value !== 'cpu';
}
$('accel').addEventListener('change', syncCompatOption);
$('model').addEventListener('change', updateModelHint);
const hasOpt = (sel, v) => [...sel.options].some(o => o.value === v);
// Preferencia visual de este navegador. No forma parte de la biblioteca ni de sus copias.
const WELCOME_SEEN = 'dictavoz.ui.bienvenida.v1';
let firstVisit = false;
let altoqueStart = false;   // primera vez con Al toque incluido: queda elegido y se guarda
let cfgMicRaw = false;  // marca de la migración única: en Android, «Audio natural» pasa a ser el micrófono por defecto
let cfgLastBackup = 0;   // U16: fecha de la última copia creada (milisegundos); único dato nuevo de Ajustes, sin datos de pacientes
function loadCfg(){
  applyTextSize('normal'); applyTheme('light');
  try {
    const savedConfig = localStorage.getItem(CKEY);
    const c = JSON.parse(savedConfig || '{}');
    firstVisit = savedConfig === null && localStorage.getItem(WELCOME_SEEN) !== '1';
    $('liveAnon').checked = false; // Solo anonimización posterior
    applyTextSize(c.textSize); applyTheme(c.theme);
    if (typeof c.pVolatile === 'boolean') $('pVolatile').checked = c.pVolatile;
    if (typeof c.learnAuto === 'boolean') $('learnAuto').checked = c.learnAuto;
    if (typeof c.listPreview === 'boolean') $('listPreview').checked = c.listPreview;
    if (typeof c.voseo === 'boolean') $('altoqueVoseo').checked = c.voseo;
    // Al toque pasa a ser el motor de entrada una sola vez (también al actualizar); después se respeta lo que se elija.
    // En una instalación sin ajustes no se guarda nada al abrir: así sigue contando como vacía para restaurar una copia.
    if (isBundledModel(ALTOQUE) && !c.altoque) { $('model').value = ALTOQUE; altoqueStart = savedConfig !== null; }
    else if (c.model && hasOpt($('model'), c.model)) $('model').value = c.model;
    else if (!c.model && isBundledModel('Xenova/whisper-base')) $('model').value = 'Xenova/whisper-base';
    else if (!c.model && matchMedia('(pointer:coarse)').matches) $('model').value = 'Xenova/whisper-base'; // en celulares, la opción rápida por defecto
    if (c.accel && hasOpt($('accel'), c.accel)) $('accel').value = c.accel;
    if (c.mic && hasOpt($('mic'), c.mic)) $('mic').value = c.mic;
    cfgMicRaw = c.micRaw === true;
    if (isAndroidApp()){
      // Instalación nueva, o 'std' guardado antes de esta versión: se pasa a 'raw' una sola vez. Después manda lo que elija la persona.
      if (!cfgMicRaw && (!c.mic || c.mic === 'std')) $('mic').value = 'raw';
      cfgMicRaw = true;
    }
    if (c.lockAfter && hasOpt($('lockAfter'), c.lockAfter)) $('lockAfter').value = c.lockAfter;
    if (c.eng) { const r = document.querySelector('input[name=eng][value=' + c.eng + ']'); if (r && !r.disabled) r.checked = true; }
    if (typeof c.replace === 'boolean') $('replace').checked = c.replace;
    if (typeof c.saveAudio === 'boolean') $('saveAudio').checked = c.saveAudio;
    if (Number.isFinite(c.lastBackupAt) && c.lastBackupAt > 0) cfgLastBackup = c.lastBackupAt;
  } catch (e) {}
  syncCompatOption();
  ajRefresh();
  if (altoqueStart) saveCfg();
}
const saveCfg = () => { if (typeof vault !== 'undefined' && vault.otherTab) return false; try { localStorage.setItem(CKEY, JSON.stringify({textSize:$('textSize').value, theme:(['light','dark','auto'].find(v => $('theme-' + v).checked) || 'light'), model:$('model').value, accel:$('accel').value, mic:$('mic').value, ...($('lockAfter').value !== 'exit' ? {lockAfter: $('lockAfter').value} : {}), eng:eng(), replace:$('replace').checked, saveAudio:$('saveAudio').checked, pVolatile:$('pVolatile').checked, learnAuto:$('learnAuto').checked, ...(isBundledModel(ALTOQUE) ? {voseo:$('altoqueVoseo').checked, altoque: 1} : {}), listPreview:$('listPreview').checked, ...(cfgMicRaw ? {micRaw:true} : {}), ...(cfgLastBackup ? {lastBackupAt: cfgLastBackup} : {})})); return true; } catch (e) { return false; } };
$('textSize').addEventListener('change', () => { applyTextSize($('textSize').value); if (!saveCfg()) flash('El tamaño se aplicó, pero este navegador no permitió guardar el ajuste.'); });
document.querySelectorAll('input[name=theme]').forEach(r => r.addEventListener('change', () => { applyTheme(themePref()); if (!saveCfg()) flash('La apariencia se aplicó, pero este navegador no permitió guardar el ajuste.'); }));
['model', 'accel', 'mic', 'lockAfter', 'replace', 'saveAudio', 'pVolatile', 'learnAuto', 'altoqueVoseo'].forEach(id => $(id).addEventListener('change', saveCfg));
$('listPreview').addEventListener('change', () => { saveCfg(); renderConv(); });   // B3: campo opcional de la configuración existente; solo cambia lo que se muestra
document.querySelectorAll('input[name=eng]').forEach(r => r.addEventListener('change', () => { setStatus(''); saveCfg(); updateModelHint(); }));

/* ---------- Borrador autoguardado: sobrevive a recargas y cierres ---------- */
let lastDraft = '', draftWriteQueue = Promise.resolve(), draftErrorShown = false, draftWriteVersion = 0;
const snap = () => JSON.stringify({title: $('title').value, text: $('text').value, tags, cur, baseline, anonBackup: anonBackup || null,
  conv: {open: convOpenId, target: convTargetId, targetSet: convTargetSet, editing: convEditingId, fromAudio: convFromAudio, recordedAt: convRecordedAt,
    audioId: convAudioId, audioMs: convAudioMs, audioBase: convAudioBase}});
/* Con bóveda, confirmar el volcado cifrado; sin bóveda, escribir sincrónicamente.
   La escritura sincrónica es necesaria en pagehide: una promesa en cola podría no ejecutarse al cerrar. */
async function draftWriteConfirmed(value, store, protection){
  await store.setItem(DRAFT, value);
  if (protection.state === 'open') {
    await protection.flush();
    if (!protection.saved(DRAFT)) return false;
  }
  return store.getItem(DRAFT) === value;
}
function draftWriteFailed(){
  if (!draftErrorShown) {
    draftErrorShown = true;
    flash('El borrador sigue visible, pero no se pudo confirmar su guardado. No cierres DictaVoz: liberá espacio y volvé a intentar.');
  }
  return false;
}
function saveDraft(){
  // En Android se vuelve a intentar con el estado nuevo cuando termine la transición.
  if (vault.transitioning) return Promise.resolve(false);
  const value = snap(), version = ++draftWriteVersion;
  if (vault.state === 'off' && !vault.nativeStorage) {
    if (vault.otherTab) return Promise.resolve(false);   // otra pestaña escribe (el aviso ya está a la vista)
    // localStorage es sincrónico: no esperar a una microtarea para guardar la última edición.
    try {
      if (vaultStore.getItem(DRAFT) !== value) vaultStore.setItem(DRAFT, value);
      if (vaultStore.getItem(DRAFT) !== value) throw new Error('escritura no confirmada');
      lastDraft = value; draftErrorShown = false;
      return Promise.resolve(true);
    } catch (e) { return Promise.resolve(draftWriteFailed()); }
  }
  const write = draftWriteQueue.then(async () => {
    // Si llegó otra versión mientras esperábamos en la cola, nunca pisar la más reciente.
    if (version !== draftWriteVersion) return false;
    if (vault.readOnly || vault.otherTab || (vault.state !== 'open' && !(vault.nativeStorage && vault.state === 'off'))) return false;
    try {
      if (value === lastDraft && vault.saved(DRAFT) && vaultStore.getItem(DRAFT) === value) return true;
      const confirmed = await draftWriteConfirmed(value, vaultStore, vault);
      // Una escritura en curso puede haber sido superada por otra más reciente.
      if (version !== draftWriteVersion) return false;
      if (!confirmed) throw new Error('escritura no confirmada');
      lastDraft = value; draftErrorShown = false;
      return true;
    } catch (e) { return version === draftWriteVersion ? draftWriteFailed() : false; }
  });
  draftWriteQueue = write.then(() => {}, () => {});
  return write;
}
/* La nota se escribe antes de limpiar el borrador. Si esa limpieza falla,
   reconocer la misma nota ya confirmada evita crear un duplicado al recargar. */
function draftAlreadyConfirmed(d){
  if (!d || typeof d !== 'object' || !d.conv || typeof d.conv !== 'object' || !convStore.data || typeof d.text !== 'string') return false;
  // El título, las etiquetas o un respaldo de anonimización pendiente son trabajo independiente sin confirmar.
  if ((typeof d.title === 'string' && d.title.trim()) || (Array.isArray(d.tags) && d.tags.length) || (d.anonBackup && typeof d.anonBackup.text === 'string')) return false;
  const c = d.conv, audioId = typeof c.audioId === 'string' && c.audioId ? c.audioId : null;
  const same = e => e.text === d.text && (e.audioId || null) === audioId;
  if (typeof c.editing === 'string' && c.editing) {
    const saved = convStore.data.entries.find(e => e.id === c.editing);
    if (!saved || !same(saved)) return false;
    // Una edición puede agregar partes de audio sin cambiar texto ni audioId.
    // Solo está confirmada si la nota reconoce MÁS partes que antes de la edición.
    if (Number.isInteger(c.audioBase) && c.audioBase >= 1)
      return Number.isInteger(saved.audioParts) && saved.audioParts > c.audioBase;
    return true;
  }
  // La fecha de inicio del borrador también se registra como recordedAt en la nota.
  // No inferir un guardado a partir de un texto igual escrito en otro momento.
  if (!Number.isFinite(c.recordedAt) || c.recordedAt <= 0) return false;
  return convStore.data.entries.some(e => e.recordedAt === c.recordedAt && same(e));
}
function restoreDraft(){
  let staleConfirmed = false, storedDraft = null;
  try {
    storedDraft = vaultStore.getItem(DRAFT);
    const d = JSON.parse(storedDraft || 'null');
    staleConfirmed = draftAlreadyConfirmed(d);
    if (staleConfirmed) {
      flash('Esta nota ya estaba guardada: no se restauró el borrador anterior ni se duplicó.');
    // E2: también si solo quedó un audio pendiente (grabación cortada antes de que hubiera texto).
    } else if (d && ((d.text || '').trim() || (d.title || '').trim() || (d.conv && typeof d.conv.audioId === 'string' && d.conv.audioId))) {
      cur = d.cur || null; $('title').value = d.title || ''; $('text').value = d.text || ''; baseline = d.baseline || ''; tags = d.tags || [];
      if (d.anonBackup && typeof d.anonBackup === 'object' && typeof d.anonBackup.text === 'string') {
        anonBackup = {title: typeof d.anonBackup.title === 'string' ? d.anonBackup.title : '', text: d.anonBackup.text, baseline: typeof d.anonBackup.baseline === 'string' ? d.anonBackup.baseline : d.anonBackup.text};
        $('undo').disabled = false; $('anon').disabled = true;
      }
      renderChips();
      const c = d.conv && typeof d.conv === 'object' ? d.conv : {};
      convOpenId = convHas(c.open) ? c.open : null;
      convEditingId = typeof c.editing === 'string' && convEntry(c.editing) ? c.editing : null;
      convTargetSet = !!c.targetSet; convTargetId = convHas(c.target) ? c.target : null;
      convFromAudio = !!c.fromAudio; convRecordedAt = Number.isFinite(c.recordedAt) ? c.recordedAt : null;
      convAudioId = typeof c.audioId === 'string' && c.audioId && c.audioId.length <= 64 ? c.audioId : null;
      convAudioMs = Number.isInteger(c.audioMs) && c.audioMs >= 0 ? c.audioMs : null;
      convAudioBase = convEditingId && convAudioId && Number.isInteger(c.audioBase) && c.audioBase >= 1 ? c.audioBase : null;
      // Borrador viejo: si la nota guardada ya confirmó ese audio con MÁS partes que las del borrador, la edición ya se guardó y no hay nada que recortar.
      const enNota = convEditingId && convEntry(convEditingId);
      if (convAudioBase !== null && enNota && enNota.audioId === convAudioId && Number.isInteger(enNota.audioParts) && enNota.audioParts > convAudioBase) convAudioBase = null;
      renderConv(); refreshAnonPreview();
      if ((d.text || '').trim()) flash(convEditingId ? 'Se recuperó una edición sin guardar. Tocá Guardar o Cancelar edición.' : 'Se recuperó un mensaje sin guardar. Tocá Guardar o Descartar.');
    }
    const u = JSON.parse(vaultStore.getItem(UNDO) || 'null');
    if (u) { clearBackup = u; $('undoClear').hidden = false; }
  } catch (e) {}
  // Si quedó el borrador de una nota confirmada, intentar limpiarlo sin perder la nota.
  lastDraft = staleConfirmed ? storedDraft : snap();
  if (staleConfirmed) void saveDraft();
}
setInterval(saveDraft, 1500);
// Sin bóveda, cada tecla queda persistida antes de un cierre brusco de la página.
['text', 'title'].forEach(id => $(id).addEventListener('input', () => { if (vault.state === 'off') void saveDraft(); }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void saveDraft(); });
window.addEventListener('pagehide', () => { void saveDraft(); });

/* Borrado optativo y limitado a copias de texto; no se eliminan audios ni diccionarios. */
const TEXT_STORAGE_KEYS = [KEY, CONV_KEY, DRAFT, UNDO];
function removeLocalTextKeys(store, keys) {
  try { for (const k of keys) store.removeItem(k); return true; }
  catch (e) { return false; }
}
function refreshLocalTextInfo() {
  let draft = false, undo = false;
  try { draft = vaultStore.getItem(DRAFT) !== null; undo = vaultStore.getItem(UNDO) !== null; } catch (e) {}
  const nConv = convStore.data ? convStore.data.entries.length : 0;
  const total = nConv || notes.length;
  $('localTextInfo').textContent = total + ' nota(s) guardada(s) · ' + (draft ? 'borrador almacenado' : 'sin borrador almacenado') + ' · ' + (undo ? 'copia para deshacer almacenada' : 'sin copia para deshacer');
}
$('localPrivacy').addEventListener('toggle', () => { if ($('localPrivacy').open) refreshLocalTextInfo(); });
$('clearLocalTexts').onclick = async () => {
  if (recording || busy || outstanding > 0 || feeding) { flash('Primero detené y terminá de transcribir antes de borrar los textos locales.'); return; }
  if (convSaving || anBusyN > 0) { flash('Esperá a que termine el guardado actual antes de borrar los textos locales.'); return; }
  if (vault.readOnly) { flash('No se borraron los textos: DictaVoz está abierta en otra pestaña.'); return; }
  if (!confirm('¿Eliminar los cuadernos, notas y borradores de este navegador, incluido el texto visible y la opción de deshacer? No se puede revertir. Las descargas y los audios no se borrarán.')) return;
  if (vault.nativeStorage && vault.state === 'off') {
    try { await vaultDisk.atomic(TEXT_STORAGE_KEYS.map(k => [k, null])); }
    catch (e) { flash('No se pudo confirmar el borrado. Los textos no se modificaron.'); return; }
  } else {
    if (!removeLocalTextKeys(vaultStore, TEXT_STORAGE_KEYS)) { flash('No se pudieron eliminar todos los textos locales. Revisá la configuración del navegador.'); return; }
    if (vault.nativeStorage) {
      await vault.flush();
      if (TEXT_STORAGE_KEYS.some(k => !vault.saved(k))) { flash('No se pudo confirmar el borrado de todos los textos. No cierres DictaVoz.'); return; }
    }
  }
  notes = []; cur = null; tags = []; baseline = ''; clearBackup = null; lastAnonSaved = null;
  convStore.data = convEmpty(); convOpenId = null; convComposeNew = false; convEditingId = null;
  convAudioId = null; convAudioMs = null; convAudioBase = null; convCtx++; convResetPending();
  $('title').value = ''; $('text').value = ''; $('undoClear').hidden = true; $('learn').textContent = '';
  renderChips(); renderList(); renderConv(); resetEdit(); resetLive();
  lastDraft = snap(); updWC(); refreshLocalTextInfo();
  if (vault.state === 'open') void vault.flush();
  flash('Se borraron los cuadernos, las notas y los borradores locales. No se borraron descargas, audios ni configuraciones.');
};

let lastWC = null;
function updWC(){
  const v = $('text').value;
  if (v === lastWC) return; lastWC = v;
  const w = nWords(v);
  $('wc').textContent = w.toLocaleString('es-AR') + (w === 1 ? ' palabra' : ' palabras');
  $('cc').textContent = v.length ? v.length.toLocaleString('es-AR') + ' caracteres' : '';
}
$('text').addEventListener('input', updWC);
setInterval(updWC, 300);
initErgonomics(); loadCfg(); updateModelHint();
if (androidModelPlugin()) androidCatalogReady = initAndroidModels();
// Al toque: se prepara apenas abre la app (unos segundos), para que la primera grabación no espere al motor.
if (isAlToque()) setTimeout(() => { if (!recording && !busy && isAlToque()) ensureModel().catch(() => {}); }, 2500);
function finishWelcome(){
  if ($('firstWelcome').hidden) return;
  $('firstWelcome').hidden = true;
  try { localStorage.setItem(WELCOME_SEEN, '1'); } catch { /* Se cierra para esta visita. */ }
}
$('welcomeStart').addEventListener('click', () => { finishWelcome(); $('rec').focus(); });
$('rec').addEventListener('click', finishWelcome);
document.querySelector('.studio-nav').addEventListener('click', finishWelcome);
// Protección cifrada: no bloquear mientras se graba o transcribe; guardar el borrador antes de bloquear.
vaultSetHooks(() => recording || busy || outstanding > 0 || feeding || anBusyN > 0 || copiaBusyN > 0 || k2ReplaceActive, saveDraft);   // cifrar un archivo, y crear o comprobar una copia, también cuentan como uso
vaultWhenReady(() => { loadNotes(); loadDict(); loadPeople(); loadGenerator(); updateGeneratorUI(); renderList(); convInit(); restoreDraft(); updWC(); });
vaultWhenReady(() => {
  if (firstVisit && vault.state === 'off' && !vault.otherTab && !convStore.data?.conversations.length && !$('text').value.trim()) {
    $('firstWelcome').hidden = false;
  }
});
vaultWhenReady(async () => { if (!vault.otherTab) await purgeLegacyAudioDb(); await anRepairPlainOnOpen(); if (anUsable()) await anReviewOnOpen(); });   // P6 (A8/A14) + recuperación de audios por nota
syncDictRetention();

/* Corrección explícita: una aparición, reglas futuras solo con consentimiento. */
function correctionRuleLines(source, original){
  return dictEntries(source).filter(e=>ruleKey(e.a)===ruleKey(original));
}
function correctionDictionary(source,original,replacement){
  return dictConfirm(source,original,replacement);
}
function correctionCanRemember(text,start,end){
  const chosen=text.slice(start,end);
  return !/[\r\n]/.test(chosen) && /^[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*(?:\s+[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*)*$/u.test(chosen)
    && !/[\p{L}\p{N}'’]/u.test(text[start-1]||'') && !/[\p{L}\p{N}'’]/u.test(text[end]||'');
}
(()=>{
  const editor=$('text'),button=$('correctSelection'),quick=$('quickCorrect'),dialog=$('correctionDialog');
  const replacement=$('correctionReplacement'),remember=$('correctionRemember'),error=$('correctionError'),notice=$('correctionRuleNotice');
  let selection=null,lastChoice=null,lastInputAt=0;
  // El menú Copiar/Pegar de Android es nativo: el acceso de corrección es un botón propio.
  function choiceFromEditor(){
    const text=editor.value;
    let start=editor.selectionStart,end=editor.selectionEnd;
    if(start==null||end==null||!text)return null;
    if(start===end){
      const word=/[\p{L}\p{N}'’]/u;
      if(!word.test(text[start]||'')&&!word.test(text[start-1]||''))return null;
      if(!word.test(text[start]||''))start--;
      end=start+1;
      while(start>0&&word.test(text[start-1]))start--;
      while(end<text.length&&word.test(text[end]))end++;
    } else {
      while(start<end&&/\s/.test(text[start]))start++;
      while(end>start&&/\s/.test(text[end-1]))end--;
    }
    if(start===end)return null;
    return {text,start,end,original:text.slice(start,end)};
  }
  function updateQuick(){
    if(dialog.open||document.activeElement!==editor||Date.now()-lastInputAt<220)return;
    const chosen=choiceFromEditor();
    lastChoice=chosen;
    if(!chosen){quick.hidden=true;return;}
    const short=chosen.original.replace(/\s+/g,' ');
    quick.textContent=short.length>24?'Corregir selección':'Corregir «'+short+'»';
    quick.hidden=false;
  }
  function queueQuick(delay){setTimeout(updateQuick,delay);}
  ['click','mouseup','keyup','select'].forEach(type=>editor.addEventListener(type,()=>queueQuick(0)));
  editor.addEventListener('touchend',()=>{queueQuick(80);queueQuick(340);},{passive:true});
  document.addEventListener('selectionchange',()=>{if(document.activeElement===editor)queueQuick(80);});
  editor.addEventListener('input',()=>{lastInputAt=Date.now();lastChoice=null;quick.hidden=true;});
  editor.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==editor)quick.hidden=true;},300));
  function updateNotice(){
    if(!selection)return;
    const existing=correctionRuleLines($('dict').value,selection.original);
    notice.hidden=!remember.checked||!existing.length;
    notice.textContent=existing.length?'Ya hay una corrección para «'+selection.original+'». Al aplicar, la reemplazás por la nueva.':'';
    error.textContent='';
  }
  function openCorrection(chosen){
    if(!chosen||chosen.text!==editor.value){
      flash('Primero tocá una palabra o seleccioná una frase en la transcripción.');
      editor.focus();
      return;
    }
    selection=chosen;
    quick.hidden=true;
    $('correctionOriginal').value=selection.original;
    replacement.value=selection.original;
    remember.checked=false;remember.disabled=!correctionCanRemember(chosen.text,chosen.start,chosen.end);
    notice.hidden=!remember.disabled;
    notice.textContent=remember.disabled?'Podés corregir esta selección. Para recordarla, seleccioná palabras completas sin signos de puntuación.':'';
    error.textContent='';
    dialog.showModal();replacement.focus();replacement.select();
  }
  // Guardamos la selección antes de que el botón tome el foco y Android la cierre.
  quick.addEventListener('click',()=>openCorrection(lastChoice&&lastChoice.text===editor.value?lastChoice:choiceFromEditor()));
  button.addEventListener('click',()=>openCorrection(lastChoice&&lastChoice.text===editor.value?lastChoice:choiceFromEditor()));
  remember.addEventListener('change',updateNotice);
  $('correctionCancel').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{selection=null;lastChoice=null;quick.hidden=true;button.focus();});
  $('correctionForm').addEventListener('submit',event=>{
    event.preventDefault();
    if(!selection)return;
    const value=replacement.value.trim();
    if(!value){error.textContent='Escribí la palabra o frase correcta.';return;}
    if(value===selection.original){error.textContent='Escribí una corrección diferente del texto seleccionado.';return;}
    if(editor.value!==selection.text){error.textContent='La transcripción cambió mientras corregías. Cancelá y seleccioná de nuevo para no perder texto.';return;}
    if(remember.checked&&(/[\r\n]/.test(value)||value.includes('=>'))){error.textContent='Para recordar la corrección, usá una sola línea sin el símbolo =>.';return;}
    const updated=selection.text.slice(0,selection.start)+value+selection.text.slice(selection.end);
    if(remember.checked){
      const next=correctionDictionary($('dict').value,selection.original,value);
      try{vaultStore.setItem(DKEY,next);}catch(e){error.textContent='No se pudo guardar la regla. Desmarcá «Recordar» para corregir solo este texto.';return;}
      $('dict').value=next;updDict(false);
    }
    editor.value=updated;
    editor.setSelectionRange(selection.start,selection.start+value.length);
    editor.dispatchEvent(new Event('input',{bubbles:true}));
    saveDraft();
    const saved=remember.checked;
    dialog.close();
    if(saved) flash('Palabra corregida. Reemplazo guardado en Ajustes → Diccionario y correcciones.');
    else { flash('Corrección aplicada.'); learnFromEdits(); }
  });
})();

/* HF 2 · Los controles originales conservan su estado y sus eventos de guardado. */
(function initPreferenceSheets(){
  const sheet = $('hfSheet'), choices = $('hfOptions');
  const triggers = [...document.querySelectorAll('[data-pick]')];
  const labels = {light:'Fichas · Clara',dark:'Hilos · Nocturna',auto:'Automática'};
  const descriptions = {
    theme:['Fondo claro y tonos verdes.','Fondo oscuro y acentos turquesa.','Sigue la apariencia del sistema.'],
    mic:['Reduce ruido y eco.','Regula el nivel de la voz.','Graba sin filtros.'],
    accel:['Elige el motor disponible.','Si la transcripción falla.'],
    lockAfter:['Al cambiar de app o apagar la pantalla.','Si volvés antes, sigue abierta.','Si volvés antes, sigue abierta.','Si volvés antes, sigue abierta.']
  };
  function refresh(){
    for (const btn of triggers){
      const id = btn.dataset.pick;
      btn.querySelector('small').textContent = id === 'theme' ? labels[themePref()] : $(id).selectedOptions[0]?.textContent;
      btn.disabled = id !== 'theme' && $(id).disabled;
    }
  }
  $('ajAppearance').hidden = true;
  $('textSize').closest('.aj-field').hidden = true;
  for (const id of ['mic','accel','lockAfter']){
    $(id).hidden = true;
    document.querySelector('label[for="'+id+'"]').hidden = true;
    new MutationObserver(refresh).observe($(id),{attributes:true,attributeFilter:['disabled']});
  }
  // El bloqueo al salir solo existe en la app Android.
  $('pick-lockAfter').hidden = !globalThis.Capacitor?.isNativePlatform?.();
  $('hfClose').onclick = () => sheet.close();
  for (const btn of triggers){
    btn.setAttribute('aria-haspopup','dialog');
    btn.onclick = () => {
      const id = btn.dataset.pick, theme = id === 'theme';
      $('hfTitle').textContent = btn.querySelector('b').textContent;
      choices.replaceChildren();
      const options = theme ? document.querySelectorAll('input[name=theme]') : $(id).options;
      [...options].forEach((option,i) => {
        if (option.hidden && !option.selected) return;   // «Compatibilidad» escondida en Android
        const b = document.createElement('button'), text = document.createElement('span');
        b.type = 'button';
        b.setAttribute('aria-pressed',String(theme ? option.checked : option.selected));
        text.textContent = theme ? labels[option.value] : option.textContent;
        if (descriptions[id]){
          const hint = document.createElement('small');
          hint.textContent = descriptions[id][i];
          text.append(hint);
        }
        b.append(text);
        b.onclick = () => {
          if (theme) option.click();
          else if (!$(id).disabled && !option.disabled){
            $(id).value = option.value;
            $(id).dispatchEvent(new Event('change',{bubbles:true}));
          }
          sheet.close();
          refresh();
        };
        choices.append(b);
      });
      sheet.showModal();
      choices.querySelector('[aria-pressed=true]')?.focus();
    };
  }
  document.addEventListener('change',refresh);
  refresh();
})();

/* Las etiquetas editan la misma lista temporal que lee el anonimizador. */
(function initAnonRules(){
  const panel = $('studioAnonConfig');
  $('hfRules').onclick = () => {
    document.querySelector('[data-delta-view="anonimizar"]').click();
    panel.open = true;
    panel.querySelector('summary').focus();
    panel.scrollIntoView({block:'start'});
  };
  for (const id of ['hideX','keepX']){
    const source = $(id), controls = document.createElement('div'), input = document.createElement('input');
    const tags = document.createElement('div'), add = document.createElement('button');
    input.type = 'text'; input.id = id+'New'; input.placeholder = source.placeholder;
    input.autocomplete = 'off'; input.spellcheck = false;
    document.querySelector('label[for="'+id+'"]').htmlFor = input.id;
    source.hidden = true;
    tags.className = 'hf-tags'; controls.className = 'hf-entry';
    add.type = 'button'; add.textContent = 'Agregar';
    controls.append(input,add); source.after(tags,controls);
    const terms = () => source.value.split(',').map(t=>t.trim()).filter(Boolean);
    function draw(){
      tags.replaceChildren();
      terms().forEach((term,i) => {
        const chip = document.createElement('button');
        chip.type = 'button'; chip.textContent = term+' ×';
        chip.setAttribute('aria-label','Quitar '+term);
        chip.onclick = () => {
          const list = terms(); list.splice(i,1); source.value = list.join(', ');
          draw(); input.focus();
        };
        tags.append(chip);
      });
    }
    function commit(){
      if (!input.value.trim()) return;
      source.value = [...new Set(terms().concat(input.value.split(',').map(t=>t.trim()).filter(Boolean)))].join(', ');
      input.value = ''; draw();
    }
    input.onblur = commit;
    add.onclick = () => { commit(); input.focus(); };
    input.onkeydown = e => { if (e.key==='Enter' && !e.isComposing){ e.preventDefault(); commit(); } };
    $('anon').addEventListener('click',commit,true);
    source.oninput = draw;
    draw();
  }
})();

/* Hojas y diálogos comunes: tocar el fondo oscurecido equivale a cerrar o cancelar. Las preguntas donde se puede
   perder algo (contraseñas, borrar, salir) no entran acá. La de corregir solo se cierra si no se escribió nada. */
(function initBackdropClose(){
  const closers = {hfSheet:'hfClose', convMoveDialog:'convMoveCancel', convOrigDialog:'convOrigClose',
    convExportDialog:'convExportCancel', correctionDialog:'correctionCancel'};
  let start = '';
  const typed = () => [...$('correctionDialog').querySelectorAll('input,textarea')]
    .map(el => el.type === 'checkbox' ? String(el.checked) : el.value).join('\u0000');
  new MutationObserver(() => { if ($('correctionDialog').open) start = typed(); })
    .observe($('correctionDialog'), {attributes:true, attributeFilter:['open']});
  for (const [id, closer] of Object.entries(closers)){
    const dlg = $(id);
    const outside = ev => {
      if (ev.target !== dlg) return false;
      const r = dlg.getBoundingClientRect();
      return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
    };
    let down = false;
    dlg.addEventListener('pointerdown', ev => { down = outside(ev); });
    dlg.addEventListener('click', ev => {
      const close = down && outside(ev); down = false;
      if (!close || (id === 'correctionDialog' && typed() !== start)) return;
      $(closer).click();
    });
  }
})();
