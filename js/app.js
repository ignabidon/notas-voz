/* ====================================================================
   Estado general
   ==================================================================== */
const $ = id => document.getElementById(id);
const KEY = 'notasvoz.gamma.v1', DKEY = 'notasvoz.gamma.dict.v1', CKEY = 'notasvoz.gamma.cfg.v1', DRAFT = 'notasvoz.gamma.draft.v1', UNDO = 'notasvoz.gamma.undo.v1';
let notes = [], cur = null, tags = [], activeTag = null, anonBackup = null, lastAnonSaved = null, baseline = '', clearBackup = null;
function validNotes(value){
  if (!Array.isArray(value)) return [];
  return value.filter(n => n && typeof n === 'object' && typeof n.id === 'string' && typeof n.text === 'string')
    .map(n => ({id:n.id, text:n.text, title:typeof n.title === 'string' ? n.title : '',
      ts:Number.isFinite(n.ts) && Math.abs(n.ts) < 8640000000000000 ? n.ts : 0,
      tags:Array.isArray(n.tags) ? n.tags.filter(t => typeof t === 'string') : []}));
}
let notesReadWarning = false;
// Con la protección activada, las notas se leen recién al desbloquear (vaultWhenReady, al final).
function loadNotes(){
  try { const raw = JSON.parse(vaultStore.getItem(KEY) || '[]'); notes = validNotes(raw); notesReadWarning = !Array.isArray(raw) || raw.length !== notes.length || raw.some(n => typeof n.title !== 'string' || !Number.isFinite(n.ts) || !Array.isArray(n.tags) || n.tags.some(t => typeof t !== 'string'));  }
  catch (e) { notes = []; notesReadWarning = true; }
}
// No sobrescribir un almacenamiento inválido silenciosamente al guardar una nota.

const setStatus = s => $('status').textContent = s;
let ft; const flash = s => { $('flash').textContent = s; clearTimeout(ft); ft = setTimeout(() => $('flash').textContent = '', 6000); };
const persist = () => { if (notesReadWarning && !confirm('Hay datos locales con formato inválido. Guardar reemplaza esa lista por las notas recuperables. ¿Continuar?')) return false; try { vaultStore.setItem(KEY, JSON.stringify(notes)); notesReadWarning = false; return true; } catch (e) { flash('No se pudo guardar en este navegador.'); return false; } };
const eng = () => document.querySelector('input[name=eng]:checked').value;
const nWords = s => (s.match(WORDS) || []).length;

/* ---------- Notas ---------- */
function fmt(ts){ return new Date(ts).toLocaleString('es-AR', {dateStyle:'short', timeStyle:'short'}); }
function refreshAnonPreview(){
  const txt = $('text').value;
  // Si se edita una nota guardada cuyo texto original sigue intacto en Cuadernos y el editor ya está anonimizado, recuperar el respaldo para Deshacer.
  if (!anonBackup && convEditingId && typeof convEntry === 'function') {
    const saved = convEntry(convEditingId);
    if (saved && saved.text !== txt && ANON_TAG_RE.test(txt) && !ANON_TAG_RE.test(saved.text)) {
      anonBackup = {title: $('title').value, text: saved.text, baseline: saved.text};
      $('undo').disabled = false;
    }
  }
  const edit = $('anonEditNote');
  const anchor = $('undo').disabled ? $('anonVoiceNotice') : $('anonActions');
  if (edit.nextElementSibling !== anchor) anchor.before(edit);
  const box = $('anonPreview'), re = /\[[^\[\]\n]{1,60}\]/g;
  const empty = !txt.trim();
  $('anonChoose').hidden = !empty;
  $('hfEmpty').hidden = !empty;
  $('privacidad').classList.toggle('hf-empty',empty);
  $('anonPreviewLabel').textContent = $('undo').disabled ? 'Vista previa' : 'Revisá los cambios';
  $('anon').disabled = empty || !!anonBackup;
  if ($('anonCopy')) $('anonCopy').hidden = $('undo').disabled || empty;
  box.textContent = '';
  let last = 0, m;
  while ((m = re.exec(txt))) {
    if (m.index > last) box.append(document.createTextNode(txt.slice(last, m.index)));
    const chip = document.createElement('span'); chip.className = 'anon-chip'; chip.textContent = m[0]; box.append(chip);
    last = m.index + m[0].length;
  }
  if (last < txt.length) box.append(document.createTextNode(txt.slice(last)));
}
new MutationObserver(() => { if (document.body.dataset.view === 'anonimizar') refreshAnonPreview(); }).observe(document.body, {attributes: true, attributeFilter: ['data-view']});
function resetEdit(){ anonBackup = null; ackTxt = null; $('undo').disabled = true; $('anon').disabled = false; if ($('anonCopy')) $('anonCopy').hidden = true; $('anonRes').textContent = ''; $('learn').innerHTML = ''; $('susBox').innerHTML = ''; }
function renderList(){
  const l = $('list'); l.innerHTML = '';
  const f = $('filt'); f.innerHTML = '';
  const all = [...new Set(notes.flatMap(n => n.tags || []))].sort();
  if (activeTag && !all.includes(activeTag)) activeTag = null;
  all.forEach(t => { const b = document.createElement('button'); b.className = 'chip' + (t === activeTag ? ' sel' : ''); b.textContent = t; b.onclick = () => { activeTag = activeTag === t ? null : t; renderList(); }; f.append(b); });
  const shown = notes.filter(n => !activeTag || (n.tags || []).includes(activeTag));
  if (!shown.length) { l.innerHTML = '<div class="warn">' + (notes.length ? 'Ninguna nota con esa etiqueta.' : 'Todavía no hay notas guardadas.') + '</div>'; return; }
  shown.slice().sort((a,b)=>b.ts-a.ts).forEach(n => {
    const d = document.createElement('div'); d.className = 'n';
    const s = document.createElement('span'); s.textContent = n.title || 'Sin título';
    const sm = document.createElement('small'); sm.textContent = fmt(n.ts) + ' · ' + nWords(n.text || '').toLocaleString('es-AR') + ' palabras' + ((n.tags || []).length ? ' · ' + n.tags.join(', ') : '');
    const o = document.createElement('button'); o.textContent = 'Abrir';
    o.onclick = () => { if (isUnsaved()) { stash(); flash('Tenías texto sin guardar: se recupera con «Deshacer borrado».'); } cur = n.id; $('title').value = n.title; $('text').value = n.text; baseline = n.text; tags = (n.tags || []).slice(); renderChips(); resetEdit(); resetLive(); window.scrollTo({top:0, behavior:'smooth'}); };
    const x = document.createElement('button'); x.textContent = 'Borrar'; x.className = 'ghost danger';
    x.onclick = () => { if (confirm('¿Borrar esta nota?')) { notes = notes.filter(m => m.id !== n.id); if (cur === n.id) cur = null; persist(); renderList(); } };
    d.append(s, sm, o, x); l.append(d);
  });
}
/* ---------- Notas en cuadernos (rediseño conversacional, fase 3) ----------
   El editor es el «mensaje sin guardar». Guardar lo agrega como burbuja a un cuaderno, con la fecha y hora de
   guardado; sin Guardar no queda en ningún cuaderno (la recuperación automática del borrador se mantiene).
   Grabar desde Audio (captura global) siempre va a un cuaderno nuevo; grabar o escribir con un cuaderno abierto en
   Notas la agrega ahí. Todo se muestra con textContent. Las notas anteriores (notasvoz.gamma.v1) no se tocan. */
const convStore = convMakeStore(vaultStore, () => vault.state === 'off' || vault.state === 'open');
let convOpenId = null, convTargetId = null, convTargetSet = false, convEditingId = null, convFromAudio = false, convRecordedAt = null;
let convComposeNew = false, convEditorCollapsed = false;
/* U12: destino elegido en Dictar. Vive solo en memoria (no se guarda en ningún lado): al abrir la app de nuevo vuelve a «Cuaderno nuevo».
   convDictar = la nota pendiente nació en Dictar, así que el selector todavía puede cambiarle el destino; convDictarArmed = «Escribir una nota» desde Dictar. */
let dictDestId = null, dictDestName = '', convDictar = false, convDictarArmed = false;
let convAudioId = null, convAudioMs = null;   // E2: audio cifrado pendiente de unir a la nota que se está escribiendo o editando
// E2 (correcciones): convAudioBase = cuántas partes tenía el audio de la nota en edición antes de grabarle encima (null: no se agregó nada).
// convCtx cambia cada vez que el editor pasa a otra nota: un audio que termina de guardarse tarde solo se une si sigue siendo la misma.
let convAudioBase = null, convCtx = 0, convSaving = false;
const convAudioWork = () => recording || busy || outstanding > 0 || feeding || anBusyN > 0 || convSaving;
let convUndoData = null, convUndoTimer = null, convMoveMode = null;
const convHas = id => !!(convStore.data && convStore.data.conversations.some(c => c.id === id));
const convTitleOf = id => { const c = convStore.data && convStore.data.conversations.find(x => x.id === id); return c ? c.title : ''; };
const convEntry = id => convStore.data && convStore.data.entries.find(e => e.id === id);
function convDest(){
  const e = convEditingId && convEntry(convEditingId); if (e) return e.conversationId;
  if (convTargetSet) return convTargetId && convHas(convTargetId) ? convTargetId : null;
  return convOpenId;
}
function convResetPending(){ convTargetId = null; convTargetSet = false; convEditingId = null; convFromAudio = false; convRecordedAt = null; convDictar = false; convDictarArmed = false; }
/* Al empezar un mensaje nuevo (grabación, archivo o primera letra) se fija su destino. */
function convStartPending(fromAudio){
  if (fromAudio) convEditorCollapsed = false;
  if (convEditingId) { if (fromAudio) convFromAudio = true; refreshConvTarget(); return; }
  if (!convTargetSet || !$('text').value.trim()) {
    // Desde Dictar (o «Escribir una nota» en Dictar) el destino lo decide el selector; dentro de un cuaderno, ese cuaderno (U7).
    const fromDictar = (fromAudio && document.body.dataset.view !== 'transcripcion') || (convDictarArmed && !convOpenId);
    convTargetId = fromDictar ? (dictDestId && convHas(dictDestId) ? dictDestId : null) : convOpenId;
    convDictar = fromDictar; convDictarArmed = false;
    convTargetSet = true; convRecordedAt = Date.now(); convFromAudio = !!fromAudio;
  } else if (fromAudio) convFromAudio = true;
  refreshConvTarget(); renderConv();
}
function refreshConvTarget(){
  const t = $('convTarget');
  $('convCancelEdit').hidden = !convEditingId;
  $('convDiscard').hidden = !!convEditingId;
  if (!convStore.data) { t.textContent = 'Los cuadernos no están disponibles todavía. Lo que escribas queda como borrador.'; return; }
  const e = convEditingId && convEntry(convEditingId);
  if (e) { t.textContent = 'Editando una nota de «' + convTitleOf(e.conversationId) + '». Guardar cambia el texto; la fecha y hora (' + (e.savedAt === null ? 'sin fecha' : convStamp(e.savedAt, e.tzOffsetMin)) + ') no cambian.'; return; }
  const d = convDest(), nm = convDictar && !d ? dictDestName.trim() : '';
  t.textContent = d ? 'Al guardar, esta nota se agrega a «' + convTitleOf(d) + '».' : nm ? 'Al guardar, se crea el cuaderno nuevo «' + nm + '».' : 'Al guardar, se crea un cuaderno nuevo con la fecha y hora.';
  dictDestRefresh();
}
/* Selector de destino de Dictar. Solo cambia dónde irá la nota al tocar Guardar: el texto sigue siendo un borrador sin guardar (U13). */
let dictDestSig = null;
function dictDestRefresh(){
  const sel = $('dictDestSel'); if (!sel) return;
  const data = convStore.data, sums = data ? convSummaries(data) : [];
  if (dictDestId && !sums.some(x => x.id === dictDestId)) dictDestId = null;   // el cuaderno elegido ya no existe: vuelve a «Cuaderno nuevo»
  const sig = JSON.stringify(sums.map(x => [x.id, x.title]));
  if (sig !== dictDestSig) {   // no se rearma mientras no cambie la lista: así no se cierra el selector del celular
    dictDestSig = sig; sel.textContent = '';
    const nuevo = document.createElement('option'); nuevo.value = ''; nuevo.textContent = 'Cuaderno nuevo'; sel.append(nuevo);
    sums.forEach(x => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.title || 'Sin título'; sel.append(o); });
  }
  // Si la nota sin guardar ya tiene un destino que no salió de Dictar (o se está editando una guardada), el selector lo muestra y no lo cambia.
  const pendingElsewhere = !!(convTargetSet && !convDictar && !convEditingId && ($('text').value.trim() || convAudioId || recording));
  const locked = pendingElsewhere || !!convEditingId, lockedDest = locked ? convDest() : null;
  sel.value = locked ? (lockedDest || '') : (dictDestId || '');
  sel.disabled = locked;
  $('dictNameRow').hidden = locked || !!sel.value;
  dictDestNowRefresh(locked ? (lockedDest || '') : sel.value);
  $('dictDestHint').textContent = convEditingId ? 'Estás editando una nota guardada: no cambia de cuaderno.'
    : pendingElsewhere ? 'La nota sin guardar ya va a ' + (lockedDest ? '«' + convTitleOf(lockedDest) + '»' : 'un cuaderno nuevo') + '. Guardala o descartala para elegir otro destino.' : '';
}
/* Revisión estética 22/11: el destino se muestra en una línea («Se guarda en: …») y se despliega al tocarla. Solo presentación. */
function dictDestNowRefresh(id){
  const now = document.getElementById('dictDestNow'); if (!now) return;
  const name = ($('dictName').value || '').trim();
  now.textContent = id ? (convTitleOf(id) || 'Sin título') : (name ? 'Cuaderno nuevo «' + name + '»' : 'Cuaderno nuevo');
}
$('dictDestToggle').addEventListener('click', () => {
  const body = $('dictDestBody'), open = body.hidden;
  body.hidden = !open; $('dictDestToggle').setAttribute('aria-expanded', String(open));
  if (open && !$('dictDestSel').disabled) $('dictDestSel').focus();
});
$('dictDestSel').addEventListener('change', () => {
  dictDestId = $('dictDestSel').value || null;
  if (convDictar && convTargetSet && !convEditingId) convTargetId = dictDestId;   // elegir al terminar de dictar también vale
  refreshConvTarget();
});
$('dictName').addEventListener('input', () => { dictDestName = $('dictName').value; dictDestNowRefresh(''); refreshConvTarget(); });
function convShowMsg(t){ $('convMsg').textContent = t || ''; }
/* Menú «⋯» de una nota (B3). Uno solo abierto a la vez; se cierra al elegir, al tocar afuera o con Escape. No guarda nada. */
let convMenuOpen = null;
function convCloseMenu(refocus){
  const o = convMenuOpen; if (!o) return;
  convMenuOpen = null; o.menu.hidden = true; o.btn.setAttribute('aria-expanded', 'false');
  if (refocus) o.btn.focus();
}
function convToggleMenu(menu, btn){
  const same = convMenuOpen && convMenuOpen.menu === menu;
  convCloseMenu(false);
  if (same) return;
  menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); convMenuOpen = {menu, btn};
  const first = menu.querySelector('button'); if (first) first.focus();
}
document.addEventListener('click', ev => { const o = convMenuOpen; if (o && !o.menu.contains(ev.target) && !o.btn.contains(ev.target)) convCloseMenu(false); });
document.addEventListener('keydown', ev => {
  if (!convMenuOpen) return;
  if (ev.key === 'Escape') { ev.stopPropagation(); convCloseMenu(true); return; }
  if (ev.key === 'Tab') { convCloseMenu(false); return; }
  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
    const items = [...convMenuOpen.menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    if (!items.length) return;
    ev.preventDefault();
    const cur = items.indexOf(document.activeElement);
    let next = 0;
    if (ev.key === 'ArrowDown') next = cur >= 0 ? (cur + 1) % items.length : 0;
    else if (ev.key === 'ArrowUp') next = cur > 0 ? cur - 1 : items.length - 1;
    else if (ev.key === 'End') next = items.length - 1;
    items[next].focus();
  }
});
function convIcon(){   // U5: ícono decorativo del cuaderno (solo presentación; hereda el color del texto)
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); svg.setAttribute('class', 'conv-ico');
  ['M6.5 4h10A1.5 1.5 0 0 1 18 5.5V20H8a1.5 1.5 0 0 1-1.5-1.5z', 'M6.5 18.5A1.5 1.5 0 0 1 8 17h10', 'M10 8h5'].forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); });
  return svg;
}
/* C3 (revisión 22/11): avatar con la inicial del cuaderno y uno de cuatro tonos de la paleta, fijo por id. Solo presentación. */
function dvIllu(kind){
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 96'); svg.setAttribute('class', 'dv-illu dv-illu-' + kind);
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  const add = (tag, attrs) => { const el = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v))); svg.append(el); };
  add('circle', {class:'dv-illu-halo', cx:60, cy:48, r:38});
  if (kind === 'notebooks'){
    add('rect', {class:'dv-illu-card-a', x:22, y:18, width:54, height:62, rx:10, transform:'rotate(-8 49 49)'});
    add('rect', {class:'dv-illu-card-c', x:36, y:16, width:54, height:62, rx:10, transform:'rotate(6 63 47)'});
    add('rect', {class:'dv-illu-sheet', x:30, y:16, width:56, height:64, rx:10});
    add('rect', {class:'dv-illu-card-b', x:40, y:24, width:18, height:6, rx:3});
    add('path', {class:'dv-illu-line', d:'M40 39h34M40 49h28M40 59h20'});
    add('circle', {class:'dv-illu-badge', cx:88, cy:62, r:16});
    add('path', {class:'dv-illu-accent', d:'M82 59v6M88 55v14M94 58v8'});
  } else {
    add('rect', {class:'dv-illu-sheet', x:27, y:16, width:66, height:64, rx:10});
    add('rect', {class:'dv-illu-spine', x:27, y:16, width:11, height:64, rx:5});
    add('path', {class:'dv-illu-line-dash', d:'M46 34h36M46 46h30M46 58h22'});
    add('circle', {class:'dv-illu-badge', cx:87, cy:64, r:12});
    add('path', {class:'dv-illu-accent', d:'M82.5 62v4M87 59v10M91.5 61.5v5'});
  }
  return svg;
}
function convEmptyState(){
  const w = document.createElement('div'); w.className = 'conv-empty';
  const p = document.createElement('p'); p.textContent = 'Al guardar tu primera nota se crea el cuaderno.';
  const b = convButton('Grabar', () => document.querySelector('[data-delta-view="grabacion"]').click(), 'p');
  const write = convButton('Escribir una nota', () => $('convNewNote').click());
  w.append(dvIllu('notebooks'), p, b, write); return w;
}
function convAvatar(id, title){
  const a = document.createElement('span'); a.className = 'conv-ico conv-avatar'; a.setAttribute('aria-hidden', 'true');
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  a.dataset.tone = String(h % 4);
  const first = String(title || '').trim().match(/^[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]*([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/);
  // Títulos con fecha (lo habitual): sin letra, va el ícono del cuaderno.
  if (first && !/^\d/.test(String(title).trim())) a.textContent = first[1].toUpperCase(); else a.append(convIcon());
  return a;
}
function convButton(label, fn, cls){ const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; }
/* BETA: acciones visualmente pequeñas, manteniendo nombre accesible, texto y área táctil de 48 px. */
function betaNoteIcon(button, kind){
  const label = button.textContent;
  button.classList.add('beta-note-action');
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
  button.textContent = '';
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', kind === 'copy' ? 'M8 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3M9 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z' : 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4z');
  svg.append(p);
  const name = document.createElement('span'); name.className = 'beta-note-sr'; name.textContent = label;
  button.append(svg, name);
}
/* Solo presentación: conserva el mismo editor, borrador, destino y acciones de guardado. */
function refreshConvEditor(){
  const hasText = !!$('text').value.trim(), hasAudio = !!convAudioId;
  const expanded = !convEditorCollapsed && !!(convComposeNew || convEditingId || hasText || hasAudio);
  document.body.classList.toggle('conv-editor-expanded', expanded);
  $('convExpandEditor').textContent = hasText || hasAudio || convEditingId ? 'Seguir editando · sin guardar' : 'Escribí una nota…';
  $('convExpandEditor').setAttribute('aria-expanded', String(expanded));
  $('save').hidden = !(hasText || hasAudio);
  const saveLabel = $('save').querySelector('span');
  if (saveLabel) saveLabel.textContent = hasAudio && !hasText ? 'Guardar solo audio' : 'Guardar';
}
$('convExpandEditor').onclick = () => { convEditorCollapsed = false; convComposeNew = true; refreshConvEditor(); $('text').focus(); };
$('convMinimizeEditor').onclick = () => { closeTemplatesPanel(); convEditorCollapsed = true; $('text').blur(); refreshConvEditor(); $('convExpandEditor').focus(); };
$('text').addEventListener('focus', () => { convEditorCollapsed = false; convComposeNew = true; refreshConvEditor(); });
$('text').addEventListener('input', refreshConvEditor);
function renderConv(){
  e3Stop();
  const data = convStore.data;
  if (convOpenId && !convHas(convOpenId)) convOpenId = null;
  const composing = !!(convOpenId || convComposeNew || $('text').value.trim() || convAudioId || convTargetSet || convEditingId);
  document.body.classList.toggle('conv-open', !!convOpenId);
  document.body.classList.toggle('conv-composing', composing);
  refreshConvEditor(); dictDestRefresh();
  $('convListView').hidden = !!convOpenId; $('convOpenView').hidden = !convOpenId;
  const list = $('convList'); list.textContent = '';
  if (!convOpenId) {
    const sums = data ? convSummaries(data) : [];
    if (!sums.length && !data) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Los cuadernos no están disponibles.'; list.append(p); }
    if (!sums.length && data) list.append(convEmptyState());
    const search = $('convSearch');
    search.hidden = !sums.length;
    const listBar = $('convListBar'), countEl = $('convCount'), sortEl = $('convSort');
    if (listBar) listBar.hidden = !sums.length;
    const totalNotes = sums.reduce((acc, x) => acc + x.count, 0);
    const sortMode = sortEl ? sortEl.value : 'recent';
    const sorted = sums.slice();
    if (sortMode === 'title') sorted.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'es', {sensitivity: 'base'}));
    else if (sortMode === 'count') sorted.sort((a, b) => (b.count - a.count) || ((b.lastSavedAt || 0) - (a.lastSavedAt || 0)));
    const qText = search.value.trim();
    const matches = sorted.filter(x => norm(x.title || '').includes(norm(qText)));
    if (countEl) {
      if (qText) countEl.textContent = matches.length + ' de ' + sums.length + (sums.length === 1 ? ' cuaderno' : ' cuadernos');
      else countEl.textContent = sums.length + (sums.length === 1 ? ' cuaderno' : ' cuadernos') + ' · ' + totalNotes + (totalNotes === 1 ? ' nota' : ' notas');
    }
    if (sums.length && !matches.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Ningún cuaderno coincide con la búsqueda.'; list.append(p); }
    matches.forEach(x => {
      const b = convButton('', () => convOpen(x.id), 'conv-item');
      const t = document.createElement('span'); t.textContent = x.title || 'Sin título';
      // B3: cantidad y fecha corta, sin repetir la fecha del título; y una línea con el comienzo de la última nota (se puede apagar en Ajustes).
      const when = x.lastSavedAt !== null ? convRelative(x.lastSavedAt) : '';
      const sm = document.createElement('small'); sm.textContent = x.count + (x.count === 1 ? ' nota' : ' notas') + (when ? ' · ' + when : '');
      b.append(convAvatar(x.id, x.title), t, sm);   // U5: nombre y, debajo, «N notas · fecha»; la vista previa (si está encendida) va en la tercera línea
      const pv = $('listPreview').checked ? convPreview(x.preview) : '';
      if (pv) { const q = document.createElement('span'); q.className = 'conv-preview'; q.textContent = pv; b.append(q); }
      list.append(b);
    });
    refreshConvTarget(); return;
  }
  $('convTitle').textContent = convTitleOf(convOpenId) || 'Sin título';
  $('convDeleteEmpty').hidden = !convIsEmpty(data, convOpenId);
  const box = $('convBubbles'); box.textContent = '';
  convMenuOpen = null;   // las burbujas se vuelven a dibujar: ningún menú queda abierto
  const es = convEntriesOf(data, convOpenId);
  const openMeta = $('convOpenMeta');
  if (openMeta) {
    if (!es.length) openMeta.textContent = 'Sin notas todavía';
    else {
      const lastTs = es.reduce((m, e) => (e.savedAt !== null && (m === null || e.savedAt > m) ? e.savedAt : m), null);
      const lastWhen = lastTs !== null ? convRelative(lastTs) : '';
      openMeta.textContent = es.length + (es.length === 1 ? ' nota' : ' notas') + (lastWhen ? ' · Última: ' + lastWhen : '');
    }
  }
  if (!es.length) { const w = document.createElement('div'); w.className = 'conv-empty conv-empty-nb'; const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Este cuaderno está vacío.'; w.append(dvIllu('empty-nb'), p); box.append(w); }
  $('convNamePrompt').hidden = es.length !== 1 || es[0].savedAt === null || convTitleOf(convOpenId) !== convStamp(es[0].savedAt, es[0].tzOffsetMin);
  let previousDay;
  es.forEach(e => {
    const d = document.createElement('div'); d.className = 'conv-bubble' + (e.id === convEditingId ? ' editing' : '');
    const t = document.createElement('p'); t.className = 'conv-text'; t.textContent = e.text || '(sin texto)';
    const m = document.createElement('div'); m.className = 'conv-meta';
    const st = document.createElement('span'); st.className = 'conv-stamp';
    st.textContent = e.savedAt === null ? 'Sin fecha' : convStamp(e.savedAt, e.tzOffsetMin);
    const [day, time] = st.textContent.split(' · ');
    if (day !== previousDay) {
      const heading = document.createElement('h4');
      heading.className = 'conv-day';
      heading.textContent = day;
      box.append(heading);
      previousDay = day;
    }
    if (time) {
      const dayPrefix = document.createElement('span');
      dayPrefix.className = 'vh';
      dayPrefix.textContent = day + ' · ';
      st.replaceChildren(dayPrefix, time);
    }
    m.append(st);
    if (e.kind === 'heredado') { const h = document.createElement('span'); h.textContent = 'registrada antes'; m.append(h); }
    if (e.textEditedAt !== null) { const h = document.createElement('span'); h.textContent = 'editado ' + convStamp(e.textEditedAt); m.append(h); }
    if (e.originalText && vault.state === 'open') { const h = document.createElement('span'); h.className = 'conv-badge'; h.textContent = 'original cifrado'; m.append(h); }
    // B3: Copiar y Editar quedan a la vista; lo menos frecuente (Mover, Borrar) va en el menú «⋯» de la nota.
    const acts = document.createElement('div'); acts.className = 'conv-actions';
    const menu = document.createElement('div'); menu.className = 'conv-menu'; menu.id = 'convMenu-' + e.id; menu.setAttribute('role', 'menu'); menu.hidden = true;
    menu.setAttribute('aria-label', 'Acciones de la nota · ' + st.textContent);
    const more = convButton('⋯', () => convToggleMenu(menu, more), 'conv-more');
    more.setAttribute('aria-label', 'Más acciones de esta nota'); more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', menu.id);
    const item = (label, fn, cls) => { const b = convButton(label, () => { convCloseMenu(false); fn(); }, cls); b.setAttribute('role', 'menuitem'); return b; };
    // Revisión 22/11: la burbuja muestra solo el texto, la hora y «⋯»; todas las acciones de la nota viven en ese menú.
    menu.append(item('Copiar', () => convCopy(e.text)), item('Editar', () => convEdit(e.id)), ...(e.text.trim() ? [item('Anonimizar esta nota', () => convAnon(e.id))] : []), ...(e.originalText && vault.state === 'open' ? [item('Ver original', () => convShowOriginal(e.id))] : []), item('Mover a otro cuaderno', () => convAskMove('one', e.id)), item('Borrar esta nota', () => convDelete(e.id), 'ghost danger'));
    // U14: una nota con audio y sin texto (la transcripción falló o se cortó) ofrece volver a transcribir en lugar de «Copiar».
    const sinTexto = !!e.audioId && !e.text.trim();
    acts.append(sinTexto ? convButton('Transcribir audio', () => void convRetranscribe(e.id)) : convButton('Copiar', () => convCopy(e.text)), more);
    m.append(acts);
    if (e.audioId) {
      d.append(e3Player(e));
      menu.append(item('Quitar audio de esta nota', () => void e3Remove(e.id, e.audioId), 'ghost danger'));
    }
    d.prepend(m, t); d.append(menu); box.append(d);
  });
  refreshConvTarget();
}
function convOpen(id){ convComposeNew = false; convOpenId = id; if (!convTargetSet && !convEditingId) convTargetId = null; renderConv(); $('convPanel').scrollIntoView({block: 'start', behavior: 'smooth'}); }
async function convCommit(next, okMsg, undo){
  if (convSaving) { flash('Esperá a que termine el guardado actual.'); return false; }
  convSaving = true;
  try {
    const before = convStore.data, raw = vaultStore.getItem(CONV_KEY);
    const w = convStore.save(next);
    if (!w.ok) { flash('No se guardó: ' + w.error); return false; }
    if (vault.nativeStorage || vault.state === 'open') {
      await vault.flush();
      if (!vault.saved(CONV_KEY)) { convStore.revert(before, raw); renderConv(); flash('No se pudo confirmar el cambio.'); return false; }
    }
  } finally { convSaving = false; }
  renderConv(); if (okMsg) flash(okMsg);
  if (undo) convOfferUndo(undo, okMsg);
  return true;
}
function convOfferUndo(undo, text){
  convUndoData = undo; $('convUndoText').textContent = text; $('convUndoRow').hidden = false;
  clearTimeout(convUndoTimer); convUndoTimer = setTimeout(() => { $('convUndoRow').hidden = true; convUndoData = null; }, 15000);
}
$('convUndo').onclick = async () => {
  if (!convUndoData || !convStore.data) return;
  let next; try { next = convUndoMove(convStore.data, convUndoData); } catch (e) { return flash(e.message); }
  const back = convUndoData.moves[0].from;
  if (await convCommit(next, 'Listo: volvió a su cuaderno.')) { convUndoData = null; $('convUndoRow').hidden = true; convOpenId = back; renderConv(); }
};
async function convCopy(text){
  if (!text.trim()) return flash('No hay texto para copiar.');
  if (!anonOk(text)) return;
  try { await navigator.clipboard.writeText(text); flash('Copiado (' + nWords(text) + ' palabras).'); return; }
  catch (e) {}
  // En Android/Brave, confirmar un diálogo puede agotar la activación del portapapeles moderno: respaldo local sin estilos inline.
  const tmp = document.createElement('textarea');
  tmp.className = 'sr-copy'; tmp.setAttribute('readonly', ''); tmp.value = text;
  document.body.append(tmp);
  let ok = false;
  try { tmp.select(); tmp.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e2) {}
  finally { tmp.remove(); }
  flash(ok ? 'Copiado (' + nWords(text) + ' palabras).' : 'No se pudo copiar. Abrí la nota con «Editar» y copiá desde el editor.');
}
if ($('anonCopy')) $('anonCopy').onclick = () => convCopy($('text').value);
$('convSearch').oninput = renderConv;
if ($('convSort')) $('convSort').onchange = renderConv;

/* Plantillas de notas clínicas (solo texto prearmado en memoria; sin claves nuevas de almacenamiento). */
const CLINICAL_TEMPLATES = [
  {
    id: 'soap',
    name: 'Evolución SOAP',
    desc: 'Subjetivo, objetivo, análisis y plan',
    body: 'Evolución de sesión (SOAP)\n\n• Subjetivo (relato del consultante):\n\n• Objetivo (observación clínica y afecto):\n\n• Análisis / Evaluación:\n\n• Plan e intervenciones:'
  },
  {
    id: 'admision',
    name: 'Primera entrevista',
    desc: 'Motivo, antecedentes y acuerdos',
    body: 'Primera entrevista / Admisión\n\n• Motivo de consulta:\n\n• Antecedentes relevantes:\n\n• Red de apoyo:\n\n• Observaciones clínicas:\n\n• Encuadre y acuerdos iniciales:'
  },
  {
    id: 'dap',
    name: 'Nota breve (DAP)',
    desc: 'Datos, apreciación y próximos pasos',
    body: 'Nota de sesión (DAP)\n\n• Datos (temas trabajados):\n\n• Apreciación clínica:\n\n• Plan / Próxima sesión:'
  },
  {
    id: 'objetivos',
    name: 'Seguimiento de objetivos',
    desc: 'Avances, obstáculos y ajustes',
    body: 'Seguimiento de objetivos terapéuticos\n\n• Objetivos vigentes:\n\n• Avances observados:\n\n• Obstáculos o factores intervinientes:\n\n• Ajustes acordados:'
  },
  {
    id: 'interconsulta',
    name: 'Interconsulta / Derivación',
    desc: 'Síntesis para otro profesional',
    body: 'Interconsulta / Derivación\n\n• Destinatario / Especialidad:\n\n• Motivo de consulta o derivación:\n\n• Síntesis clínica relevante:\n\n• Solicitud específica:'
  },
  {
    id: 'crisis',
    name: 'Evaluación de crisis',
    desc: 'Estado actual y plan de seguridad',
    body: 'Registro de crisis / Evaluación de riesgo\n\n• Situación desencadenante:\n\n• Estado actual y nivel de malestar:\n\n• Factores protectores y red disponible:\n\n• Plan de seguridad acordado:\n\n• Próximo contacto / Seguimiento:'
  }
];
function closeTemplatesPanel(){
  const p = $('convTemplatesPanel'), b = $('convTemplatesBtn');
  if (p) p.hidden = true;
  if (b) b.setAttribute('aria-expanded', 'false');
}
function insertClinicalTemplate(tpl){
  const ta = $('text');
  const curVal = ta.value;
  const sep = curVal.trim() ? '\n\n' : '';
  ta.value = curVal.replace(/\s+$/, '') + sep + tpl.body + '\n';
  closeTemplatesPanel();
  convEditorCollapsed = false;
  convComposeNew = true;
  updWC();
  saveDraft();
  refreshAnonPreview();
  refreshConvEditor();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  flash('Plantilla «' + tpl.name + '» insertada.');
}
(function initClinicalTemplates(){
  const btn = $('convTemplatesBtn'), panel = $('convTemplatesPanel'), list = $('convTemplatesList');
  if (!btn || !panel || !list) return;
  list.textContent = '';
  CLINICAL_TEMPLATES.forEach(tpl => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'conv-tpl-btn';
    b.dataset.tplId = tpl.id;
    const title = document.createElement('span');
    title.textContent = tpl.name;
    const desc = document.createElement('small');
    desc.textContent = tpl.desc;
    b.append(title, desc);
    b.onclick = () => insertClinicalTemplate(tpl);
    list.append(b);
  });
  btn.onclick = () => {
    const open = panel.hidden;
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) { const first = list.querySelector('button'); if (first) first.focus(); }
  };
})();
$('convNamePrompt').onclick = () => $('convRename').click();
$('anonChoose').onclick = () => {
  document.querySelector('[data-delta-view="transcripcion"]').click();
  flash('Abrí las opciones de la nota y elegí «Anonimizar esta nota».');
};
function convAnon(id){
  if (convAudioWork()) return flash('Esperá a que termine la grabación o el guardado.');
  convEdit(id);
  if (convEditingId === id) document.querySelector('[data-delta-view="anonimizar"]').click();
}
function convEdit(id){
  const e = convEntry(id); if (!e) return;
  if (convEditingId === id) { convEditorCollapsed = false; refreshConvEditor(); $('text').focus(); return; }
  if (convAudioWork()) return flash('Esperá a que termine la grabación, la transcripción o el guardado antes de editar otra nota.');
  if (!convEditingId && ($('text').value.trim() || convAudioId)) return flash('Primero guardá o descartá la nota que estás escribiendo.');
  // Pasar de editar una nota a otra: solo si la actual no tiene cambios ni audio agregado (nunca se lleva el audio a la otra).
  if (convEditingId && (convAudioId || $('text').value !== baseline)) return flash('Primero guardá o cancelá la edición de la nota actual. Su audio y sus cambios no pasan a otra nota.');
  convEditorCollapsed = false;
  convCtx++; convAudioId = null; convAudioMs = null; convAudioBase = null;
  convEditingId = id; cur = null; $('text').value = e.text; baseline = e.text; resetEdit(); resetLive();
  if (lastAnonSaved && lastAnonSaved.id === id && e.text === lastAnonSaved.savedText) {
    anonBackup = {...lastAnonSaved.prev}; $('undo').disabled = false; $('anon').disabled = true;
  }
  updWC(); saveDraft(); refreshAnonPreview();
  renderConv(); $('text').focus();
}
/* U14 · Reintentar la transcripción de una nota que quedó con audio y sin texto.
   Abre la nota en modo edición, lee SU audio guardado (cifrado o sin cifrar) y lo transcribe con el mismo proceso de siempre; el texto queda
   en el editor para revisarlo y recién se guarda al tocar Guardar. No agrega ni cambia audio: solo lee. Si el audio no se puede leer o la
   transcripción falla otra vez, la nota queda como estaba. */
async function convRetranscribe(id){
  const e = convEntry(id); if (!e || !e.audioId) return;
  if (e.text.trim()) return flash('Esta nota ya tiene texto. Para no pisarlo, no se vuelve a transcribir.');
  if (audioBusy() || convAudioWork()) return flash('Esperá a que termine la grabación, la transcripción o el guardado.');
  if (!anAudioReady()) return flash('Desbloqueá la protección para transcribir este audio.');
  if (convEditingId !== id && ($('title').value.trim() || tags.length)) return flash('Primero guardá o descartá la nota que estás escribiendo.');
  if (convEditingId !== id) convEdit(id);
  if (convEditingId !== id) return;   // convEdit ya explicó por qué no pudo abrirla
  if ($('text').value.trim()) return flash('El editor ya tiene texto. Guardalo o cancelá la edición antes de transcribir.');
  const audioId = e.audioId, hid = vault.header && vault.header.id;
  const leer = async () => {
    const db = await anDb(), meta = await anGetMeta(db, audioId);
    if (!meta) throw new Error('el audio ya no está disponible');
    let parts;
    if (anIsPlainMeta(meta)) parts = await anPlainRead(db, audioId);
    else { if (!anUsable()) throw new Error('desbloqueá la protección'); parts = await anReadAudio(db, vault.audioKey, hid, audioId); }
    if (!parts.length) throw new Error('el audio está vacío');
    return parts.map(p => p.blob);
  };
  document.querySelector('[data-delta-view="grabacion"]').click();   // el avance y los errores de la transcripción se ven en Dictar
  flash('Transcribiendo el audio de la nota. Cuando termine, revisá el texto y tocá Guardar.');
  return transcribeBlob(leer, e.durationMs == null ? null : e.durationMs, 'el audio de la nota');
}
async function convDelete(id){
  const e = convEntry(id), audioId = e && e.audioId;
  if (!convStore.data || !e) return;
  if (convEditingId === id && convAudioWork()) return flash('Esperá a que termine la grabación o el guardado de esta nota.');
  if (audioId && (anBusyN > 0 || convSaving)) return flash('Esperá a que termine de guardarse el audio cifrado.');
  // Nunca borrar un audio que todavía usa otra nota, o que está unido a la nota que se edita en el editor.
  const shared = !!audioId && (convAudioInUse(convStore.data, audioId, id) || (convAudioId === audioId && convEditingId !== id));
  const own = !!audioId && !shared;
  if (!confirm(own ? '¿Borrar esta nota y su audio? No se puede deshacer.' : '¿Borrar esta nota? No se puede deshacer.')) return;
  let next; try { next = convDeleteEntry(convStore.data, id); } catch (e) { return flash(e.message); }
  // Primero se borra la nota; recién después su audio (si se corta en el medio, queda un audio sin nota, nunca una nota rota).
  if (!await convCommit(next, shared ? 'Nota borrada. Su audio lo usa otra nota y se conserva.' : 'Nota borrada.')) return;
  if (convEditingId === id) { convClearComposer(); renderConv(); }
  if (lastAnonSaved && lastAnonSaved.id === id) lastAnonSaved = null;
  if (!own) return;
  vault.flush().then(() => { if (vault.saved(CONV_KEY) && !convAudioInUse(convStore.data, audioId) && convAudioId !== audioId) anDeleteAudio(audioId); });
}
function convAskMove(mode, entryId){
  if (!convStore.data || !convOpenId) return;
  const sel = $('convMoveSelect'); sel.textContent = '';
  convSummaries(convStore.data).filter(x => x.id !== convOpenId).forEach(x => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.title || 'Sin título'; sel.append(o); });
  if (!sel.options.length) return flash('No hay otro cuaderno. Guardá una nota nueva para crear otro.');
  if (mode === 'all' && convIsEmpty(convStore.data, convOpenId)) return flash('Este cuaderno no tiene notas.');
  convMoveMode = {mode, entryId, from: convOpenId};
  $('convMoveTitle').textContent = mode === 'all' ? 'Pasar todo a otro cuaderno' : 'Mover a otro cuaderno';
  $('convMoveHint').textContent = mode === 'all' ? 'Se mueven todas las notas de «' + convTitleOf(convOpenId) + '» con sus fechas. El cuaderno queda vacío (no se borra solo).' : 'Se mueve la nota (no se copia) y conserva su fecha y hora.';
  $('convMoveDialog').showModal();
}
$('convMoveCancel').onclick = () => $('convMoveDialog').close();
$('convMoveForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const m = convMoveMode, to = $('convMoveSelect').value; $('convMoveDialog').close();
  if (!m || !convStore.data || !to) return;
  let r; try { r = m.mode === 'all' ? convMoveAll(convStore.data, m.from, to) : convMoveEntry(convStore.data, m.entryId, to); } catch (e) { return flash(e.message); }
  if (!r.undo) return;
  await convCommit(r.data, (m.mode === 'all' ? 'Se pasó todo a «' : 'Se movió a «') + convTitleOf(to) + '».', r.undo);
});
$('convMoveAllBtn').onclick = () => convAskMove('all');
$('convBack').onclick = () => { convComposeNew = false; convOpenId = null; if (!convTargetSet && !convEditingId) convTargetId = null; renderConv(); };
/* Nueva nota global: nunca cambia silenciosamente el destino de un borrador o captura. */
function convBeginNew(){
  if (convAudioWork()) { flash('Terminá la grabación o transcripción antes de crear otra nota.'); return false; }
  if ($('text').value.trim() || convAudioId || convEditingId) {
    document.querySelector('[data-delta-view="transcripcion"]').click();
    renderConv(); flash('Primero guardá o descartá la nota pendiente. Su cuaderno de destino no cambió.'); return false;
  }
  convEditorCollapsed = false;
  const fromDictar = document.body.dataset.view === 'grabacion';
  convResetPending(); convOpenId = null; convComposeNew = true; convDictarArmed = fromDictar;
  document.querySelector('[data-delta-view="transcripcion"]').click(); renderConv();
  $('text').focus(); return true;
}
$('convNewNote').onclick = convBeginNew;
$('convNewFromSheet').onclick = convBeginNew;
$('convToolsToggle').onclick = () => {
  const tools = $('noteTools'); tools.open = !tools.open;
  if (tools.open) { tools.scrollIntoView({block:'start',behavior:'smooth'}); tools.querySelector('summary').focus(); }
};
$('convRename').onclick = async () => {
  if (!convStore.data || !convOpenId) return;
  const t = prompt('Nuevo nombre del cuaderno', convTitleOf(convOpenId)); if (t === null) return;
  let next; try { next = convRename(convStore.data, convOpenId, t); } catch (e) { return flash(e.message); }
  await convCommit(next, 'Cuaderno renombrado.');
};
/* AO (Fase 3C · U8 + Q2): ver y restaurar el texto original cifrado desde el menú «⋯» de la nota. */
let convOrigId = null;
function convShowOriginal(id){
  if (vault.state !== 'open') return flash('Los originales solo se pueden consultar con la protección cifrada activa.');
  const e = convEntry(id);
  if (!e || !e.originalText) return flash('Esta nota no tiene texto original guardado.');
  convOrigId = id;
  $('convOrigText').textContent = e.originalText;
  $('convOrigDialog').showModal();
}
$('convOrigClose').onclick = () => $('convOrigDialog').close();
$('convOrigDialog').addEventListener('close', () => { convOrigId = null; $('convOrigText').textContent = ''; });
$('convOrigCopy').onclick = async () => {
  const e = convOrigId && convEntry(convOrigId);
  if (!e || !e.originalText) return;
  if (!confirm('El texto original sale sin anonimizar y sin cifrar al portapapeles. ¿Copiar igual?')) return;
  try { await navigator.clipboard.writeText(e.originalText); flash('Original copiado (sin cifrar).'); }
  catch (err) { flash('No se pudo copiar al portapapeles.'); }
};
$('convOrigRestore').onclick = async () => {
  const id = convOrigId, e = id && convEntry(id);
  if (!e || !e.originalText) return;
  if (!confirm('¿Restaurar el texto original sobre esta nota? Se reemplazará la versión anonimizada.')) return;
  let next; try { next = convRestoreOriginal(convStore.data, id, Date.now()); } catch (err) { return flash(err.message); }
  if (await convCommit(next, 'Original restaurado en la nota.')) $('convOrigDialog').close();
};
/* AO (Fase 3C · D9 + Q2): si el cuaderno tiene originales cifrados, pregunta qué versión exportar y avisa cuántas notas faltan anonimizar. */
function convChooseExportVersion(convId, actionLabel){
  const stats = convExportStats(convStore.data, convId, ANON_TAG_RE);
  if (vault.state !== 'open' || stats.withOriginal === 0) return Promise.resolve('default');
  return new Promise(resolve => {
    const dlg = $('convExportDialog');
    $('convExportTitle').textContent = '¿Qué versión querés ' + actionLabel.toLowerCase() + '?';
    $('convExportHint').textContent = 'Este cuaderno tiene ' + stats.withOriginal + ' nota(s) con original cifrado' +
      (stats.unanonymized > 0 ? ' y ' + stats.unanonymized + ' nota(s) sin anonimizar de ' + stats.total + ' en total.' : ' de ' + stats.total + ' en total.');
    const finish = choice => {
      $('convExportCancel').onclick = null; $('convExportAnon').onclick = null; $('convExportOrig').onclick = null;
      dlg.oncancel = null;
      if (dlg.open) dlg.close();
      resolve(choice);
    };
    $('convExportCancel').onclick = () => finish(null);
    dlg.oncancel = ev => { ev.preventDefault(); finish(null); };
    $('convExportAnon').onclick = () => {
      if (stats.unanonymized > 0 && !confirm('Atención: hay ' + stats.unanonymized + ' nota(s) sin anonimizar de ' + stats.total + ' en total. Saldrán tal como están (sin cifrar). ¿' + actionLabel + ' igual?')) return;
      finish('anon');
    };
    $('convExportOrig').onclick = () => {
      if (!confirm('La versión original sale sin anonimizar y sin cifrar. ¿' + actionLabel + ' igual?')) return;
      finish('original');
    };
    dlg.showModal();
  });
}
$('convCopyAll').onclick = async () => {
  if (!convStore.data || !convOpenId) return;
  const mode = await convChooseExportVersion(convOpenId, 'Copiar');
  if (!mode) return;
  const body = convCopyText(convStore.data, convOpenId, {mode: mode === 'original' ? 'original' : 'anon'});
  if (mode === 'original') {
    if (!body.trim()) return flash('No hay texto para copiar.');
    try { await navigator.clipboard.writeText(body); flash('Cuaderno copiado (versión original, sin cifrar).'); }
    catch (e) { flash('No se pudo copiar.'); }
    return;
  }
  convCopy(body);
};
$('convTxt').onclick = async () => {
  if (!convStore.data || !convOpenId) return;
  const mode = await convChooseExportVersion(convOpenId, 'Exportar');
  if (!mode) return;
  const body = convCopyText(convStore.data, convOpenId, {mode: mode === 'original' ? 'original' : 'anon'});
  if (mode !== 'original') {
    if (!anonOk(body)) return;
  }
  const name = (convTitleOf(convOpenId).replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, '').trim().replace(/\s+/g, '_') || 'cuaderno') + '.txt';
  try {
    const native = !!androidFileExporter();
    await download(new File([body], name, {type: 'text/plain;charset=utf-8'}));
    flash(native ? 'Archivo guardado: «' + name + '» (sin cifrar).' : 'Descarga solicitada. El archivo sale sin cifrar.');
  }
  catch (e) { flash(e && e.code === 'DV_EXPORT_CANCEL' ? 'Guardado cancelado.' : 'No se pudo guardar el archivo.'); }
};
$('convDeleteEmpty').onclick = async () => {
  if (!convStore.data || !convOpenId) return;
  let next; try { next = convDeleteConversation(convStore.data, convOpenId); } catch (e) { return flash(e.message); }
  if (await convCommit(next, 'Cuaderno vacío borrado.')) { convOpenId = null; renderConv(); }
};
/* Limpia el editor después de guardar: no deja copia para deshacer (ya está guardado) ni borra los avisos de lo aprendido. */
function convClearComposer(){
  convComposeNew = false;
  convEditorCollapsed = false; $('noteTools').open = false;
  cur = null; $('title').value = ''; $('text').value = ''; baseline = ''; tags = []; renderChips();
  anonBackup = null; ackTxt = null; $('undo').disabled = true; $('anon').disabled = false; if ($('anonCopy')) $('anonCopy').hidden = true; $('anonRes').textContent = ''; $('susBox').innerHTML = '';
  convAudioId = null; convAudioMs = null; convAudioBase = null; convCtx++;
  resetLive(); convResetPending(); updWC(); saveDraft(); renderConv();
}
$('convDiscard').onclick = () => {
  if (anBusyN > 0 || convSaving) return flash('Esperá a que termine de guardarse el audio.');
  if (convEditingId) return;   // editando, el botón es «Cancelar edición»
  // El audio pendiente de una nota nueva se borra, salvo que (por un dato viejo) ya lo use otra nota.
  const pendingAudio = convAudioId && !(convStore.data && convAudioInUse(convStore.data, convAudioId)) ? convAudioId : null;
  if (!$('text').value.trim() && !convAudioId) { convComposeNew = false; convClearComposer(); return; }
  if (!pendingOk() || !confirm(pendingAudio ? '¿Descartar esta nota sin guardar? También se borra su audio.' : '¿Descartar esta nota sin guardar?')) return;
  convComposeNew = false; convClearComposer();
  if (!pendingAudio) return flash('Nota descartada.');
  anDeleteAudio(pendingAudio).then(ok => flash(ok ? 'Nota descartada, con su audio.' : 'Nota descartada, pero no se pudo borrar su audio. Quedó guardado aparte, sin unirse a ninguna nota.'));
};
/* Cancelar edición: la nota guardada no cambia, y tampoco su audio. Lo grabado o cargado durante la edición se quita:
   las partes agregadas al audio de la nota, o el audio nuevo si la nota no tenía. El mensaje dice exactamente eso. */
$('convCancelEdit').onclick = async () => {
  if (convAudioWork()) return flash('Esperá a que termine la grabación, la transcripción o el guardado del audio.');
  const e = convEditingId && convEntry(convEditingId), audio = convAudioId;
  const onNote = !!(e && audio && audio === e.audioId);
  // Nunca se recorta por debajo de lo que la nota guardada ya confirmó (un borrador viejo puede traer un número menor).
  const base = convAudioBase !== null && onNote ? Math.max(convAudioBase, Number.isInteger(e.audioParts) ? e.audioParts : 0) : convAudioBase;
  const added = !!audio && (!onNote || base !== null);
  if (added && !confirm('¿Cancelar la edición? La nota guardada no cambia y se quita el audio grabado o cargado durante la edición.')) return;
  let quitado = true;
  if (added && onNote) {
    convSaving = true;
    let r = false; try { r = await anTruncateAudio(audio, base); } finally { convSaving = false; }
    if (r === 'danado') {
      // El audio está dañado: no se le toca nada. La edición se cierra igual y se explica.
      convClearComposer();
      return flash('Edición cancelada: la nota guardada no cambió. El audio de esta nota está dañado o incompleto, así que no se le quitó nada: se conserva tal cual, sin cambios.');
    }
    if (!r) return flash('No se pudo quitar el audio agregado durante la edición. La edición sigue abierta: probá de nuevo, o guardá para conservarlo.');
  }
  convClearComposer();
  if (!added) return flash('Edición cancelada: la nota guardada no cambió.');
  if (!onNote && !(convStore.data && convAudioInUse(convStore.data, audio))) quitado = await anDeleteAudio(audio);
  // Solo se dice que se quitó el audio si de verdad se borró.
  flash(quitado ? 'Edición cancelada: la nota guardada no cambió y se quitó el audio agregado durante la edición.'
    : 'Edición cancelada: la nota guardada no cambió, pero no se pudo borrar el audio agregado. Quedó guardado aparte, sin unirse a ninguna nota.');
};
$('text').addEventListener('input', () => {
  if (convEditingId) return;
  if ($('text').value.trim()) { if (!convTargetSet) convStartPending(false); }
  else if (convTargetSet) { convResetPending(); refreshConvTarget(); }
});
// Guardar tiene un paso asíncrono antes de confirmar (leer cuántas partes tiene el audio): convSaving cubre todo el recorrido, así un doble toque no lo repite.
$('save').onclick = async () => {
  if (convSaving) return;
  convSaving = true;
  try { await convSave(); } finally { convSaving = false; }
};
async function convSave(){
  const text = $('text').value; if (!text.trim() && !convAudioId) return flash('No hay texto ni audio para guardar.');
  if (anBusyN > 0) return flash('Esperá unos segundos: se está guardando el audio cifrado.');
  if (!pendingOk()) return;
  if (!convStore.data) return flash('No se guardó: los cuadernos no están disponibles. ' + ($('convMsg').textContent || 'Desbloqueá la app y volvé a intentar.'));
  if (vault.readOnly) return flash('No se guardó: DictaVoz está abierta en otra pestaña. El texto sigue en el editor; cerrá la otra pestaña y recargá esta.');
  $('text').readOnly = true;
  try {
    const now = Date.now(), editing = convEditingId && convEntry(convEditingId);
    const keepOrig = !!anonBackup && vault.state === 'open';
    if (editing && anonBackup && !keepOrig && !confirm('Estás por guardar la versión anonimizada sobre esta nota. El texto original se reemplazará (si solo querías copiarla sin cambiar la nota guardada, tocá Cancelar y usá «Copiar texto anonimizado»). ¿Guardar igual?')) return;
    const savedAnonPrev = editing && anonBackup ? {...anonBackup} : null;
    // Cuántas partes tiene el audio que se va a confirmar. Queda escrito en la nota: así, un borrador viejo que sobreviva a un corte
    // nunca puede hacer que «Cancelar» recorte partes ya confirmadas.
    let audioParts = null;
    if (convAudioId && anAudioReady()) {
      try { const m = await anGetMeta(await anDb(), convAudioId); audioParts = m && anValidMeta(m) && m.state === 'cerrado' && m.parts >= 1 ? m.parts : null; }
      catch (e) { return flash('No se guardó: no se pudo comprobar el audio guardado (' + anErrName(e) + '). El texto y su audio siguen en el editor.'); }
    }
    // Toda nota con audio (con texto o sin texto) exige integridad completa antes de confirmar el vínculo.
    if (convAudioId) {
      if (!anAudioReady() || !audioParts) return flash('No se guardó: todavía no hay un audio por nota confirmado. El texto y el borrador siguen disponibles.');
      try {
        const health = await anVerifyLinkedAudio(await anDb(), convAudioId);
        if (!health.ok) return flash('No se guardó: el audio está incompleto o dañado (' + health.why + '). Se conserva sin modificar para recuperarlo.');
      } catch (e) { return flash('No se guardó: no se pudo verificar el audio (' + anErrName(e) + '). Se conserva sin modificar.'); }
    }
    // Un audio pendiente solo se une a SU nota: nunca a otra que ya tiene audio ni a uno que use otra nota.
    if (convAudioId && (convAudioInUse(convStore.data, convAudioId, editing ? editing.id : null) || (editing && editing.audioId && editing.audioId !== convAudioId)))
      return flash('No se guardó: el audio pendiente pertenece a otra nota. El texto sigue en el editor; copialo y cancelá o descartá.');
    let next, dest, savedAt;
    try {
      if (editing) {
        next = convEditText(convStore.data, editing.id, text, now); dest = editing.conversationId; savedAt = editing.savedAt;
        if (keepOrig) next = convSetOriginal(next, editing.id, editing.originalText || anonBackup.text);
        if (convAudioId) next = convSetAudio(next, editing.id, convAudioId, convAudioMs, audioParts);
      } else {
        const newName = convDictar && !convDest() ? dictDestName : '';   // el nombre solo vale para un cuaderno nuevo que nació en Dictar
        const r = convAddEntry(convStore.data, {conversationId: convDest(), kind: convFromAudio ? 'audio' : 'texto', savedAt: now,
          tzOffsetMin: new Date(now).getTimezoneOffset(), recordedAt: convRecordedAt, text, audioId: convAudioId, durationMs: convAudioMs, audioParts,
          originalText: keepOrig ? anonBackup.text : null,
          transcriptionStatus: convFromAudio ? ((dead || failedParts) ? 'error' : text.trim() ? 'listo' : 'pendiente') : 'listo'}, {title: newName});
        next = r.data; dest = r.conversation.id; savedAt = now;
      }
    } catch (e) { return flash('No se guardó: ' + e.message); }
    const before = convStore.data;
    let prevRaw = null; try { prevRaw = vaultStore.getItem(CONV_KEY); } catch (e) {}
    const w = convStore.save(next);
    if (!w.ok) return flash('No se guardó: ' + w.error + ' El texto sigue en el editor.');
    // Recién se da por guardado cuando llegó cifrado al almacenamiento (2.5, paso 4). Mientras, el editor no cambia.
    if (vault.state === 'open' || vault.nativeStorage) {
      let ok = false;
      await vault.flush(); ok = vault.saved(CONV_KEY);
      if (!ok) {
        convStore.revert(before, prevRaw); renderConv();
        return flash((vault.state === 'open' ? 'No se guardó: no hay espacio para guardar cifrado.' : 'No se pudo confirmar el guardado.') + ' El texto' + (convAudioId ? ' y su audio siguen' : ' sigue') + ' en el editor; liberá espacio y tocá Guardar de nuevo.');
      }
    }
    if ($('learnAuto').checked) learnFromEdits();
    else { showSuggestions(suggest(baseline, text, dictEntries($('dict').value).map(e => ruleKey(e.a)))); baseline = text; }
    convComposeNew = false; convOpenId = dest; dictDestName = ''; $('dictName').value = ''; convClearComposer();
    if (savedAnonPrev) lastAnonSaved = {id: editing.id, prev: savedAnonPrev, savedText: text};
    const draftCleared = await saveDraft();
    const when = convStamp(savedAt), where = convTitleOf(dest);
    const msg = editing ? (keepOrig ? 'Cambios guardados. El original quedó guardado cifrado en esta nota.' : 'Cambios guardados. La fecha no cambió.') : (where === when ? 'Guardado como cuaderno nuevo · ' + when : 'Guardado en «' + where + '» · ' + when) + (keepOrig ? ' (original cifrado guardado)' : '');
    flash(msg + (draftCleared ? '' : ' Atención: no se pudo confirmar la limpieza del borrador; podría reaparecer al abrir. La nota sí quedó guardada.'));
  } finally { $('text').readOnly = false; }
}
function convInit(){
  const r = convStore.load();
  if (!r.ok) convShowMsg(r.error);
  else {
    const m = convStore.migrate(notes);
    if (!m.ok) convShowMsg('No se pudieron pasar las notas anteriores a cuadernos: ' + m.error);
    else if (m.added) flash(m.added + (m.added === 1 ? ' nota anterior pasó' : ' notas anteriores pasaron') + ' a Cuadernos. Las originales siguen guardadas aparte.');
  }
  renderConv();
}
$('newn').onclick = () => {
  if ($('text').value || $('title').value || tags.length) { doClear(false); flash('Nota nueva. Lo anterior se recupera con «Deshacer borrado».'); }
  else { cur = null; baseline = ''; resetEdit(); resetLive(); flash(''); }
};

/* ---------- Seleccionar, copiar, borrar ---------- */
$('selAll').onclick = () => { const t = $('text'); t.focus(); t.select(); try { t.setSelectionRange(0, t.value.length); } catch (e) {} };
function pendingOk(){
  if (!recording && !outstanding && !feeding) return true;
  return confirm(recording ? 'Todavía estás grabando: el texto está incompleto. ¿Continuar igual?' : 'Todavía faltan ' + (outstanding || 'algunas') + ' parte(s) por transcribir: el texto está incompleto. ¿Continuar igual?');
}
$('copyAll').onclick = async () => {
  const t = $('text'); if (!t.value.trim()) return flash('No hay texto para copiar.');
  if (!pendingOk() || !anonOk()) return;
  try { await navigator.clipboard.writeText(t.value); }
  catch (e) { t.focus(); t.select(); try { document.execCommand('copy'); } catch (e2) { return flash('No se pudo copiar. Usá Seleccionar todo y copiá a mano.'); } }
  flash('Copiado (' + nWords(t.value) + ' palabras).');
};
function persistUndo(){ try { if (clearBackup) vaultStore.setItem(UNDO, JSON.stringify(clearBackup)); else vaultStore.removeItem(UNDO); } catch (e) {} }
function stash(){
  clearBackup = {title: $('title').value, text: $('text').value, tags: tags.slice(), cur, baseline};
  persistUndo(); $('undoClear').hidden = false;
}
function isUnsaved(){ const t = $('text').value; if (!t.trim()) return false; const n = notes.find(m => m.id === cur); return !n || n.text !== t; }
function doClear(auto){
  if (!$('text').value && !$('title').value && !tags.length) return;
  learnFromEdits();
  stash();
  cur = null; $('title').value = ''; $('text').value = ''; baseline = ''; tags = []; renderChips(); resetEdit(); resetLive();
  convResetPending(); renderConv();
  $('undoClear').hidden = false;
  flash(auto ? 'Se borró el texto anterior. Podés deshacerlo.' : 'Texto borrado. Podés deshacerlo.');
}
$('clear').onclick = () => doClear(false);
$('undoClear').onclick = () => {
  if (!clearBackup) return;
  const b = clearBackup;
  const had = ($('text').value.trim() || $('title').value.trim()) ? {title: $('title').value, text: $('text').value, tags: tags.slice(), cur, baseline} : null;
  cur = b.cur; $('title').value = b.title; $('text').value = b.text; baseline = b.baseline; tags = b.tags; renderChips(); resetEdit(); resetLive();
  clearBackup = had; persistUndo();
  $('undoClear').hidden = !had;
  flash(had ? 'Recuperado. Lo que había quedó de respaldo: tocá otra vez para volver a eso.' : 'Recuperado.');
};

/* ---------- Etiquetas por tema (cálculo local) ---------- */
function renderChips(){
  const c = $('chips'); c.innerHTML = '';
  tags.forEach(t => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t + ' ✕'; b.onclick = () => { tags = tags.filter(x => x !== t); renderChips(); }; c.append(b); });
}
function addTag(t){ t = t.trim().toLowerCase(); if (t && !tags.includes(t)) { tags.push(t); renderChips(); } }
$('tagAdd').onclick = () => { addTag($('tagIn').value); $('tagIn').value = ''; };
$('tagIn').addEventListener('keydown', e => { if (e.key === 'Enter') { addTag($('tagIn').value); $('tagIn').value = ''; } });
const STOP = new Set(('porque entonces también cuando donde tiene tienen tenía tengo puede pueden podría sobre desde hasta entre cada todo todos todas nada algo bueno mucho muchos mucha muchas ahora después antes siempre nunca quiere quería dijo dice decir están estar estaba estaban fueron hemos cosas cosa bien otro otra otros otras mismo misma tiempo parte vamos vemos veces sería según ellos ellas nosotros ustedes aunque mientras además tanto tanta claro quizás digamos semana hacer hace hacía había haber hubo estos estas esto esta ese esa eso aquel pero como para sino cuál cuáles quién quiénes cuánto entonces después tampoco todavía durante hacia contra desde pues luego aquí allí acá allá mejor peor menos demás cualquier ninguna ninguno alguna alguno otras tenemos tienen siendo ahí').split(' ').map(norm));
$('tagSug').onclick = () => {
  const words = (($('title').value + ' ' + $('text').value).toLowerCase().match(/\p{L}{5,}/gu) || []);
  const freq = new Map();
  words.forEach(w => { const k = norm(w); if (STOP.has(k)) return; const e = freq.get(k) || {w, n: 0}; e.n++; freq.set(k, e); });
  let c = [...freq.values()].sort((a, b) => b.n - a.n);
  const rep = c.filter(e => e.n >= 2);
  c = (rep.length ? rep : c).slice(0, 5);
  if (!c.length) return flash('Hace falta más texto para sugerir etiquetas.');
  c.forEach(e => addTag(e.w)); flash('Etiquetas sugeridas. Quitá o agregá las que quieras.');
};

/* ---------- Anonimizar (reglas locales) ---------- */
const KEEP = ['lunes','martes','miércoles','jueves','viernes','sábado','domingo','enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre','hoy','ayer','mañana','argentina','buenos','aires','dios','freud','winnicott','klein','lacan','salud','adolescencia','claude','whisper','word','whatsapp','sigmund','melanie','donald','jacques','wilfred','bion','jung','adler','ferenczi','bowlby','spitz','mahler','piaget','aberastury','pichon','riviere','dolto','erikson','av','dr','dra','lic','sr','sra','prof','sertralina','fluoxetina','escitalopram','paroxetina','venlafaxina','clonazepam','alprazolam','lorazepam','diazepam','risperidona','quetiapina','olanzapina','aripiprazol','litio','lamotrigina','valproato','metilfenidato','atomoxetina','zolpidem'];
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function anonymize(){
  // No volver a procesar los marcadores [Persona N] ni perder la copia original.
  if (anonBackup) {
    $('anonRes').textContent = 'Esta transcripción ya fue anonimizada. Para repetir el proceso, primero tocá «Deshacer anonimizado».';
    return;
  }
  learnFromEdits(); // lo que corregiste antes se aprende ANTES de ocultar nombres
  const hide = $('hideX').value.split(',').map(s => s.trim()).filter(Boolean);
  const keep = new Set(KEEP.concat($('keepX').value.split(',')).map(s => norm(s.trim())).filter(Boolean));
  D.V.forEach(v => keep.add(norm(v.t)));
  const np0 = maxPersona($('title').value + ' ' + $('text').value), S = buildAnon(new Map(), {n: np0});
  const person = S.person; let nOther = 0;
  const CAP = /(?<![\p{L}\[])\p{Lu}\p{Ll}+(?![\p{L}])(?:[ \t]+\p{Lu}\p{Ll}+(?![\p{L}]))*/gu;
  const startsSentence = (str, off) => /(^|[.!?¿¡\n:(\["«“—–-]\s*)$/.test(str.slice(0, off));
  // Pasada 1: nombres seguros (mayúscula en medio de la oración)
  const known = new Set();
  [$('title').value, $('text').value].forEach(src => src.replace(CAP, (m, off, str) => {
    m.split(/\s+/).forEach((w, i) => {
      const k = norm(w);
      if (!(i === 0 && startsSentence(str, off)) && !keep.has(k) && !COMMON_START.has(k)) known.add(k);
    });
    return m;
  }));
  hide.forEach(h => { const ws = h.split(/\s+/).filter(Boolean); if (ws.length === 1) known.add(norm(ws[0])); });
  const run = s => {
    s = anonMaskEmails(s, () => { nOther++; });
    s = anonMaskDates(s, () => { nOther++; });
    s = anonMaskNumbers(s, () => { nOther++; });
    hide.forEach(h => { s = s.replace(new RegExp('(?<![\\p{L}\\[])' + reEsc(h) + '(?![\\p{L}])', 'giu'), () => person(h)); });
    s = anonNames(s, S); // tabla de personas + nombres comunes
    s = s.replace(CAP, (m, off, str) => {
      // Nunca alterar etiquetas ya generadas como [Madre de P-001] o [Hermano Mayor de P-001].
      const before = str.slice(0, off);
      if (before.lastIndexOf('[') > before.lastIndexOf(']')) return m;
      const st = startsSentence(str, off);
      const parts = m.split(/(\s+)/); // palabras y separadores
      let out = '', group = [];
      const flush = () => { if (group.length) { out += person(group.join(' ')); group = []; } };
      let wi = 0;
      parts.forEach(p => {
        if (/^\s+$/.test(p)) { if (!group.length) out += p; else group.push(null); return; }
        const k = norm(p);
        const isName = !keep.has(k) && !COMMON_START.has(k) && (known.has(k) || !(wi === 0 && st));
        wi++;
        if (isName) { while (group.length && group[group.length - 1] === null) group.pop(); group.push(p); }
        else {
          const hadSpace = group.length > 0 && group[group.length - 1] === null;
          while (group.length && group[group.length - 1] === null) group.pop();
          flush();
          if (hadSpace) out += ' ';
          out += p;
        }
      });
      flush();
      return out;
    });
    return s;
  };
  const original = {title: $('title').value, text: $('text').value, baseline};
  const anonymizedTitle = run(original.title), anonymizedText = run(original.text);
  if (anonymizedTitle === original.title && anonymizedText === original.text) {
    $('anonRes').textContent = 'No se encontraron datos para reemplazar automáticamente. Revisá nombres, lugares y detalles que puedan identificar a alguien.';
    return;
  }
  anonBackup = original; // una sola copia de la transcripción anterior
  $('title').value = anonymizedTitle; $('text').value = anonymizedText;
  baseline = $('text').value; // para que el diccionario nunca "aprenda" los nombres ocultados
  $('learn').innerHTML = '';
  $('undo').disabled = false;
  $('anon').disabled = true;
  updWC(); saveDraft(); refreshAnonPreview();
  anonSummary(S.np.n - np0, S.stat.t, nOther);
  showSuspects(Array.from(S.sus).concat(sentenceStarters($('text').value, S)));
}
/* Resumen en pastillas (revisión 22/11). Mismo dato que antes; armado con textContent. */
function anonSummary(names, codes, other){
  const box = $('anonRes'); box.textContent = '';
  const row = document.createElement('div'); row.className = 'anon-sum';
  const add = (n, one, many) => { if (!n) return; const c = document.createElement('span'); c.className = 'anon-chip'; c.textContent = n + ' ' + (n === 1 ? one : many); row.append(c); };
  add(names, 'nombre', 'nombres'); add(codes, 'reemplazo por código', 'reemplazos por código'); add(other, 'dato (correo, teléfono, fecha)', 'datos (correo, teléfono, fecha)');
  const p = document.createElement('p'); p.textContent = 'Revisá el texto: pueden quedar nombres sin detectar.';
  if (row.childNodes.length) box.append(row);
  box.append(p);
}
$('anon').onclick = () => { if (!$('text').value.trim()) return flash('No hay texto para anonimizar.'); if (!pendingOk()) return; anonymize(); };

/* ---------- Tabla de personas y ocultar nombres en vivo ---------- */
const PKEY = 'notasvoz.gamma.people.v1';
let people = [], liveIds = new Map(), liveNp = {n: 0}, ackTxt = null;
const resetLive = () => { liveIds = new Map(); liveNp = {n: 0}; };
function savePeople(){ if ($('pVolatile').checked) return; try { vaultStore.setItem(PKEY, JSON.stringify(people)); } catch (e) {} }
function loadPeople(){
  people = [];
  if (!$('pVolatile').checked) { try { const p = JSON.parse(vaultStore.getItem(PKEY) || '[]'); if (Array.isArray(p)) people = p.filter(x => x && Array.isArray(x.names)); } catch (e) {} }
  renderPeople();
}
function renderPeople(){
  const l = $('pList'); l.innerHTML = '';
  if (!people.length) { l.innerHTML = '<div class="warn">Todavía no cargaste a nadie. Sin lista, los nombres se ocultan como [Persona 1], [Persona 2]…</div>'; return; }
  people.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'n';
    const s = document.createElement('span'); s.textContent = p.names.join(', ');
    const sm = document.createElement('small'); sm.textContent = 'Se escribe: ' + (p.code ? (p.rel ? '[' + p.rel + ' de ' + p.code + ']' : '[' + p.code + '] (el paciente)') : '[Persona 1], [Persona 2]… (solo ocultar)');
    const x = document.createElement('button'); x.textContent = 'Quitar'; x.className = 'ghost danger';
    x.onclick = () => { people.splice(i, 1); savePeople(); renderPeople(); };
    d.append(s, sm, x); l.append(d);
  });
}
/* Arma el estado de una pasada con la tabla y los ajustes de la pantalla */
function buildAnon(ids, np, rulesOnly){
  const keep = new Set(KEEP.concat($('keepX').value.split(',')).map(s => norm(s.trim())).filter(Boolean));
  D.V.forEach(v => keep.add(norm(v.t)));
  const hide = new Set(), rules = [];
  $('hideX').value.split(',').forEach(h => {
    const ws = (h.match(WORDS) || []).map(norm);
    if (ws.length === 1) hide.add(ws[0]);
    else if (ws.length > 1) rules.push({w: ws, k: null, out: null});
  });
  people.forEach(p => p.names.forEach(nm => {
    const w = (nm.match(WORDS) || []).map(norm); if (!w.length) return;
    if (!p.code) { w.forEach(x => hide.add(x)); return; }
    rules.push({w, k: w.length === 1 && w[0].length >= 4 ? phon(w[0]) : null, out: p.rel ? '[' + p.rel + ' de ' + p.code + ']' : '[' + p.code + ']'});
  }));
  rules.sort((a, b) => b.w.length - a.w.length);
  return mkAnon({rules, hide, keep, ids, np, rulesOnly: !!rulesOnly});
}
/* Se aplica a cada parte que transcribe Whisper, antes de que entre al texto */
function liveAnon(t){
  if (!t || !$('liveAnon').checked) return t;
  try { liveNp.n = Math.max(liveNp.n, maxPersona($('text').value)); return anonNames(t, buildAnon(liveIds, liveNp)); }
  catch (e) { return t; }
}
function applyPeopleToText(){
  const t = $('text').value; if (!t.trim() || !people.length) return false;
  const n = anonNames(t, buildAnon(new Map(), {n: maxPersona(t)}, true));
  if (n === t) return false;
  if (t === baseline) baseline = n;
  $('text').value = n; return true;
}
/* Códigos Gamma. La generación no registra datos hasta confirmar «Agregar asociación». */
const GKEY = 'notasvoz.gamma.generator.v1';
let proposedCode = null;
const normalizedCode = c => String(c || '').trim().toLocaleUpperCase('es-AR');
const validPrefix = p => /^[A-Za-z0-9_-]{0,12}$/.test(p);
const usedCode = c => people.some(p => p.code && normalizedCode(p.code) === normalizedCode(c));
const usedAssoc = (c, rel) => people.some(p => p.code && normalizedCode(p.code) === normalizedCode(c) && norm(p.rel || '') === norm(rel || ''));
function readGenerator(){
  const prefix = $('pPrefix').value.trim().toUpperCase();
  const next = Number($('pNext').value);
  const digits = Number($('pDigits').value);
  if (!validPrefix(prefix)) throw new Error('El prefijo solo puede contener letras, números, guiones y guiones bajos (máximo 12 caracteres).');
  if (!Number.isSafeInteger(next) || next < 1 || next > 999999999) throw new Error('Elegí un número inicial entre 1 y 999999999.');
  if (![2,3,4,5,6].includes(digits)) throw new Error('La cantidad de dígitos no es válida.');
  return {prefix, next, digits, mode:$('pMode').value};
}
function saveGenerator(){
  if (!vault.otherTab) try { localStorage.setItem(GKEY, JSON.stringify(readGenerator())); } catch (e) {}
}
function loadGenerator(){
  try {
    const c = JSON.parse(localStorage.getItem(GKEY) || 'null');
    if (!c) return;
    if (typeof c.prefix === 'string' && validPrefix(c.prefix)) $('pPrefix').value = c.prefix;
    if (Number.isSafeInteger(c.next) && c.next > 0 && c.next <= 999999999) $('pNext').value = c.next;
    if ([2,3,4,5,6].includes(c.digits)) $('pDigits').value = String(c.digits);
    if (['sequential','random'].includes(c.mode)) $('pMode').value = c.mode;
  } catch (e) {}
}
function updateGeneratorUI(){
  $('pNext').disabled = $('pMode').value !== 'sequential';
  $('pDigits').disabled = $('pMode').value !== 'sequential';
  $('pGenHint').textContent = $('pMode').value === 'random'
    ? 'Código aleatorio: 8 caracteres, generado en este dispositivo. Se verifica que no esté en uso.'
    : 'Código correlativo: usa el próximo número libre y conserva el contador al registrar una asociación.';
}
['pPrefix','pNext','pDigits','pMode'].forEach(id => $(id).addEventListener('change', () => {updateGeneratorUI();saveGenerator();}));
$('pGenerate').onclick = () => {
  try {
    const c = readGenerator();
    let code = '';
    if (c.mode === 'random') {
      if (!crypto || !crypto.getRandomValues) throw new Error('Este navegador no permite generar códigos aleatorios seguros.');
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (let tries = 0; tries < 100; tries++) {
        const data = new Uint8Array(8);
        crypto.getRandomValues(data);
        code = c.prefix + Array.from(data, b => alphabet[b % alphabet.length]).join('');
        if (!usedCode(code)) break;
        code = '';
      }
      if (!code) throw new Error('No se encontró un código aleatorio libre.');
    } else {
      for (let n = c.next; n <= 999999999; n++) {
        const candidate = c.prefix + String(n).padStart(c.digits, '0');
        if (!usedCode(candidate)) {code = candidate; break;}
      }
      if (!code) throw new Error('No quedan códigos correlativos disponibles.');
    }
    $('pCode').value = code; updatePersonPreview();
    proposedCode = {code, mode:c.mode, prefix:c.prefix, next:c.next, digits:c.digits};
    $('pMsg').textContent = 'Código propuesto: ' + code + '. Cargá el nombre y tocá «Agregar asociación» para confirmarlo.';
  } catch (e) { $('pMsg').textContent = e.message || String(e); }
};
function updatePersonPreview(){
  const box = $('pFormPreview'), name = $('pName').value.split(',')[0].trim(), rel = $('pRel').value.trim(), code = $('pCode').value.trim();
  if (!name && !code && !rel) { box.textContent = ''; return; }
  const shown = code ? (rel ? '[' + rel + ' de ' + code + ']' : '[' + code + ']') : '[Persona 1]';
  box.textContent = (name ? '«' + name + '»' : 'Esta persona') + ' se va a escribir así: ' + shown + (!code && rel ? ' · Falta el código para usar la relación.' : '');
}
['pName', 'pRel', 'pCode'].forEach(id => $(id).addEventListener('input', updatePersonPreview));
$('pCode').addEventListener('input', () => { proposedCode = null; });
$('pAdd').onclick = () => {
  const msg = t => $('pMsg').textContent = t;
  const names = $('pName').value.split(',').map(s => s.trim()).filter(Boolean);
  const rel = $('pRel').value.trim(), code = $('pCode').value.trim();
  if (!names.length) return msg('Escribí al menos un nombre o apodo.');
  if (names.some(n => !(n.match(WORDS) || []).length)) return msg('Revisá los nombres o apodos.');
  if (!code && rel) return msg('Para asociar una relación, escribí un código.');
  if (code && (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/.test(code))) return msg('El código debe tener entre 1 y 32 caracteres y solo letras, números, punto, guion o guion bajo.');
  if (code && usedAssoc(code, rel)) return msg(rel ? 'Ya existe «' + rel + '» con ese código. Elegí otra relación o código.' : 'Ese código ya está asignado a otro paciente. Si cargás un familiar, escribí quién es en «¿Quién es?».');
  const key = n => (n.match(WORDS) || []).map(norm).join(' ');
  const keys = names.map(key);
  if (new Set(keys).size !== keys.length) return msg('Hay nombres o apodos repetidos en esta asociación.');
  if (people.some(p => p.names.some(n => keys.includes(key(n))))) return msg('Ese nombre o apodo ya figura en otra asociación. Primero quitá la anterior para evitar errores.');
  people.push({names, rel, code});
  savePeople(); renderPeople();
  if (proposedCode && proposedCode.code === code && proposedCode.mode === 'sequential') {
    const n = Number(code.slice(proposedCode.prefix.length));
    if (Number.isSafeInteger(n) && n >= Number($('pNext').value)) $('pNext').value = String(n + 1);
    saveGenerator();
  }
  proposedCode = null;
  $('pName').value = ''; $('pRel').value = ''; $('pCode').value = ''; updatePersonPreview();
  msg('Asociación guardada. Se aplicará cuando toques «Anonimizar nota».');
};
$('pApply').onclick = () => { $('pMsg').textContent = applyPeopleToText() ? 'Listo: se reemplazaron en el texto los nombres de la lista.' : 'No había nada para cambiar en el texto.'; refreshAnonPreview(); };
$('pClear').onclick = () => { if (!people.length || !confirm('¿Borrar toda la tabla de personas?')) return; people = []; savePeople(); renderPeople(); $('pMsg').textContent = 'Tabla borrada.'; };
$('pVolatile').addEventListener('change', () => {
  if ($('pVolatile').checked) { try { vaultStore.removeItem(PKEY); } catch (e) {} $('pMsg').textContent = 'La tabla ya no se guarda: se pierde al cerrar la página.'; }
  else { savePeople(); $('pMsg').textContent = 'La tabla se guarda en este dispositivo.'; }
});
function showSuspects(list){
  const box = $('susBox'); box.innerHTML = '';
  const seen = new Set(), L = list.filter(w => { const k = norm(w); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  if (!L.length) return;
  const h = document.createElement('div'); h.className = 'warn'; h.style.margin = '10px 0 6px';
  h.textContent = 'Revisá estas palabras: ¿son nombres? Tocá una para cargarla en la tabla de personas.';
  box.append(h);
  L.forEach(w => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = w;
    b.onclick = () => { $('pName').value = w; $('peopleBox').open = true; $('pName').scrollIntoView({block: 'center', behavior: 'smooth'}); $('pCode').focus(); };
    box.append(b);
  });
  const x = document.createElement('button'); x.className = 'chip'; x.textContent = 'Ignorar'; x.onclick = () => box.innerHTML = ''; box.append(x);
}
/* Antes de copiar o exportar: avisa si quedan nombres u otros datos que identifican */
const ANON_TAG_RE = /\[(?:Persona \d+|correo|fecha|número|[^\[\]\n]{1,40} de [^\[\]\n]{1,20}|[A-Z0-9_-]{2,14})\]/;
function scanLeft(text){
  const S = buildAnon(new Map(), {n: 0}); S.trackRules = true; anonNames(text, S);
  const res = S.found.slice(), re = /(?<![\p{L}\[])\p{Lu}\p{Ll}+(?![\p{L}])/gu; let m;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    if (before.lastIndexOf('[') > before.lastIndexOf(']')) continue;
    if (/(^|[.!?¿¡\n:(\["«“—–-]\s*)$/.test(before)) continue;
    const w = norm(m[0]); if (S.keep.has(w) || COMMON_START.has(w)) continue;
    res.push(m[0]);
  }
  anonFindEmails(text).forEach(x => res.push(x));
  anonFindDates(text).forEach(x => res.push(x));
  anonFindNumbers(text).forEach(x => res.push(x));
  return [...new Set(res)];
}
function anonOk(src){
  const t = src === undefined ? $('text').value : String(src);
  if (!t.trim() || t === ackTxt) return true;
  const left = scanLeft(t);
  if (left.length) {
    if (confirm('Ojo: el texto parece tener datos que podrían identificar a alguien (' + left.slice(0, 6).join(', ') + '). ¿Seguir igual? Podés cancelar y usar «Anonimizar».')) { ackTxt = t; return true; }
    return false;
  }
  if (!ANON_TAG_RE.test(t) && !anonBackup) {
    if (confirm('Esta nota no parece estar anonimizada. ¿Seguir igual? Podés cancelar y usar «Anonimizar».')) { ackTxt = t; return true; }
    return false;
  }
  return true;
}
$('undo').onclick = async () => {
  if (!anonBackup) return;
  const prev = anonBackup;
  $('title').value = prev.title;
  $('text').value = prev.text;
  baseline = prev.baseline;
  anonBackup = null;
  $('undo').disabled = true;
  $('anon').disabled = false;
  if ($('anonCopy')) $('anonCopy').hidden = true;
  $('susBox').innerHTML = '';
  let revertedSaved = false;
  if (lastAnonSaved && convEditingId === lastAnonSaved.id && convStore.data && !vault.readOnly) {
    try {
      const next = convEditText(convStore.data, convEditingId, prev.text, Date.now());
      if (await convCommit(next)) {
        lastAnonSaved = null; revertedSaved = true;
      }
    } catch (e) {}
  }
  $('anonRes').textContent = revertedSaved
    ? 'Se recuperó la versión original en la nota guardada. Podés volver a anonimizarla si querés.'
    : 'Se recuperó la versión original. Podés volver a anonimizarla si querés.';
  updWC(); saveDraft(); refreshAnonPreview();
};

/* ---------- Exportar ---------- */
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const fname = ext => (($('title').value.trim() || 'nota').replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g,'').trim().replace(/\s+/g,'_') || 'nota') + '.' + ext;
function makeTxt(){
  const title = $('title').value.trim();
  return new File([(title ? title + '\n\n' : '') + $('text').value], fname('txt'), {type:'text/plain;charset=utf-8'});
}
function makeDoc(){
  const t = esc($('title').value.trim() || 'Nota'), paras = $('text').value.split(/\n+/).filter(Boolean).map(p => '<p>' + esc(p) + '</p>').join('');
  const html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' + t + '</title></head><body style="font-family:Calibri,Arial,sans-serif;font-size:12pt"><h1>' + t + '</h1><p style="color:#666">' + fmt(Date.now()) + (tags.length ? ' · Etiquetas: ' + esc(tags.join(', ')) : '') + '</p>' + paras + '</body></html>';
  return new File(['﻿' + html], fname('doc'), {type:'application/msword'});
}
function androidFileExporter(){
  const cap = globalThis.Capacitor;
  return cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.DictaVozFileExporter || null;
}
async function saveFileNative(file, exporter){
  const CHUNK = 512 * 1024;
  if (typeof vaultExternal === 'function') vaultExternal();   // el selector de Android no cuenta como «salir»
  const {token} = await exporter.beginSave({name: file.name || 'DictaVoz.bin', mime: file.type || 'application/octet-stream'});
  try {
    for (let offset = 0; offset < file.size; offset += CHUNK) {
      const slice = new Uint8Array(await file.slice(offset, offset + CHUNK).arrayBuffer());
      await exporter.writeChunk({token, data: vb64(slice)});
    }
    const res = await exporter.finishSave({token, expectedBytes: file.size});
    if (!res || !res.saved || res.bytes !== file.size) throw new Error('Guardado incompleto.');
    return res;
  } catch (e) {
    await exporter.abortSave({token}).catch(() => {});
    throw e;
  }
}
function download(file){
  const exporter = androidFileExporter();
  if (exporter) return saveFileNative(file, exporter);
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 60000);
}
async function exportNoteFile(make){
  if (!$('text').value.trim()) return flash('No hay texto para exportar.');
  if (!pendingOk() || !anonOk()) return;
  const file = make(), native = !!androidFileExporter();
  try {
    await download(file);
    if (native) flash('Archivo guardado: «' + file.name + '» (sin cifrar).');
  } catch (e) {
    flash(e && e.code === 'DV_EXPORT_CANCEL' ? 'Guardado cancelado.' : 'No se pudo guardar el archivo.');
  }
}
$('doc').onclick = () => void exportNoteFile(makeDoc);
$('txt').onclick = () => void exportNoteFile(makeTxt);
/* Compartir texto usa la hoja nativa de Android, no exige compatibilidad con archivos Word.
   Si no existe Web Share, copia el texto y explica qué pasó. */
async function shareNote() {
  const text = $('text').value;
  if (!text.trim()) return flash('No hay texto para compartir.');
  if (!pendingOk() || !anonOk()) return;
  const payload = {title: $('title').value.trim() || 'Nota', text};
  if (typeof navigator.share === 'function') {
    try { if (typeof vaultExternal === 'function') vaultExternal(); await navigator.share(payload); flash('Se cerró la ventana de compartir.'); }
    catch (e) {
      if (e && e.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(text);
        flash('Brave no pudo abrir Compartir (' + ((e && e.name) || 'error') + '). Copié el texto para que puedas pegarlo.');
      } catch (copyError) {
        $('text').focus(); $('text').select();
        flash('No se pudo abrir Compartir. Seleccioné el texto para que puedas copiarlo manualmente.');
      }
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    flash('Brave no ofrece el menú Compartir aquí. El texto se copió para pegarlo en otra aplicación.');
  } catch (e) {
    $('text').focus(); $('text').select();
    flash('Brave no ofrece el menú Compartir aquí. El texto está seleccionado para copiarlo manualmente.');
  }
}
$('share').onclick = shareNote;

/* ====================================================================
   Diccionario propio
   ==================================================================== */
/* Voseo rioplatense. Whisper a veces escribe la forma de España («queréis») o la de «tú» («quieres») aunque se haya dicho «querés»: cada regla
   la lleva a la forma rioplatense. Las formas con «-éis»/«-áis» (vosotros) no se usan en el Río de la Plata, así que corregirlas no pierde nada. */
const VOSEO = ['# Voseo rioplatense', 'tú => vos', 'tienes => tenés', 'quieres => querés', 'puedes => podés', 'sabes => sabés', 'eres => sos', 'vienes => venís', 'haces => hacés', 'dices => decís', 'piensas => pensás', 'sientes => sentís',
  'queréis => querés', 'podéis => podés', 'tenéis => tenés', 'sabéis => sabés', 'sois => sos', 'hacéis => hacés', 'pensáis => pensás', 'vosotros => ustedes'];
const DEFAULT_DICT = [
  '# Reglas: lo que escribe Whisper => lo que querés que diga',
  '',
  ...VOSEO,
  '',
  '# Palabras propias: una por línea (o separadas por coma).',
  '# Si Whisper escribe algo que suena parecido, se corrige.',
  'Winnicott', 'Klein', 'Freud'
].join('\n');
let D = {rules: [], V: []};
function loadDict(){
  let s = null; try { s = vaultStore.getItem(DKEY); } catch (e) {}
  $('dict').value = s === null ? DEFAULT_DICT : s;
  updDict(false);
}
function updDict(save){
  const src = $('dict').value;
  D = parseDict(src);
  const review = dictEntries(src).filter(e => e.state === 'revisar').length;
  $('dictInfo').textContent = D.rules.length + ' regla(s) activa(s) y ' + D.V.length + ' palabra(s) propia(s).' + (review ? ' Hay ' + review + ' por revisar: no se aplican hasta que las actives.' : '');
  if (save) { try { vaultStore.setItem(DKEY, src); } catch (e) {} }
  renderDictRules();
}
$('dict').addEventListener('input', () => updDict(true));
/* Guarda un diccionario ya editado. Devuelve false si el navegador no pudo guardarlo (vale hasta cerrar). */
function setDict(src){
  $('dict').value = src; updDict(true);
  try { return vaultStore.getItem(DKEY) === src; } catch (e) { return false; }
}
function addRule(a, b){ return setDict(dictConfirm($('dict').value, a, b)); }

const KIND_TEXT = {forma: 'Ortografía: espacios o mayúsculas', tilde: 'Ortografía: tildes (revisá el sentido)', contenido: 'Cambia palabras: puede modificar el sentido'};
const STATE_TEXT = {activa: 'Activa', desactivada: 'Desactivada', revisar: 'Por revisar'};
const ruleText = (a, b) => '«' + a + '» → ' + (b ? '«' + b + '»' : '(se borra)');
function dictEl(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function dictButton(label, fn, cls){ const b = dictEl('button', cls, label); b.type = 'button'; b.onclick = fn; return b; }
const toldDict = (saved, ok) => flash(saved ? ok : 'No se pudo guardar en este navegador: el cambio vale solo hasta cerrar la página.');
function dictCard(e){
  const card = dictEl('div', 'dict-rule'); card.dataset.state = e.state;
  const actions = dictEl('div', 'row');
  card.append(dictEl('b', '', ruleText(e.a, e.b)), dictEl('small', '', STATE_TEXT[e.state] + ' · ' + KIND_TEXT[e.kind]), actions);
  if (e.state === 'activa') actions.append(dictButton('Desactivar', () => toldDict(setDict(dictDisable($('dict').value, e.index)), 'Regla desactivada. No se borró.')));
  else actions.append(dictButton('Activar', () => toldDict(addRule(e.a, e.b), 'Regla activada.')));
  actions.append(dictButton('Editar', () => dictEditCard(card, e)), dictButton('Eliminar', () => {
    if (!confirm('¿Eliminar la regla ' + ruleText(e.a, e.b) + '? Si solo querés que deje de usarse, podés desactivarla.')) return;
    toldDict(setDict(dictRemove($('dict').value, e.index)), 'Regla eliminada.');
  }, 'danger'));
  return card;
}
function dictEditCard(card, e){
  const field = (name, value) => { const l = dictEl('label', '', name), i = dictEl('input'); i.type = 'text'; i.value = value; i.autocomplete = 'off'; l.append(i); return [l, i]; };
  const [la, ia] = field('Cuando aparezca', e.a), [lb, ib] = field('Escribir', e.b), error = dictEl('p', 'hint'), actions = dictEl('div', 'row');
  error.setAttribute('role', 'alert');
  actions.append(dictButton('Guardar', () => {
    const a = ia.value.trim(), b = ib.value.trim();
    if (!(a.match(WORDS) || []).length || !b || a.includes('=>') || b.includes('=>') || a[0] === '#') { error.textContent = 'Completá los dos campos, sin «=>» y sin empezar con «#».'; return; }
    toldDict(setDict(dictConfirm(dictRemove($('dict').value, e.index), a, b)), 'Regla guardada y activa.');
  }, 'p'), dictButton('Cancelar', renderDictRules));
  card.textContent = ''; card.append(la, lb, error, actions); ia.focus();
}
/* Lista para revisar las reglas. Las aprendidas y confirmadas a la vista; voseo y escritas a mano, plegadas. */
function renderDictRules(){
  const box = $('dictRules'), open = !!box.querySelector('details[open]');
  box.textContent = '';
  const all = dictEntries($('dict').value);
  const own = all.filter(e => e.section !== 'otra' || e.state === 'desactivada').sort((x, y) => (y.state === 'revisar') - (x.state === 'revisar'));
  const rest = all.filter(e => !own.includes(e));
  box.append(dictEl('h4', '', 'Reglas aprendidas (' + own.length + ')'));
  if (!own.length) box.append(dictEl('p', 'hint', 'Todavía no confirmaste ninguna regla.'));
  own.forEach(e => box.append(dictCard(e)));
  if (rest.length) {
    const d = dictEl('details'); d.open = open;
    d.append(dictEl('summary', '', 'Voseo y reglas escritas a mano (' + rest.length + ')'));
    rest.forEach(e => d.append(dictCard(e)));
    box.append(d);
  }
}

/* Propone reglas a partir de lo que corregís (ver autoLearn). Nada se guarda hasta que tocás «Recordar». */
const declinedRules = new Set();
function learnFromEdits(){
  if (!$('learnAuto').checked) return;
  const t = $('text').value;
  if (t === baseline) return;
  let found = [];
  try { found = autoLearn(baseline, t, dictEntries($('dict').value).map(e => ruleKey(e.a))); } catch (e) {}
  baseline = t; // lo ya evaluado no se vuelve a analizar
  offerRules(found);
}
function offerRules(list){
  const box = $('learn'), have = new Set(dictEntries($('dict').value).map(e => ruleKey(e.a)));
  list.forEach(f => {
    const id = f.a + '\n' + f.b;
    /* Si deshiciste el cambio, la propuesta anterior ya no tiene sentido. */
    const reverse = [...box.querySelectorAll('.learned')].find(x => x.dataset.id === f.b + '\n' + f.a);
    if (reverse) { reverse.remove(); return; }
    if (declinedRules.has(id) || have.has(ruleKey(f.a)) || [...box.querySelectorAll('.learned')].some(x => x.dataset.id === id)) return;
    const d = dictEl('div', 'learned'); d.dataset.id = id;
    const t = dictEl('span');
    t.append(dictEl('b', '', '¿Recordar este cambio? ' + ruleText(f.a, f.b)), dictEl('small', '', KIND_TEXT[ruleKind(f.a, f.b)]));
    d.append(t, dictButton('Recordar', () => {
      const saved = addRule(f.a, f.b); d.remove();
      flash(saved ? 'Regla guardada. La podés cambiar en Ajustes → Diccionario y correcciones.' : 'No se pudo guardar en este navegador: la regla vale solo hasta cerrar la página.');
    }), dictButton('No', () => { declinedRules.add(id); d.remove(); }));
    box.append(d);
  });
  while (box.querySelectorAll('.learned').length > 4) box.querySelector('.learned').remove();
}
$('text').addEventListener('change', learnFromEdits);
$('text').addEventListener('blur', learnFromEdits);
document.addEventListener('visibilitychange', () => { if (document.hidden) learnFromEdits(); });
$('applyDict').onclick = () => {
  const t = $('text').value, n = applyDict(t, D);
  if (n !== t) {
    if (t === baseline) baseline = n;
    $('text').value = n;
  }
  const doubts = showDoubts();
  flash((n === t ? 'El diccionario no cambió nada solo.' : 'Correcciones aplicadas.') + (doubts ? ' Hay palabras parecidas para que decidas.' : ''));
};
/* Palabras parecidas a tus términos: se muestran y se cambian solo si tocás «Cambiar». */
function showDoubts(){
  const box = $('dictDoubts'); box.textContent = '';
  const list = dictDoubts($('text').value, D);
  list.forEach(x => {
    const d = dictEl('div', 'dict-rule');
    d.append(dictEl('b', '', 'En el texto dice «' + x.from + '». ¿Era «' + x.to + '»?'), dictButton('Cambiar', () => {
      const t = $('text').value;
      const n = t.replace(WORDS, w => w === x.from ? x.to : w);
      if (t === baseline) baseline = n;
      $('text').value = n; d.remove(); saveDraft(); flash('Cambiado en el texto actual.');
    }));
    box.append(d);
  });
  return list.length;
}
$('voseo').onclick = () => {
  /* Agrega solo las reglas que todavía no están, así también completa un diccionario que ya tenía una versión anterior del voseo. */
  const have = new Set(dictEntries($('dict').value).map(e => e.a.toLowerCase()));
  const missing = VOSEO.slice(1).filter(l => !have.has(l.split('=>')[0].trim().toLowerCase()));
  if (!missing.length) return flash('El voseo ya está en el diccionario.');
  const head = $('dict').value.includes(VOSEO[0]) ? '' : VOSEO[0] + '\n';
  $('dict').value = $('dict').value.replace(/\s*$/, '') + '\n\n' + head + missing.join('\n') + '\n'; updDict(true);
  flash('Agregado. Podés borrar las reglas que no quieras.');
};
/* Con las propuestas apagadas mientras editás, se ofrecen igual al guardar. */
function showSuggestions(list){ offerRules(list); }

/* ====================================================================
   Transcripción
   ==================================================================== */
let recording = false, recEng = 'whisper';
function appendMachine(t, sep){
  t = t.trim(); if (!t) return;
  const sp = s => s && !/\s$/.test(s) ? (sep || ' ') : '';
  const ta = $('text'), pristine = ta.value === baseline;
  ta.value += sp(ta.value) + t;
  ta.scrollTop = ta.scrollHeight;
  baseline = pristine ? ta.value : baseline + sp(baseline) + t;
  refreshConvEditor();
}
/* Al empezar a grabar: borra lo anterior (si está tildado) y deja el texto base limpio */
function prepareNew(){
  if ($('replace').checked) doClear(true);
  baseline = $('text').value; resetEdit();
  convStartPending(true);
}

/* Dictado del navegador: solo local, verificado antes de habilitar la opción. */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const nativeLocal = !!(SR && SR.prototype && 'processLocally' in SR.prototype);
const nativeRadio = document.querySelector('input[name=eng][value=native]');
const nativeSetup = $('nativeSetup');
const NATIVE_LANGS = ['es-AR', 'es-ES', 'es'];
let nativeReady = false, nativeLang = '', nativeCandidate = null, nativeCheckId = 0;
let rec = null, nativeSession = null, nativeStartedAt = 0, nativeLines = [];
function nativeDiag(detail){
  nativeLines.push(detail); nativeLines = nativeLines.slice(-60);
  $('nativeDiag').textContent = nativeLines.join('\n');
}
function nativeTechnical(e){
  // Solo excepciones/eventos técnicos, nunca resultados, transcripciones o audio.
  return [e && (e.error || e.name), e && e.message].filter(Boolean).join(': ').slice(0, 500) || 'sin código del navegador';
}
function nativeDeadline(task, ms, stage){
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error(stage), {name:'TimeoutError'})), ms);
    Promise.resolve(task).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
function setNativeAvailability(ready, detail, canPrepare) {
  nativeReady = ready;
  nativeRadio.disabled = !ready;
  $('lblNative').style.opacity = ready ? '' : .55;
  $('nativeNote').textContent = detail;
  nativeSetup.hidden = !canPrepare;
  if (!ready && nativeRadio.checked) document.querySelector('input[name=eng][value=whisper]').checked = true;
}
async function checkNativeAvailability() {
  if (recording || nativeSession) return;
  const checkId = ++nativeCheckId;
  nativeCandidate = null; nativeLang = '';
  const unavailable = (code, detail) => {
    nativeDiag('Disponibilidad: ' + code);
    setNativeAvailability(false, detail + ' [' + code + ']. Usá Whisper (recomendado). No se activará dictado en línea.', !!SR);
    $('nativePrepare').textContent = 'Volver a comprobar compatibilidad';
  };
  const inAndroidApp = Boolean((window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) || /;\s*wv\)/i.test((window.navigator && window.navigator.userAgent) || ''));
  if (inAndroidApp) return unavailable('app-android', 'En la aplicación Android se usa Whisper local');
  if (!window.isSecureContext) return unavailable('insecure-context', 'El dictado necesita HTTPS');
  if (!SR) return unavailable('SpeechRecognition-ausente', 'Este navegador no ofrece reconocimiento de voz para esta página');
  if (!nativeLocal) return unavailable('processLocally-ausente', 'Este navegador no permite exigir dictado local. Tener micrófono o dictado del teclado no garantiza esta función web');
  if (typeof SR.available !== 'function') return unavailable('available-ausente', 'No se puede verificar un paquete local de español');
  setNativeAvailability(false, 'Comprobando paquetes locales de español…', false);
  const states = await Promise.all(NATIVE_LANGS.map(async lang => {
    try {
      const state = await nativeDeadline(SR.available({langs: [lang], processLocally: true}), 8000, 'consulta ' + lang);
      nativeDiag('Paquete ' + lang + ': ' + state);
      return {lang, state};
    } catch (e) {
      const error = nativeTechnical(e); nativeDiag('Consulta ' + lang + ': ' + error);
      return {lang, state:'error', error};
    }
  }));
  if (checkId !== nativeCheckId) return;
  const found = states.find(s => s.state === 'available') || states.find(s => s.state === 'downloading') || states.find(s => s.state === 'downloadable');
  if (!found) {
    const errors = states.filter(s => s.error).map(s => s.lang + ': ' + s.error).join('; ');
    return unavailable(errors ? 'consulta-fallida' : 'español-local-no-disponible', errors || 'El navegador no ofrece paquetes locales es-AR, es-ES ni es');
  }
  nativeLang = found.lang; nativeCandidate = found;
  const regional = nativeLang === 'es-AR' ? '' : ' Se usará ' + nativeLang + ' porque no se verificó es-AR instalado; el reconocimiento puede variar con el acento.';
  if (found.state === 'available') {
    setNativeAvailability(true, 'Dictado local disponible (' + nativeLang + '). Texto en vivo; requiere permiso de micrófono.' + regional, true);
    try { const saved = JSON.parse(localStorage.getItem(CKEY) || '{}'); if (saved.eng === 'native' && !recording) { nativeRadio.checked = true; if (typeof updateModelHint === 'function') updateModelHint(); } } catch (e) {}
  }
  else if (found.state === 'downloading') setNativeAvailability(false, 'El navegador informa que está descargando ' + nativeLang + '. No se puede dictar todavía; volvé a comprobar.', true);
  else setNativeAvailability(false, 'Falta descargar el paquete local ' + nativeLang + (typeof SR.install === 'function' ? '. Tocá Preparar dictado local.' : '. Este navegador no ofrece install().'), true);
  $('nativePrepare').textContent = found.state === 'downloadable' && typeof SR.install === 'function' ? 'Preparar dictado local (' + nativeLang + ')' : 'Volver a comprobar compatibilidad';
}
$('nativePrepare').onclick = async () => {
  if (recording || nativeSession) return;
  const b = $('nativePrepare'), candidate = nativeCandidate;
  b.disabled = true;
  try {
    if (candidate && candidate.state === 'downloadable' && typeof SR.install === 'function') {
      if (!confirm('El navegador descargará el paquete local ' + candidate.lang + ' para dictar sin enviar la voz a internet. ¿Continuar?')) return;
      const checkId = ++nativeCheckId;
      setNativeAvailability(false, 'Descargando el paquete local ' + candidate.lang + '…', true);
      nativeDiag('Instalación solicitada: ' + candidate.lang);
      const installed = await nativeDeadline(SR.install({langs: [candidate.lang], processLocally: true}), 300000, 'instalación ' + candidate.lang);
      if (checkId !== nativeCheckId) return;
      nativeDiag('Instalación: ' + (installed ? 'confirmada por el navegador' : 'install() devolvió false'));
      if (!installed) {
        setNativeAvailability(false, 'El navegador no instaló el paquete [install-false]. Podés volver a comprobar o usar Whisper.', true);
        nativeCandidate = null; b.textContent = 'Volver a comprobar compatibilidad'; return;
      }
    }
    await checkNativeAvailability();
  } catch (e) {
    const detail = nativeTechnical(e); nativeDiag('Preparación: ' + detail);
    nativeCandidate = null;
    setNativeAvailability(false, 'No se pudo preparar el dictado local [' + detail + ']. Usá Whisper o volvé a comprobar.', true);
    b.textContent = 'Volver a comprobar compatibilidad';
  } finally { b.disabled = false; }
};
checkNativeAvailability();
function setNativeInterim(text){
  $('interim').textContent = text;
  $('nativeInterim').textContent = text ? 'Provisional: ' + text : '';
}
function nativeErrorMessage(e){
  const hints = {
    'not-allowed':'No se permitió usar el micrófono. Revisá el permiso del sitio y el permiso de micrófono del navegador en Android.',
    'service-not-allowed':'El navegador o una política del dispositivo no permite este servicio local.',
    'language-not-supported':'El motor no admite el paquete local seleccionado. Volvé a comprobar compatibilidad en Ajustes.',
    'audio-capture':'No se pudo capturar el micrófono. Comprobá que esté disponible y que otra aplicación no lo esté usando.',
    'no-speech':'No se detectó voz. Podés iniciar otra sesión.',
    'network':'El motor local informó un error de red. No se cambiará a un servicio remoto.',
    'aborted':'El navegador interrumpió el reconocimiento.'
  };
  return (hints[e.error] || 'Falló el reconocimiento del navegador.') + ' [' + nativeTechnical(e) + ']';
}
function finishNative(session, detail, abort = false){
  if (nativeSession !== session) return;
  clearTimeout(session.startTimer); clearTimeout(session.endTimer);
  session.rec.onstart = session.rec.onresult = session.rec.onerror = session.rec.onend = null;
  nativeSession = null; rec = null;
  if (abort) { try { session.rec.abort(); } catch (e) { nativeDiag('abort: ' + nativeTechnical(e)); } }
  setNativeInterim('');
  if (session.phase === 'pausing' && !abort) {
    paused = true; $('pause').disabled = false;
    $('pause').textContent = 'Reanudar'; updateDockRecording();
    setStatus('Dictado en pausa. El texto confirmado se conserva.'); return;
  }
  stopUI(); lockUI(false); $('rec').disabled = false;
  setStatus(detail); nativeDiag(detail);
}
function startNative(resume = false){
  if (nativeSession) return;
  if (!nativeReady || !nativeLang) {
    $('rec').disabled = false;
    setStatus('No se puede iniciar Dictado del navegador: ' + $('nativeNote').textContent); return;
  }
  let session;
  try {
    rec = new SR(); rec.lang = nativeLang; rec.continuous = true; rec.interimResults = true; rec.processLocally = true;
    if (rec.processLocally !== true) throw Object.assign(new Error('El navegador no aceptó processLocally=true'), {name:'NotSupportedError'});
    session = {rec, phase:'starting', started:false, finalIndexes:new Set()}; nativeSession = session;
    lockUI(true); $('rec').disabled = true; $('pause').disabled = true;
    refreshEditorFeedback();
    setNativeInterim('');
    nativeDiag('Inicio solicitado: ' + nativeLang + ', processLocally=true');
    setStatus('Solicitando dictado local (' + nativeLang + '). Si aparece el permiso de micrófono, elegí Permitir.');
    rec.onstart = () => {
      if (nativeSession !== session || session.phase !== 'starting') return;
      clearTimeout(session.startTimer); session.started = true; session.phase = 'listening'; nativeStartedAt = Date.now();
      if (!resume) { prepareNew(); recording = true; beginClock(); }
      else { recording = true; paused = false; tRun = Date.now(); updClock(); }
      $('rec').classList.add('on'); $('rec').classList.remove('paused'); $('rec').textContent = 'Detener'; $('rec').disabled = false;
      $('pause').textContent = 'Pausar'; $('pause').classList.remove('p');
      setCtl(true); updateDockRecording();
      setStatus('Escuchando… dictado local ' + nativeLang + '. Los resultados aparecen en la nota; puede haber texto provisional.'); nativeDiag('Evento start recibido');
    };
    rec.onresult = e => {
      if (nativeSession !== session || !session.started) return;
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal && !session.finalIndexes.has(i)) {
          session.finalIndexes.add(i);
          const c = cleanText(result[0].transcript); if (c) appendMachine(liveAnon(applyDict(c, D)));
        } else if (!result.isFinal) interim += result[0].transcript + ' ';
      }
      setNativeInterim(interim.trim());
    };
    rec.onerror = e => {
      if (nativeSession !== session) return;
      if (e.error === 'aborted' && ['pausing','stopping'].includes(session.phase)) { nativeDiag('aborted durante cierre solicitado'); return; }
      const message = nativeErrorMessage(e);
      if (['language-not-supported','service-not-allowed'].includes(e.error)) {
        nativeCandidate = null;
        setNativeAvailability(false, message + ' Usá Whisper o volvé a comprobar.', true);
        $('nativePrepare').textContent = 'Volver a comprobar compatibilidad';
      }
      finishNative(session, message, true);
    };
    rec.onend = () => {
      if (nativeSession !== session) return;
      const early = !session.started || Date.now() - nativeStartedAt < 1200;
      const detail = session.phase === 'stopping' ? 'Dictado detenido. Se conservaron los resultados finales recibidos.'
        : early ? 'El navegador detuvo el dictado inmediatamente [' + (session.started ? 'end-inmediato' : 'end-sin-start') + ']. No informó un código de error; comprobá compatibilidad y permisos en Ajustes.'
        : 'El navegador terminó la sesión de dictado [end]. El texto confirmado se conserva. Tocá Grabar para continuar.';
      if (early && !['pausing','stopping'].includes(session.phase)) {
        nativeCandidate = null; setNativeAvailability(false, detail + ' Volvé a comprobar antes de intentarlo otra vez.', true);
        $('nativePrepare').textContent = 'Volver a comprobar compatibilidad';
      }
      finishNative(session, detail);
    };
    session.startTimer = setTimeout(() => finishNative(session, 'El navegador no confirmó el inicio del dictado [start-timeout, 20 s]. Revisá el permiso de micrófono y la compatibilidad local.', true), 20000);
    rec.start();
  } catch (e) {
    const detail = 'No se pudo iniciar el dictado local [' + nativeTechnical(e) + '].';
    if (['NotSupportedError','SecurityError'].includes(e.name)) {
      nativeCandidate = null; setNativeAvailability(false, detail + ' Volvé a comprobar compatibilidad.', true);
      $('nativePrepare').textContent = 'Volver a comprobar compatibilidad';
    }
    if (session) finishNative(session, detail, true);
    else { rec = null; stopUI(); lockUI(false); $('rec').disabled = false; setStatus(detail); nativeDiag(detail); }
  }
}
function stopNative(reason = 'stop'){
  const session = nativeSession;
  if (!session) { stopUI(); lockUI(false); $('rec').disabled = false; setStatus('Dictado detenido.'); return; }
  const alreadyClosing = ['pausing','stopping'].includes(session.phase);
  session.phase = reason === 'pause' ? 'pausing' : 'stopping';
  clearTimeout(session.startTimer); endClock();
  $('pause').disabled = true;
  if (reason !== 'pause') $('rec').disabled = true;
  setStatus(reason === 'pause' ? 'Pausando el dictado; esperando el texto final…' : 'Finalizando el dictado; esperando el texto final…');
  if (alreadyClosing) return;
  session.endTimer = setTimeout(() => finishNative(session, 'El navegador no confirmó el cierre [end-timeout, 8 s]. Se conserva el texto ya confirmado; el provisional puede no haberse completado.', true), 8000);
  try { session.rec.stop(); }
  catch (e) { finishNative(session, 'No se pudo detener el dictado [' + nativeTechnical(e) + '].', true); }
}
function pauseNative(p){
  if (p) {
    if (!nativeSession || nativeSession.phase !== 'listening') return;
    paused = true; stopNative('pause');
    if (!recording) return;
    $('pause').textContent = 'Reanudar'; $('pause').classList.add('p'); $('rec').classList.add('paused'); updClock();
  } else {
    if (nativeSession) return;
    startNative(true);
  }
}

/* ---------- Whisper local: motor en segundo plano (Worker) ---------- */
function workerBody(){
  let asr = null, key = '', be = 'CPU', lib = null, model = '', stage = '', vendorBase = '', modelsBase = '', bundledModels = [];
  let promptCacheKey = '', promptCacheIds = null, promptUnsupported = false;
  const PROMPT_AR = 'Bueno, contame vos cómo estás. ¿Querés que lo charlemos? Dale, tenés razón, sentate.';
  const PROMPT_ECHOES = [
    PROMPT_AR,
    'Bueno, contame vos cómo estás.',
    '¿Querés que lo charlemos?',
    'Dale, tenés razón, sentate.'
  ];
  const limpiarPrompt = t => {
    let s = String(t || '').trim();
    for (const frag of PROMPT_ECHOES) {
      const i = s.indexOf(frag);
      if (i === 0) s = s.slice(frag.length).trim();
      else if (i > 0 && frag === PROMPT_AR) s = (s.slice(0, i) + ' ' + s.slice(i + frag.length)).trim();
    }
    return s;
  };
  const say = m => self.postMessage(m);
  const note = t => say({type:'note', text:t});
  async function getLib(){
    stage = 'carga de la librería local';
    if (!lib) {
      const base = vendorBase || (globalThis.location && /^https?:/.test(globalThis.location.href) ? new URL('vendor/transformers/', globalThis.location.href).href : './vendor/transformers/');
      lib = await import(base + 'transformers.min.js');
      lib.env.allowLocalModels = false;
      if (lib.env.backends && lib.env.backends.onnx && lib.env.backends.onnx.wasm) {
        lib.env.backends.onnx.wasm.wasmPaths = base;
        // Con página aislada (COOP/COEP en Android), aprovechar hasta 4 hilos de CPU para acelerar Whisper.
        const cores = globalThis.navigator && Number.isFinite(globalThis.navigator.hardwareConcurrency) ? globalThis.navigator.hardwareConcurrency : 1;
        if (globalThis.crossOriginIsolated && cores > 1) {
          lib.env.backends.onnx.wasm.numThreads = Math.min(4, cores);
        }
      }
      // Firefox: evitar hilos WASM sin aislamiento y WebGPU experimental.
      if (/Firefox\//.test(globalThis.navigator?.userAgent || '')) {
        if (!globalThis.crossOriginIsolated) lib.env.backends.onnx.wasm.numThreads = 1;
        lib.env.backends.onnx.wasm.proxy = false;
      }
    }
    return lib;
  }
  async function build(m, gpu){
    const l = await getLib();
    const { pipeline } = l;
    const bundled = Boolean(modelsBase && bundledModels.includes(m));
    if (bundled) {
      l.env.allowLocalModels = true;
      l.env.localModelPath = modelsBase;
      l.env.allowRemoteModels = false;
    } else {
      l.env.allowLocalModels = false;
      l.env.allowRemoteModels = true;
    }
    stage = 'preparación del modelo';
    const progress_callback = p => { if (p.status === 'progress' && p.progress != null) say({type:'progress', progress:p.progress}); };
    if (gpu) return pipeline('automatic-speech-recognition', m, { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback });
    return pipeline('automatic-speech-recognition', m, { progress_callback, ...(bundled ? { local_files_only: true } : {}) });
  }
  // El Worker conserva el preprocesamiento, el tokenizador y el PCM para
  // reintentar sin red si el runtime nativo no puede ejecutar este modelo.
  let pendingNative = null, nativeSession = null, nativeThreads = 0;
  function nativeCall(action, args) {
    return new Promise((resolve, reject) => {
      pendingNative = {resolve, reject};
      say({type:'native', action, args});
    });
  }
  async function prepareNative(m) {
    const l = await getLib();
    l.env.allowLocalModels = true;
    l.env.localModelPath = modelsBase;
    l.env.allowRemoteModels = false;
    const local = {local_files_only:true};
    const [tokenizer, processor, cfg] = await Promise.all([
      l.AutoTokenizer.from_pretrained(m, local),
      l.AutoProcessor.from_pretrained(m, local),
      l.AutoConfig.from_pretrained(m, local)
    ]);
    const prefix = [50361, ...tokenizer.encode(' ' + PROMPT_AR, {add_special_tokens:false}),
      cfg.decoder_start_token_id, 50262, 50359, 50363]; // español, transcribir, sin marcas de tiempo
    const {session, threads} = await nativeCall('prepare', {model:m});
    if (!session || !threads) throw new Error('Sesión inválida');
    nativeSession = session;
    nativeThreads = threads;
    be = 'CPU nativa';
    note('Motor: Android ONNX Runtime · hilos de cálculo configurados: ' + threads +
      ' · modelo local · independiente del aislamiento de WebView.');
    return async audio => {
      const {input_features} = await processor(audio);
      const data = input_features.data;
      if (!(data instanceof Float32Array) || data.length !== 240000) throw new Error('Espectrograma inválido');
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      let features = '';
      for (let i = 0; i < bytes.length; i += 24576)
        features += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
      const {tokens} = await nativeCall('infer', {session, features, prefix, suppress:cfg.suppress_tokens});
      if (!Array.isArray(tokens)) throw new Error('Respuesta inválida');
      return {text:limpiarPrompt(tokenizer.decode(tokens, {skip_special_tokens:true}))};
    };
  }
  async function load(m, accel, useNative){
    const k = m + '|' + accel;
    if (asr && key === k) return;
    asr = null; be = 'CPU'; model = m; promptCacheKey = ''; promptCacheIds = null; promptUnsupported = false;
    const bundled = Boolean(modelsBase && bundledModels.includes(m));
    if (nativeSession) {
      nativeSession = null;
      await nativeCall('cancel', {}).catch(()=>{});
    }
    if (bundled && useNative && accel === 'auto') {
      try {
        asr = await prepareNative(m);
        key = k;
        return;
      } catch (e) {
        note('Preparación nativa no disponible (' + e.name + '). Se usará el motor local de compatibilidad.');
      }
    }
    if (bundled) { accel = 'cpu'; note('Modelo local disponible sin conexión a internet.'); }
    else if (/Firefox\//.test(globalThis.navigator?.userAgent || '')) { accel = 'cpu'; note('Firefox: modo compatible con procesador, sin WebGPU.'); }
    if (accel === 'cpu') note('Placa de video: se usa solo procesador por configuración o compatibilidad.');
    else {
      try {
        const nav = globalThis.navigator;
        if (!(nav && nav.gpu)) note('Placa de video: el navegador no ofrece WebGPU en el motor en segundo plano; se usa el procesador.');
        else {
          const ad = await nav.gpu.requestAdapter();
          if (!ad) note('Placa de video: WebGPU sin adaptador (el navegador no encontró una placa compatible); se usa el procesador.');
          else {
            const ai = ad.info || {};
            note('Placa de video: adaptador encontrado (' + [ai.vendor, ai.architecture].filter(Boolean).join(' ') + '). Se intenta usarla.');
            asr = await build(m, true); be = 'GPU';
          }
        }
      }
      catch (e) { asr = null; note('Placa de video: no se pudo usar (' + String(e && e.message || e) + '); se usa el procesador.'); }
    }
    if (!asr) asr = await build(m, false);
    try { const wa = lib.env.backends.onnx.wasm; note('Motor: ' + be + ' · hilos de cálculo del procesador: ' + (wa && wa.numThreads) + ' · página aislada (permite varios hilos): ' + (globalThis.crossOriginIsolated ? 'sí' : 'no')); } catch (e) {}
    key = k;
  }
  self.onmessage = async ({data: m}) => {
    try {
      if (m.type === 'nativeReply') {
        const pending = pendingNative;
        pendingNative = null;
        if (pending) m.ok ? pending.resolve(m.value) : pending.reject(Object.assign(new Error('Motor nativo interrumpido'), {loop: m.loop === true}));
        return;
      }
      if (m.type === 'load') {
        if (m.vendorBase) vendorBase = String(m.vendorBase);
        if (typeof m.modelsBase === 'string') modelsBase = m.modelsBase;
        if (Array.isArray(m.bundledModels)) bundledModels = m.bundledModels.map(String);
        await load(m.model, m.accel, m.useNative);
        say({type:'ready', id:m.id, backend:be});
      }
      else if (m.type === 'run') {
        const opt = {language:'spanish', task:'transcribe'};
        // Texto de arranque rioplatense (cacheado por modelo): orienta a Whisper hacia el voseo («querés», no «queréis»).
        if (promptCacheKey !== key && !promptUnsupported) {
          promptCacheKey = key; promptCacheIds = null;
          try {
            const tk = asr && asr.tokenizer;
            let rawIds = null;
            if (tk && typeof tk.get_prompt_ids === 'function') rawIds = tk.get_prompt_ids(PROMPT_AR);
            else if (tk && typeof tk.encode === 'function') {
              const st = tk.model && tk.model.tokens_to_ids && tk.model.tokens_to_ids.get('<|startofprev|>');
              if (st != null) rawIds = [st, ...tk.encode(' ' + PROMPT_AR, {add_special_tokens:false})];
            }
            if (rawIds && rawIds.length > 0) promptCacheIds = rawIds;
          } catch (e) { promptCacheIds = null; }
        }
        const optAR = (!promptUnsupported && promptCacheIds && promptCacheIds.length > 0) ? {...opt, prompt_ids: promptCacheIds} : opt;
        let r;
        stage = 'transcripción';
        if (!(m.audio instanceof Float32Array) || !m.audio.length) throw new Error('Audio PCM vacío o inválido');
        const correr = async () => {
          if (optAR === opt) return asr(m.audio, opt);
          try { const x = await asr(m.audio, optAR); x.text = limpiarPrompt(x.text); return x; }
          catch (e) { if (e && e.loop) throw e; promptUnsupported = true; note('Texto de arranque rioplatense no admitido (' + String(e && e.message || e) + '): se transcribe sin él.'); return asr(m.audio, opt); }
        };
        let loopHit = false;
        try { r = await correr(); }
        catch (e) {
          if (nativeSession && e && e.loop) {
            // Un bucle con este audio se repetiría igual con el motor lento (y tardaría minutos): no se reintenta.
            loopHit = true; r = {text:''};
            note('El motor entró en un bucle con este audio (suele ser muy flojo o con ruido). No se reintenta con el motor lento.');
          } else {
          if (nativeSession) {
            nativeSession = null;
            await nativeCall('cancel', {}).catch(()=>{});
            note('Falló el motor nativo. Se reintenta el mismo audio localmente con el motor de compatibilidad.');
          } else if (be === 'GPU') {
            note('La placa de video falló al transcribir: sigue con el procesador.');
          } else throw e;
          try { asr = await build(model, false); be = 'CPU'; }
          catch (e2) { asr = null; key = ''; throw e2; }
          stage = 'transcripción';
          r = await correr();
          }
        }
        say({type:'result', id:m.id, text:r.text, loop:loopHit, backend:be, threads:nativeSession ? nativeThreads : 0});
      }
    } catch (err) { say({type:'error', id:m.id, message:String(err && err.message || err), stage}); }
  };
}
let engine = null, noWorker = false, seq = 0; const waiters = new Map();
function onMsg(m){
  if (m.type === 'progress') { $('barI').style.width = m.progress.toFixed(0) + '%'; return; }
  if (m.type === 'note') { logDiag(m.text); return; }
  const w = waiters.get(m.id); if (!w) return;
  if (!['ready', 'result', 'error'].includes(m.type)) return;
  if ((m.type === 'result' && typeof m.text !== 'string') || (m.type === 'ready' && !m.backend)) { resetEngine(engineError('respuesta inválida')); return; }
  waiters.delete(m.id); clearTimeout(w.timer);
  if (m.type === 'error') w.rej(engineError(m.stage || 'transcripción')); else w.res(m);
}
function failAll(err){ const a = [...waiters.values()]; waiters.clear(); a.forEach(w => { clearTimeout(w.timer); w.rej(err); }); }
/* Cada petición tiene plazo absoluto; el Worker terminado no puede responder a otra sesión. */
function engineError(stage, timeout = false){
  const localStage = /^(?:activación del audio|preparación de la captura|permiso del micrófono|lectura del archivo|decodificación del archivo)$/.test(String(stage || ''));
  return Object.assign(new Error(timeout
    ? (localStage
        ? 'Se agotó el tiempo de ' + stage + '. Verificá el micrófono o el archivo y volvé a intentar.'
        : 'Se agotó el tiempo de ' + stage + '. Reintentá con Base o Tiny y comprobá la conexión para descargar el modelo.')
    : 'El motor de transcripción se interrumpió. Podés reintentar con el audio disponible.'), {stage});
}
function resetEngine(err){
  if (engine) engine.terminate();
  engine = null; ready = null; readyKey = ''; modelLoading = false;
  $('bar').style.display = 'none';
  failAll(err);
}
function makeEngine(){
  const src = '(' + workerBody.toString() + ')()';
  const url = URL.createObjectURL(new Blob([src], {type:'text/javascript'}));
  const cap = globalThis.Capacitor;
  let w, released = false;
  const releaseURL = () => {
    if (!released) URL.revokeObjectURL(url);
    released = true;
  };
  // En WebView 124 no revocar el blob antes de que el Worker haya arrancado.
  // El Worker clásico también admite import() dinámico de la librería local.
  try { w = new Worker(url, {type:cap?.isNativePlatform?.() ? 'classic' : 'module'}); }
  catch (e) { releaseURL(); throw e; }
  const plugin = cap?.isNativePlatform?.() && cap.isPluginAvailable?.('DictaVozWhisper')
    ? cap.Plugins.DictaVozWhisper : null;
  let active = true;
  w.onmessage = async e => {
    if (!active) return;
    releaseURL();
    const m = e.data;
    if (m.type !== 'native') return onMsg(m);
    try {
      if (!plugin || !['prepare','infer','cancel'].includes(m.action)) throw new Error();
      const value = await plugin[m.action](m.args);
      if (active) w.postMessage({type:'nativeReply', ok:true, value});
    } catch (e) {
      if (active && /^DV_NATIVE_[A-Za-z_0-9]+$/.test(e?.code || '')) logDiag('Motor local: ' + e.code);
      if (active) w.postMessage({type:'nativeReply', ok:false, loop:/^DV_NATIVE_RUN_LoopException/.test(e?.code || '')});
    }
  };
  w.onerror = e => { e.preventDefault?.(); if (active) resetEngine(engineError('motor')); };
  w.onmessageerror = () => { if (active) resetEngine(engineError('recepción de audio')); };
  return {
    post: (m, t) => w.postMessage(m.type === 'load' ? {...m,useNative:!!plugin} : m, t || []),
    terminate: () => {
      active = false;
      releaseURL();
      w.terminate();
      if (plugin) plugin.cancel().catch(()=>{});
    }
  };
}
/* ---------- Motor «Al toque» (tinyasr de Telegram, GPL-3.0) ----------
   Va incluido solo en la app Android (scripts/tinyasr-manifest.json). Corre en su propio Worker, transcribe cada parte
   con la pasada de contexto completo del motor y responde igual que Whisper ({type:'ready'|'result'|'error'}), así el
   resto de la app (partes, avisos, cancelar, reintentar, diccionario y anonimización) no cambia.
   Lo que escribe el motor se pasa a voseo con js/criollo.js cuando «Escribir con voseo» está activado. */
const ALTOQUE = 'tinyasr/es';
const ALTOQUE_DIR = 'models/tinyasr/';
const isAlToque = () => $('model').value === ALTOQUE;
function altoqueWorkerBody(){
  let x = null, M = 0;
  const mem = () => new Uint8Array(x.memory.buffer);
  const str = p => { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
  const put = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; };
  const free = ([p, n]) => x.tinyasr_dealloc(p, n);
  self.onmessage = ({data: m}) => {
    try {
      if (m.t === 'iniciar') {
        x = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), {env: {now: () => performance.now() / 1000}}).exports;
        const a = put(new Uint8Array(m.modelo)), v = put(new Uint8Array(m.vad)), e = x.tinyasr_alloc(256); mem()[e] = 0;
        M = x.tinyasr_load(a[0], a[1], v[0], v[1], e, 256); const t = str(e); free(a); free(v); x.tinyasr_dealloc(e, 256);
        if (!M) throw new Error(t || 'no se pudo cargar el modelo');
        self.postMessage({t: 'listo', id: m.id});
      } else if (m.t === 'parte') {
        const l = put(new TextEncoder().encode('es\0')), e = x.tinyasr_alloc(512); mem()[e] = 0;
        const f = x.tinyasr_file_new(M, l[0], m.haz, e, 512), err = str(e); free(l); x.tinyasr_dealloc(e, 512);
        if (!f) throw new Error(err || 'el motor no arrancó');
        const words = [], T = m.x.length;
        const sacar = () => { for (let r; (r = x.tinyasr_file_next(f));) for (const w of JSON.parse(str(r))) words.push(String(w.text || '').trim()); };
        try {
          for (let o = 0; o < T; o += 80000) {
            const c = m.x.subarray(o, Math.min(T, o + 80000)), p = x.tinyasr_alloc(c.length * 4);
            new Float32Array(x.memory.buffer, p, c.length).set(c);
            try { x.tinyasr_file_push(f, p, c.length); } finally { x.tinyasr_dealloc(p, c.length * 4); }
            sacar();
          }
          x.tinyasr_file_finish(f); sacar();
        } finally { x.tinyasr_file_free(f); }
        self.postMessage({t: 'texto', id: m.id, words: words.filter(Boolean)});
      }
    } catch (err) { self.postMessage({t: 'error', id: m.id, e: String(err && err.message || err)}); }
  };
}
async function altoqueAsset(name, onProgress){
  const r = await fetch(ALTOQUE_DIR + name);
  if (!r.ok) throw new Error(name + ': ' + r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  let buf;
  if (onProgress && total && r.body && r.body.getReader) {
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress(Math.min(1, got / total)); }
    buf = await new Blob(parts).arrayBuffer();
  } else buf = await r.arrayBuffer();
  const u = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  // Los modelos vienen comprimidos (.gz). Si el servidor ya los descomprimió, se usan tal cual.
  if (u[0] === 31 && u[1] === 139) return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return buf;
}
/* Pasa a voseo lo que el motor escribe en español neutro («sabes» → «sabés»). Si la oración usa «tú», no la toca. */
function altoqueText(words){
  const voseo = $('altoqueVoseo').checked;
  const list = voseo && globalThis.Criollo ? globalThis.Criollo.acriollar(words).map(w => w.t) : words;
  return list.join(' ');
}
function makeAlToqueEngine(){
  const url = URL.createObjectURL(new Blob(['(' + altoqueWorkerBody.toString() + ')()'], {type:'text/javascript'}));
  let w;
  try { w = new Worker(url); } finally { URL.revokeObjectURL(url); }
  let active = true, loading = null;
  const pending = new Map();
  w.onmessage = ({data: m}) => {
    if (!active) return;
    const p = pending.get(m.id); if (!p) return;
    pending.delete(m.id);
    if (m.t === 'error') p.rej(new Error(m.e)); else p.res(m);
  };
  w.onerror = e => { e.preventDefault?.(); if (active) resetEngine(engineError('motor')); };
  w.onmessageerror = () => { if (active) resetEngine(engineError('recepción de audio')); };
  let n = 0;
  const ask = (m, t) => new Promise((res, rej) => { const id = ++n; pending.set(id, {res, rej}); w.postMessage({...m, id}, t || []); });
  const reply = m => { if (active) onMsg(m); };
  function load(){
    if (loading) return loading;
    const t0 = Date.now();
    return loading = (async () => {
      const [w1, vad, modelo] = await Promise.all([
        altoqueAsset('tinyasr-relaxed.wasm'),
        altoqueAsset('silero_vad.onnx.gzip.bin'),
        altoqueAsset('en-es-it-pt.tzf.gzip.bin', p => reply({type:'progress', progress: p * 100}))
      ]);
      const wasm = WebAssembly.validate(w1) ? w1 : await altoqueAsset('tinyasr.wasm');
      await ask({t: 'iniciar', wasm, vad, modelo}, [vad, modelo]);
      logDiag('Motor: Al toque (tinyasr, en el aparato) · ' + (wasm === w1 ? 'SIMD ampliado' : 'SIMD básico') + ' · preparado en ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    })();
  }
  return {
    kind: 'altoque',
    post: (m, transfer) => {
      if (m.type === 'load') {
        load().then(() => reply({type:'ready', id:m.id, backend:'CPU'}),
                    e => { loading = null; logDiag('Al toque no arrancó: ' + (e.message || e)); reply({type:'error', id:m.id, stage:'preparación del modelo'}); });
      } else if (m.type === 'run') {
        const celular = /Android|iPhone|iPad/i.test(navigator.userAgent);
        load().then(() => ask({t: 'parte', x: m.audio, haz: celular ? 1 : 4}, [m.audio.buffer]))
          .then(r => reply({type:'result', id:m.id, text: altoqueText(r.words), backend:'CPU'}),
                e => { logDiag('Al toque falló en una parte: ' + (e.message || e)); reply({type:'error', id:m.id, stage:'transcripción'}); });
      }
    },
    terminate: () => { active = false; pending.clear(); w.terminate(); }
  };
}
function call(msg, transfer){
  return new Promise((res, rej) => {
    const stage = msg.type === 'load' ? 'preparación del modelo' : 'transcripción';
    const id = ++seq;
    const timer = setTimeout(() => resetEngine(engineError(stage, true)), 300000);
    waiters.set(id, {res, rej, timer});
    try {
      const kind = isAlToque() ? 'altoque' : 'whisper';
      // Cambio entre Whisper y Al toque: lo pendiente del motor anterior se cierra ya, sin esperar su plazo de 5 minutos.
      if (engine && (engine.kind || 'whisper') !== kind) {
        const old = engine; engine = null;
        for (const [k, w] of waiters) if (k !== id) { waiters.delete(k); clearTimeout(w.timer); w.rej(engineError('cambio de motor')); }
        old.terminate();
      }
      if (!engine) engine = kind === 'altoque' ? makeAlToqueEngine() : makeEngine();
      engine.post({...msg, id}, transfer);
    }
    catch (e) { resetEngine(engineError(stage)); }
  });
}
function withDeadline(task, ms, stage){
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(engineError(stage, true)), ms);
    Promise.resolve(task).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

let backend = 'CPU', ready = null, readyKey = '', modelLoading = false, modelErr = '';
const androidLocalModels = new Set(Array.isArray(globalThis.DICTAVOZ_BUNDLED_MODELS) ? globalThis.DICTAVOZ_BUNDLED_MODELS : []);
let androidModelBusy = false;
function androidModelPlugin(){
  const cap = globalThis.Capacitor;
  return cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.DictaVozModels || null;
}
async function ensureModel(){
  if (androidCatalogReady) await androidCatalogReady;
  const model = $('model').value, accel = $('accel').value, key = model + '|' + accel;
  if (ready && readyKey === key) return ready;
  const hasLoc = Boolean(globalThis.location && globalThis.location.href && globalThis.location.href !== 'about:blank');
  const vendorBase = hasLoc ? new URL('vendor/transformers/', globalThis.location.href).href : 'vendor/transformers/';
  const modelsBase = hasLoc ? new URL('models/', globalThis.location.href).href : 'models/';
  const bundledModels = [...new Set([...(Array.isArray(globalThis.DICTAVOZ_BUNDLED_MODELS) ? globalThis.DICTAVOZ_BUNDLED_MODELS : []), ...androidLocalModels])];
  // M4: en Android impedir descargas silenciosas durante la transcripción si el modelo no está descargado.
  if (androidModelPlugin() && !bundledModels.includes(model)) {
    modelErr = 'Este modelo no está descargado. Tocá «Descargar para usar sin internet» en Ajustes › Transcripción' + (bundledModels.includes(ALTOQUE) ? ' o elegí Al toque (incluido).' : bundledModels.includes('Xenova/whisper-base') ? ' o elegí Whisper Base (incluido).' : '.');
    logDiag('Modelo no descargado en Android: ' + model);
    return Promise.reject(new Error(modelErr));
  }
  readyKey = key; modelLoading = true; modelErr = ''; $('bar').style.display = 'block'; $('barI').style.width = '0';
  const loadStarted = Date.now();
  const p = call({type:'load', model, accel, vendorBase, modelsBase, bundledModels}).then(r => { backend = r.backend; logDiag('Preparación del modelo: ' + ((Date.now() - loadStarted) / 1000).toFixed(1) + ' s'); return r; });
  p.then(() => { if (ready === p) { modelLoading = false; $('bar').style.display = 'none'; } },
         e => { if (ready === p) { ready = null; modelLoading = false; modelErr = e.message || String(e); $('bar').style.display = 'none'; logDiag('No se pudo preparar el modelo' + (e.stage ? ' (etapa: ' + e.stage + ')' : '') + ': ' + modelErr); } });
  return ready = p;
}
/* Android: el catálogo nativo distingue disponibilidad de selección. */
let androidCatalogReady = null;
async function initAndroidModels(){
  const plugin = androidModelPlugin(), box = $('androidModelsBox'), list = $('androidModelsList'), msg = $('androidModelsMsg');
  if (!plugin || !box || !list) return;
  const select = $('model'), base = 'Xenova/whisper-base';
  const names = new Map([...select.options].map(o => [o.value, o.textContent.split(' · ')[0]]));
  const bundled = new Set(globalThis.DICTAVOZ_BUNDLED_MODELS || []);
  const mb = n => Math.round(n / 1048576) + '\u00a0MB';
  let catalog = [], current = '', progress = 0, checking = false, removing = false;
  box.hidden = false;
  $('modelPicker').hidden = true;
  const quality = $('settingsQuality');
  quality.classList.add('hf-native');
  quality.querySelectorAll('details').forEach(d => { d.open = false; });
  quality.querySelector('.aj-block-eng summary').textContent = 'Opciones de grabación';
  const say = t => { msg.textContent = t; };
  function choose(id, recovery = false){
    if (!androidLocalModels.has(id) || !names.has(id)) return false;
    const old = select.value;
    select.value = id;
    const saved = saveCfg();
    if (!saved && !recovery) {
      select.value = old;
      say('No se pudo guardar la selección. Se conserva el modelo anterior.');
      return false;
    }
    ready = null;
    readyKey = '';
    updateModelHint();
    if (!saved) say('Se usa Equilibrada solo en esta sesión. No se pudo guardar el cambio.');
    else say(recovery ? 'El modelo anterior ya no está disponible. Se activó Equilibrada.' : names.get(id) + ' en uso.');
    return true;
  }
  async function refresh(){
    const info = await plugin.listModels();
    if (!Array.isArray(info?.catalog) || !Array.isArray(info.installed) ||
        !info.catalog.length || info.catalog.some(x => !names.has(x.id) || x.installed !== info.installed.includes(x.id))) {
      throw Error('No se pudo verificar el catálogo.');
    }
    catalog = info.catalog;
    androidLocalModels.clear();
    for (const id of bundled) androidLocalModels.add(id);
    for (const item of catalog) if (item.installed) androidLocalModels.add(item.id);
    if (!androidLocalModels.has(select.value) && catalog.some(x => x.id === select.value) && bundled.has(base)) {
      choose(base, true);
    }
    updateModelHint();
  }
  function draw(){
    list.replaceChildren();
    const items = [...catalog, ...(bundled.has(base) ? [{id:base}] : []), ...(bundled.has(ALTOQUE) ? [{id:ALTOQUE}] : [])];
    for (const [id,name] of names){
      const item = items.find(x => x.id === id);
      if (!item) continue;
      const active = id === select.value, local = androidLocalModels.has(id);
      const card = document.createElement('section');
      card.className = 'hf-model' + (active ? ' selected' : '');
      if (current === id) card.classList.add('pending');
      const heading = document.createElement('strong');
      heading.textContent = name + (active && local ? ' · En uso' : local ? ' · Disponible' : '');
      const detail = document.createElement('span');
      detail.className = 'hint';
      detail.textContent = id === ALTOQUE ? 'Incluido en la app. El más rápido y el que mejor escribe el español argentino.' :
        id === base ? 'Incluida en la app. Equilibra velocidad y precisión.' :
        (id.endsWith('tiny') ? 'Menor espera y consumo de memoria.' : 'Mayor precisión. Puede tardar más.') +
        (item.bytes ? ' · ' + mb(item.bytes) : '');
      card.append(heading,detail);
      function action(label,fn,change=false){
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ghost'; b.textContent = label;
        b.setAttribute('aria-label', label.includes(name) ? label : label + ' · ' + name);
        b.disabled = androidModelBusy || (change && select.disabled);
        if (change) b.dataset.modelChange = 'true';
        b.onclick = fn; card.append(b);
        return b;
      }
      if (current === id && !removing){
        const bar = document.createElement('progress');
        bar.max = 100; bar.value = progress; bar.setAttribute('aria-label','Descarga de ' + name);
        card.append(bar);
        if (!checking) {
          const cancel = action('Cancelar descarga',async () => {
            cancel.disabled = true;
            try { await plugin.cancelDownload(); }
            catch { cancel.disabled = false; say('No se pudo cancelar la descarga.'); }
          });
          cancel.disabled = false;
        }
      } else if (local){
        if (!active) action('Usar ' + name, () => {
          if (!androidModelBusy && !select.disabled && choose(id)) draw();
        },true);
        if (!bundled.has(id)) action('Quitar', () => operate(id,true),true);
      } else action('Descargar', () => operate(id,false));
      list.append(card);
    }
  }
  async function operate(id,del){
    if (androidModelBusy || (del && select.disabled)) return;
    const active = select.value === id;
    if (del){
      if (active && !bundled.has(base)) return say('Primero elegí otro modelo disponible.');
      if (!confirm('¿Quitar ' + names.get(id) + '?' + (active ? ' Se activará Equilibrada.' : ''))) return;
      if (active && !choose(base)) return;
    }
    androidModelBusy = true; current = id; progress = 0; removing = del;
    say((del ? 'Quitando ' : 'Descargando ') + names.get(id) + '…');
    draw();
    try {
      if (del) {
        await plugin.deleteModel({model:id});
        androidLocalModels.delete(id);
      } else {
        await plugin.downloadModel({model:id});
        checking = true; say('Verificando instalación…'); draw();
      }
      await refresh();
      if (del) say(androidLocalModels.has(id) ? 'No se pudo quitar el modelo.' :
        names.get(id) + ' eliminada.' + (active ? ' Equilibrada en uso.' : ''));
      else say(androidLocalModels.has(id) ? 'Modelo verificado. Tocá Usar para activarlo.' : 'No se confirmó la instalación. Volvé a intentar.');
    } catch (e) {
      say(e?.code === 'DV_MODEL_CANCEL' ? 'Descarga cancelada.' :
        del ? 'No se pudo confirmar la eliminación.' : 'No se confirmó la descarga. Revisá la conexión y reintentá.');
    } finally {
      androidModelBusy = false; current = ''; removing = checking = false; draw();
    }
  }
  if (typeof plugin.addListener === 'function') {
    plugin.addListener('modelProgress', p => {
      if (!current || removing || checking || p?.model !== current) return;
      progress = Math.min(100, Math.max(0, Number(p.pct) || 0));
      const bar = list.querySelector('progress');
      if (bar) bar.value = progress;
      say(progress === 100 ? 'Verificando instalación…' : 'Descargando ' + names.get(current) + ' · ' + progress + ' %');
    });
  }
  async function load(){
    say('');
    try { await refresh(); draw(); }
    catch {
      say('No se pudo consultar el estado de los modelos.');
      const retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = 'Reintentar';
      retry.onclick = () => { if (!select.disabled) { retry.disabled = true; androidCatalogReady = load(); } else say('Esperá a que termine la grabación o la transcripción.'); };
      list.replaceChildren(retry);
    }
  }
  await load();
}
/* Captura de audio: bloques de 4096 muestras, sin pasar por MediaRecorder */
const WL = "class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===4096){const o=this.b;this.port.postMessage(o,[o.buffer]);this.b=new Float32Array(4096);this.n=0}}}return true}}registerProcessor('cap',P)";
async function startCapture(onBlock){
  const stream = await withDeadline(navigator.mediaDevices.getUserMedia({audio:{channelCount:1, echoCancellation: $('mic').value === 'std', noiseSuppression: $('mic').value === 'std', autoGainControl: $('mic').value !== 'raw'}}), 30000, 'permiso del micrófono');
  let ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.resume) await withDeadline(ctx.resume(), 10000, 'activación del audio');
    const src = ctx.createMediaStreamSource(stream);
    const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination);
    let node;
    if (ctx.audioWorklet && window.AudioWorkletNode) {
      const url = URL.createObjectURL(new Blob([WL], {type:'text/javascript'}));
      try { await withDeadline(ctx.audioWorklet.addModule(url), 15000, 'preparación de la captura'); }
      finally { URL.revokeObjectURL(url); }
      node = new AudioWorkletNode(ctx, 'cap', {numberOfInputs:1, numberOfOutputs:1, outputChannelCount:[1]});
      node.port.onmessage = e => onBlock(e.data);
    } else {
      node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = e => onBlock(new Float32Array(e.inputBuffer.getChannelData(0)));
    }
    src.connect(node); node.connect(mute);
    return {stream, ctx, node, src, rate: ctx.sampleRate};
  } catch (e) { stream.getTracks().forEach(t => t.stop()); try { ctx?.close(); } catch (x) {} throw e; }
}
function stopCapture(c){ try { c.src.disconnect(); c.node.disconnect(); } catch (e) {} c.stream.getTracks().forEach(t => t.stop()); try { c.ctx.close(); } catch (e) {} }
async function toMono16k(blocks, rate){
  let n = 0; blocks.forEach(b => n += b.length);
  // Los archivos decodificados ya están a 16 kHz: unir sin otro render ni remuestreo.
  if (rate === 16000) {
    const all = new Float32Array(n); let o = 0;
    blocks.forEach(b => { all.set(b, o); o += b.length; });
    return all;
  }
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(n * 16000 / rate)), 16000);
  const buf = off.createBuffer(1, n, rate), channel = buf.getChannelData(0);
  let o = 0; blocks.forEach(b => { channel.set(b, o); o += b.length; });
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  return new Float32Array((await withDeadline(off.startRendering(), 15000, 'preparación del audio')).getChannelData(0));
}

const BUILD = 'Delta 11 · corrección Firefox · vigilancia de grabaciones largas · protección cifrada · audio cifrado por nota · copia cifrada · menú de notas';
let retryAudio = [], retryBytes = 0, retryUnavailable = false;
function clearRetryAudio(){ retryAudio = []; retryBytes = 0; retryUnavailable = false; }
function retainRetryAudio(blocks, rate, info){
  if (feeding || retryUnavailable) return;
  retryBytes += blocks.reduce((n, b) => n + b.byteLength, 0);
  if (retryBytes > 32 * 1024 * 1024) {
    retryAudio = []; retryUnavailable = true;
    logDiag('Reintento en memoria: límite de 32 MB. Para grabaciones largas, usá Conservar audio y Transcribir este audio.');
    return;
  }
  retryAudio.push({blocks, rate, info});
}
function refreshRetry(){ $('retryTranscription').hidden = recording || busy || outstanding > 0 || feeding || !retryAudio.length; }
const WHY = {silencio: 'pausa en el habla', limite: 'límite de ~29 s', manual: 'pausa, marca o fin'};
let capBlocks = 0, capRate = 48000, lastMicBlockAt = 0, audioStoppedEarly = false, oddParts = 0, pauseAt = 0;
let lvT = 0, clipUntil = 0, failedParts = 0, warnParts = 0, segN = 0, diagLines = [], totalSec = 0, doneSec = 0, procMs = 0, procSec = 0;
let paused = false, tAcc = 0, tRun = 0, clockT = null, markT = null, feeding = false, feed = {pos: 0, len: 0, done: 0};
let mr = null, audioOk = false, audioMime = '';
function logDiag(x){ diagLines.push(x); $('diag').textContent = diagLines.join('\n'); }
/* Avisos sin transcripciones ni sonido; no detienen ni descartan grabaciones. */
function captureHealthWarning(isRecording, isPaused, now, lastBlock, queued, audioFailed, audioExpected, silenced = false) {
  if (!isRecording || isPaused) return '';
  if (silenced) return '⚠ Android silenció el micrófono: lo está usando otra app o el sistema lo bloqueó. Lo que digas ahora no se graba. Cerrá la otra app; si no vuelve, detené y grabá de nuevo.';
  if (audioFailed && audioExpected) return '⚠ El navegador dejó de guardar el audio. Detené la grabación y descargá lo que se haya conservado.';
  if (lastBlock && now - lastBlock >= 7000) return '⚠ No llegan muestras del micrófono desde hace más de 7 segundos. Revisá el teléfono; detené si no se recupera.';
  if (queued >= 6) return '⚠ Whisper tiene ' + queued + ' fragmentos pendientes. Pausá para que alcance a transcribir; la grabación sigue, pero puede consumir mucha memoria.';
  return '';
}
function refreshCaptureWarning() {
  const t = captureHealthWarning(recording && recEng === 'whisper', paused, Date.now(), lastMicBlockAt, outstanding, audioStoppedEarly, $('saveAudio').checked, micSilenced);
  $('captureWarning').hidden = !t;
  $('captureWarning').textContent = t;
}
/* Errores inesperados de la página: se anotan en los detalles técnicos (solo el mensaje, nunca el contenido de las notas) */
window.addEventListener('error', e => { try { logDiag('Error inesperado de la página: ' + (e.message || 'sin detalle') + (e.lineno ? ' (línea ' + e.lineno + ')' : '')); } catch (x) {} });
window.addEventListener('unhandledrejection', e => { try { logDiag('Error inesperado (tarea sin terminar): ' + String((e.reason && e.reason.message) || e.reason || 'sin detalle')); } catch (x) {} });
$('copyDiag').onclick = async () => {
  const x = $('diag').textContent; if (!x) return flash('Todavía no hay detalles.');
  try { await navigator.clipboard.writeText(x); flash('Detalles copiados.'); } catch (e) { flash('No se pudieron copiar los detalles.'); }
};
function level(b){
  let s = 0, pk = 0;
  for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); s += v * v; if (v > pk) pk = v; }
  const now = Date.now(); if (pk >= 0.99) clipUntil = now + 2500;
  if (now - lvT < 100) return; lvT = now;
  $('lvI').style.width = Math.min(100, Math.round(Math.sqrt(Math.sqrt(s / b.length)) * 160)) + '%';
  $('lvTxt').textContent = now < clipUntil ? 'El sonido se está saturando: alejá un poco el micrófono.' : '';
}
let cap = null, seg = null, leveler = null, jobs = [], busy = false, outstanding = 0, dead = false, gotText = false, lastMs = 0, t0 = 0, timer = null, chain = Promise.resolve(), wl = null;
let processingStartedAt = 0, processingEpoch = 0;
let stoppedAt = null;
const lockWake = async () => { try { wl = await navigator.wakeLock.request('screen'); } catch (e) {} };
const unlockWake = () => { try { wl && wl.release(); } catch (e) {} wl = null; };
document.addEventListener('visibilitychange', () => {
  if (recording && recEng === 'whisper') {
    logDiag('La página pasó a ' + (document.visibilityState === 'visible' ? 'visible' : 'segundo plano') + ' a los ' + Math.floor(elapsedMs() / 1000) + ' s');
    if (document.visibilityState === 'hidden') checkpointRecordedAudio('segundo plano');
    else lockWake();
  }
});
function lockUI(on){
  $('dictRetention').disabled = on;
  document.querySelectorAll('[data-model-change]').forEach(b => { b.disabled = on || androidModelBusy; });
  $('model').disabled = on; $('accel').disabled = on; $('mic').disabled = on; $('saveAudio').disabled = on;
  document.querySelectorAll('input[name=eng]').forEach(r => r.disabled = on || (r.value === 'native' && !nativeReady));
}
function fmtEta(ms){
  const s = Math.max(5, Math.round(ms / 5000) * 5);
  return s < 60 ? 'unos ' + s + ' s' : 'unos ' + Math.ceil(s / 60) + ' min';
}
/* Solo presentación: nunca escribe mensajes en el texto de la nota. */
function editorFeedbackState(whisper, recording, paused, processing, failed, nativePhase){
  if (whisper && failed) return {
    placeholder:'La transcripción se detuvo. Revisá el estado en Dictar y las opciones para reintentar.',
    help:recording ? 'La grabación sigue activa, pero la transcripción se detuvo. Revisá el estado en Dictar y conservá el audio para reintentar.' : 'El texto confirmado se conserva. Revisá el estado en Dictar antes de reintentar.'
  };
  if (whisper && recording) return {
    placeholder:paused ? 'Grabación en pausa. Whisper completa los fragmentos recibidos.' : 'Grabando audio… Whisper mostrará el texto por fragmentos; en grabaciones cortas, después de detener.',
    help:'Whisper procesa fragmentos, no palabra por palabra. En grabaciones cortas, el texto aparece después de detener.'
  };
  if (whisper && processing) return {
    placeholder:'Procesando el audio… El texto aparecerá al terminar cada fragmento.',
    help:'El audio se está procesando por partes. Consultá el avance en el aviso inferior; no hace falta volver a grabar.'
  };
  if (!whisper && nativePhase === 'starting') return {
    placeholder:'Esperando que el navegador confirme el inicio del dictado…',
    help:'Si el navegador solicita permiso de micrófono, elegí Permitir. Todavía no confirmó el inicio.'
  };
  if (!whisper && recording) return {
    placeholder:['pausing','stopping'].includes(nativePhase) ? 'Esperando los últimos resultados del navegador…' : paused ? 'Dictado en pausa. El texto confirmado se conserva.' : 'Escuchando… El navegador puede mostrar texto provisional debajo del editor.',
    help:'El provisional puede cambiar. Solo las frases confirmadas se agregan al editor, sin reemplazar las anteriores.'
  };
  return {placeholder:'Acá aparecerá la transcripción. Con Whisper, el texto llega por fragmentos después de procesarlos.', help:''};
}
function refreshEditorFeedback(){
  const state = editorFeedbackState(recEng === 'whisper', recording, paused, busy || outstanding > 0 || feeding || modelLoading, dead || !!modelErr, nativeSession?.phase);
  $('recordLabel').textContent = recording ? (paused ? 'Grabación en pausa' : 'Grabando') : (busy || outstanding > 0 || feeding || modelLoading) ? 'Transcribiendo el audio' : 'Listo para grabar';
  const text = $('text'), help = $('transcriptionHelp');
  if (text.placeholder !== state.placeholder) text.placeholder = state.placeholder;
  if (help.textContent !== state.help) help.textContent = state.help;
  if (help.hidden === !!state.help) help.hidden = !state.help;
}

/* El mismo estado de Whisper alimenta un único aviso, visible en las tres pantallas. */
function transcriptionDockState(whisper, recording, busy, outstanding, feeding, loading, dead, progress, cancellable, isPaused = false){
  const active = whisper && !dead && (recording || busy || outstanding > 0 || feeding || loading);
  if (!active) return {active:false, cancel:false, progress:null};
  return {
    active:true,
    title:recording ? (isPaused ? 'Transcribiendo por partes · en pausa' : 'Transcribiendo por partes mientras grabás') : loading ? 'Preparando el modelo' : !busy && feeding ? 'Leyendo el audio' : 'Transcribiendo el audio',
    message:recording ? (isPaused ? 'La captura está en pausa. El texto aparece al procesar cada fragmento; podés reanudar o detener.' : 'Podés seguir grabando. El texto aparece al procesar cada fragmento; en grabaciones cortas, después de detener.') : 'El porcentaje aproxima cuánto audio se procesó por fragmentos. Podés revisar el texto que ya apareció.',
    parts:outstanding > 0 ? outstanding + (outstanding === 1 ? ' parte pendiente' : ' partes pendientes') : loading ? 'Preparando el modelo…' : feeding ? 'Leyendo audio guardado…' : recording && !busy ? (isPaused ? 'No hay fragmentos pendientes.' : 'Reuniendo audio para el próximo fragmento…') : 'Procesando el audio…',
    processing:busy || outstanding > 0 || feeding || loading,
    progress:Number.isFinite(progress) && progress >= 0 ? Math.min(99,Math.round(progress)) : null,
    cancel:!recording && cancellable
  };
}
function refreshTranscriptionDock(){
  const hasProgress = recording ? null : (
    feed.len > 0 ? (feed.done > 0 ? 100 * feed.done / feed.len : null) :
    totalSec > 0 && doneSec > 0 ? 100 * doneSec / totalSec : null
  );
  const state = transcriptionDockState(recEng === 'whisper', recording, busy, outstanding, feeding, modelLoading, dead || !!modelErr, hasProgress, !!(engine && typeof engine.terminate === 'function'), paused);
  const dock = $('transcriptionDock');
  if (state.active && dock.hidden) {
    $('transcriptionDockDetails').hidden = true;
    $('transcriptionDockToggle').setAttribute('aria-expanded', 'false');
  }
  // Mantiene el indicador como fuente única, sin repintar los mismos valores cada 500 ms.
  if (dock.hidden === state.active) dock.hidden = !state.active;
  document.body.classList.toggle('delta-transcribing', state.active);
  document.body.classList.toggle('delta-recording', state.active && recording);
  if (!state.active) return;
  const putText = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };
  putText('transcriptionDockTitle', state.title);
  putText('transcriptionDockMessage', state.message);
  putText('transcriptionDockParts', state.parts);
  putText('transcriptionDockTime', !recording && processingStartedAt ? fmtClock(Date.now() - processingStartedAt) : '');
  putText('transcriptionDockPercent', state.progress === null ? '' : '≈ ' + state.progress + '%');
  const bar = $('transcriptionDockBar'), pending = state.progress === null;
  bar.hidden = !state.processing;
  dock.classList.toggle('awaiting-audio', !state.processing);
  bar.classList.toggle('indeterminate', pending);
  const width = pending ? '40%' : state.progress + '%';
  if ($('transcriptionDockBarFill').style.width !== width) $('transcriptionDockBarFill').style.width = width;
  if (pending) { if (bar.hasAttribute('aria-valuenow')) bar.removeAttribute('aria-valuenow'); }
  else if (bar.getAttribute('aria-valuenow') !== String(state.progress)) bar.setAttribute('aria-valuenow', String(state.progress));
  const cancel = $('transcriptionDockCancel');
  if (cancel.hidden === state.cancel) cancel.hidden = !state.cancel;
}
$('transcriptionDockToggle').onclick = () => {
  const details = $('transcriptionDockDetails'); details.hidden = !details.hidden;
  $('transcriptionDockToggle').setAttribute('aria-expanded', String(!details.hidden));
};
function updProgress(){
  refreshEditorFeedback();
  const tp = $('tp'), bz = $('busy');
  const working = recording || busy || outstanding > 0 || feeding;
  bz.classList.toggle('on', working && !dead && !modelErr);
  if (working) bz.textContent = recording
    ? (paused ? (busy || outstanding > 0 ? 'Grabación en pausa: se sigue transcribiendo lo ya grabado.' : 'Grabación en pausa.') : 'Grabando y transcribiendo: el texto va apareciendo de a poco.')
    : 'Todavía transcribiendo… esperá a que termine antes de copiar o guardar.';
  const processing = !recording && (busy || outstanding > 0 || feeding || modelLoading);
  if (processing && !processingStartedAt) processingStartedAt = Date.now();
  $('processingTimer').hidden = !processing;
  $('cancelProcessing').hidden = !processing || !engine?.terminate;
  $('cancelNote').hidden = !processing || !engine?.terminate;
  if (processing) $('processClock').textContent = fmtClock(Date.now() - processingStartedAt);
  if (!processing && !recording) processingStartedAt = 0;
  refreshTitle();
  refreshTranscriptionDock();
  if (!totalSec || (!recording && outstanding === 0 && !busy && !feeding)) { tp.classList.remove('on'); return; }
  const pct = Math.min(100, Math.round((feed.len ? feed.done / feed.len : doneSec / totalSec) * 100));
  $('tpI').style.width = pct + '%';
  $('tpI').style.setProperty('--h', Math.round(pct < 60 ? 45 : 45 + (pct - 60) / 40 * 95));
  let t;
  if (recording) t = (paused ? 'En pausa · transcribiendo lo grabado · ' : 'Transcribiendo mientras grabás · ') + pct + '% de lo grabado hasta ahora';
  else if (!procSec) t = modelLoading ? 'Preparando la transcripción…' : 'Empezando a transcribir…';
  else t = pct + '% · tiempo restante estimado: ' + fmtEta((feed.len ? (feed.len - feed.done) / 16000 : totalSec - doneSec) * (procMs / procSec));
  $('tpTxt').textContent = t; tp.classList.add('on');
}
function refreshStatus(){
  refreshCaptureWarning();
  if (dead) { refreshEditorFeedback(); return; }
  updProgress();
  const where = backend === 'GPU' ? 'placa de video' : 'procesador';
  if (recording) {
    let x = paused ? 'Grabación en pausa' : 'Grabando';
    if (modelErr) x += ' · no se pudo preparar la transcripción (' + modelErr + '). La primera vez hace falta internet.';
    else if (modelLoading) x += ' · preparando la transcripción…';
    else if (busy) x += ' · transcribiendo en segundo plano (' + where + ')…';
    setStatus(x);
  } else if (busy || outstanding > 0 || feeding) {
    setStatus(modelLoading ? 'Preparando la transcripción…' : feeding ? 'Transcribiendo el audio guardado (' + where + ')…' : 'Transcribiendo el audio (' + where + ')… quedan ' + outstanding + ' parte(s).');
  }
}
function maybeDone(){
  refreshCaptureWarning();
  updProgress();
  refreshRetry();
  if (recording || busy || outstanding > 0 || feeding) return;
  if (stoppedAt !== null) {
    logDiag('Espera desde Detener hasta finalizar: ' + ((performance.now() - stoppedAt) / 1000).toFixed(2) + ' s' + (dead || failedParts ? ' · incompleta' : ''));
    stoppedAt = null;
  }
  syncDictRetention();
  clearInterval(timer); timer = null; lockUI(false); $('rec').disabled = false;
  if (dead) return;
  if (armTextBadge && gotText) { armTextBadge = false; notifyNav('transcripcion', 'transcripción lista'); }
  if (failedParts) { setStatus('Terminó, pero ' + failedParts + ' parte(s) del audio no se pudieron transcribir: buscá «⚠ falta una parte» en el texto.'); return; }
  if (warnParts) { setStatus('Terminó, pero ' + warnParts + ' parte(s) dieron muy poco texto para su duración: puede faltar algo. Mirá los detalles técnicos de la grabación.'); return; }
  if (oddParts) { setStatus('Terminó, pero ' + oddParts + ' parte(s) tienen texto repetitivo o casi solo números: revisalo con cuidado. Mirá los detalles técnicos de la grabación.'); return; }
  setStatus(gotText ? 'Transcripción completa. Revisá el texto antes de copiar o guardar.' : 'No se detectó voz. Probá hablar más cerca del micrófono.');
}
$('diagFailure').onclick = () => {
  document.querySelector('[data-delta-view="ajustes"]').click();
  $('ajRow-diagnostico').click();
};
function fail(e){
  $('diagFailure').hidden = false;
  dead = true; jobs.length = 0; outstanding = 0; busy = false; feeding = false;
  logDiag('Se detuvo la transcripción de esta grabación' + (e && e.stage ? ' (etapa: ' + e.stage + ')' : '') + '. El audio guardado se puede transcribir de nuevo.');
  setStatus('No se pudo transcribir: ' + (e.message || e) + '. Si es la primera vez, hace falta internet para descargar lo necesario.' +
    ($('saveAudio').checked ? ' Si el audio termina de guardarse, podés confirmarlo como una nota sin texto.' : ' Conservar audio estaba desactivado: esta grabación no quedará guardada. Podés escribir una nota manual.'));
  void saveDraft();  // preservar texto parcial y audio pendiente aunque Whisper falle
  unlockWake();
  maybeDone();
}
async function pump(){
  if (busy || dead) return;
  const epoch = processingEpoch;
  const job = jobs.shift();
  if (!job) return maybeDone();
  if (job.mark) { appendMachine('[' + job.mark + ']', '\n\n'); outstanding--; return pump(); }
  busy = true; refreshStatus();
  const n = ++segN, sec = job.a.length / 16000;
  try { await ensureModel(); } catch (e) { if (epoch !== processingEpoch || dead) return; return fail(e); }
  if (epoch !== processingEpoch || dead) return;
  let c = '', err = '', ms = 0, loopHit = false, gain = 1;
  for (let k = 1; k <= 2; k++) { // un reintento por parte
    try {
      const t = Date.now(), copy = job.a.slice();
      gain = boostQuiet(copy);
      const r = await call({type:'run', audio: copy}, [copy.buffer]);
      if (epoch !== processingEpoch || dead) return;
      if (r.threads && !diagLines.some(line => line.startsWith('Motor: Android ONNX Runtime'))) {
        logDiag('Motor: Android ONNX Runtime · hilos de cálculo configurados: ' + r.threads + ' · modelo en memoria.');
      }
      ms = Date.now() - t; lastMs = ms; backend = r.backend || backend; c = cleanText(r.text); loopHit = r.loop === true; err = ''; break;
    } catch (e) { if (epoch !== processingEpoch || dead) return; if (!ready) return fail(e); err = e.message || String(e); logDiag('#' + n + ' intento ' + k + ' falló' + (e.stage ? ' (etapa: ' + e.stage + ')' : '') + ': ' + err); }
  }
  if (epoch !== processingEpoch || dead) return;
  const where = backend === 'GPU' ? 'placa de video' : 'procesador';
  if (err) {
    failedParts++;
    appendMachine('[⚠ falta una parte del audio (~' + Math.round(sec) + ' s): no se pudo transcribir]');
    logDiag('#' + n + ' · ' + sec.toFixed(1) + ' s de audio · ERROR');
  } else {
    const words = nWords(c), low = sec >= 10 && words / sec < 0.8;
    const an = analyzeText(c), odd = an.loop || an.mostlyNumbers, inf = job.info;
    if (c) { gotText = true; appendMachine(liveAnon(applyDict(c, D))); }
    if (low) warnParts++;
    if (odd) oddParts++;
    const det = inf ? ' · voz ' + inf.voiceSec.toFixed(1) + ' s · volumen máx ' + inf.maxRms.toFixed(3) + ' · ruido ' + inf.noise.toFixed(3) + ' · descartado como silencio ' + (inf.dropSec || 0).toFixed(1) + ' s · umbral ' + (inf.thrMin || 0).toFixed(3) + '–' + (inf.thrMax || 0).toFixed(3) + ' · corte: ' + (WHY[inf.why] || inf.why) : '';
    logDiag('#' + n + ' · ' + sec.toFixed(1) + ' s de audio' + det + ' · ' + (ms / 1000).toFixed(1) + ' s procesando (' + where + ') · ' + words + ' palabras' + (an.digits ? ' · cifras: ' + an.digits : '') + (low ? ' ⚠ poco texto para la duración' : (!c ? ' (sin texto)' : '')) + (an.loop ? ' ⚠ texto repetitivo' : '') + (an.mostlyNumbers ? ' ⚠ casi solo números' : '') + (gain > 1 ? ' · volumen realzado ×' + gain.toFixed(1) : '') + (loopHit ? ' ⚠ audio muy flojo o confuso: el motor no pudo transcribirlo' : ''));
    if (loopHit && !low) warnParts++;
  }
  busy = false; outstanding--; doneSec += job.sec || 0; if (job.pos) feed.done = job.pos; if (!err && ms) { procMs += ms; procSec += sec; } refreshStatus(); pump();
}
const skipDiag = info => logDiag('Parte descartada sin voz: ' + info.sec.toFixed(1) + ' s · volumen máx ' + info.maxRms.toFixed(3) + ' · ruido ' + info.noise.toFixed(3) + ' · descartado como silencio ' + (info.dropSec || 0).toFixed(1) + ' s · umbral ' + (info.thrMin || 0).toFixed(3) + '–' + (info.thrMax || 0).toFixed(3) + ' · corte: ' + (WHY[info.why] || info.why));
function onSegment(blocks, rate, info){
  armTextBadge = true;
  retainRetryAudio(blocks, rate, info);
  if (dead) return;
  outstanding++;
  const epoch = processingEpoch;
  const secs = blocks.length * 4096 / rate, pos = feed.pos, queuedAt = performance.now(); totalSec += secs;
  chain = chain.then(async () => {
    if (epoch !== processingEpoch || dead) return null;
    const started = performance.now(), a = await toMono16k(blocks, rate);
    if (epoch === processingEpoch && !dead) logDiag('Preparación de audio: ' + (performance.now() - started).toFixed(0) + ' ms · espera previa: ' + (started - queuedAt).toFixed(0) + ' ms');
    return a;
  }).then(a => { if (!dead && epoch === processingEpoch) { jobs.push({a, sec: secs, pos, info}); pump(); } }).catch(e => { if (epoch !== processingEpoch || dead) return; failedParts++; outstanding--; doneSec += secs; appendMachine('[⚠ falta una parte del audio: no se pudo preparar]'); logDiag('Parte sin preparar: ' + (e.message || e)); pump(); });
}
/* App Android: servicio en primer plano mientras se graba (pantalla apagada o segundo plano) y aviso de micrófono silenciado. */
let recordingServiceOn = false, micSilenced = false;
const recordingPlugin = () => {
  const cap = globalThis.Capacitor;
  return cap?.isNativePlatform?.() && cap.Plugins?.DictaVozRecording || null;
};
async function recordingPrepare(){
  micSilenced = false;
  try { await recordingPlugin()?.prepare(); } catch (e) {}
}
function recordingService(on, isPaused = false){
  const plugin = recordingPlugin();
  if (!on) micSilenced = false;
  if (!plugin || (!on && !recordingServiceOn)) return;
  recordingServiceOn = on;
  Promise.resolve(on ? plugin.start({paused: isPaused}) : plugin.stop()).catch(() => {
    logDiag('No se pudo ' + (on ? 'activar' : 'detener') + ' el servicio de grabación en segundo plano.');
    if (on) flash('⚠ La grabación en segundo plano no se activó: dejá DictaVoz a la vista.');
  });
}
async function startWhisper(){
  clearRetryAudio(); refreshRetry();
  resetPipeline();
  capBlocks = 0; lastMicBlockAt = Date.now(); audioStoppedEarly = false;
  await recordingPrepare();
  cap = await startCapture(b => { capBlocks++; lastMicBlockAt = Date.now(); if (paused) return; level(b); if (leveler) leveler.apply(b); if (seg) seg.push(b); });
  const rate = cap.rate; capRate = rate; leveler = makeLeveler(rate);
  logDiag('Modelo ' + $('model').value.replace('Xenova/', '') + ' · aceleración ' + $('accel').value + ' · micrófono ' + $('mic').value + ' · ' + rate + ' Hz');
  logDiag(BUILD + ' · ' + ((navigator.userAgent.match(/(?:Chrome|Firefox|Version)\/[\d.]+/) || ['navegador ?'])[0]) + ' · núcleos ' + (navigator.hardwareConcurrency || '?') + ' · memoria ' + (navigator.deviceMemory ? '≥' + navigator.deviceMemory + ' GB' : '?') + ' · WebGPU ' + (navigator.gpu ? 'sí' : 'no') + ' · captura ' + (window.AudioWorkletNode ? 'AudioWorklet' : 'ScriptProcessor') + (noWorker ? ' · sin Worker' : ''));
  seg = makeSegmenter(rate, (blocks, info) => onSegment(blocks, rate, info), {live: true, idle: () => !busy && outstanding === 0 && !dead, onSkip: skipDiag});
  recordingService(true);
  startAudioSave(cap.stream); lockWake(); lockUI(true); prepareNew(); $('lv').style.display = 'block';
  // En Android nativo no competir con el arranque del micrófono: pump()
  // prepara el modelo al recibir el primer fragmento, también al detener.
  if (!isAlToque() && globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor?.isPluginAvailable?.('DictaVozWhisper') && $('accel').value === 'auto') {
    if (!ready || readyKey !== $('model').value + '|' + $('accel').value) logDiag('Preparación nativa diferida hasta el primer fragmento de voz.');
  } else {
    ensureModel().catch(() => {}); // conservar la carga anticipada del motor anterior
  }
  timer = setInterval(refreshStatus, 500); refreshStatus();
}
function stopWhisper(){
  stoppedAt = performance.now();
  // Cerrar el archivo antes de cortar las pistas: conservar el último dataavailable.
  if (mr && mr.state !== 'inactive') { try { mr._deltaStopRequested = true; mr.stop(); } catch (e) {} }
  if (cap) { stopCapture(cap); cap = null; }
  if (seg) { seg.flush(); seg = null; }
  if (leveler) { const g = leveler.stats().max; if (g > 1.05) logDiag('Voz baja: se subió el volumen ×' + g.toFixed(1) + ' como máximo antes de detectar voz.'); leveler = null; }
  logDiag('Fin de la grabación a los ' + Math.floor(elapsedMs() / 1000) + ' s · partes pendientes: ' + outstanding + ' · audio recibido del micrófono: ' + Math.round(capBlocks * 4096 / capRate) + ' s');
  unlockWake();
  if (outstanding === 0 && !busy) maybeDone();
  else { $('rec').disabled = true; refreshStatus(); }
}

/* Detiene el Worker de Whisper y descarta partes pendientes. No borra el texto ya transcripto ni los audios guardados. */
function cancelProcessing(){
  if (recording || (!busy && !outstanding && !feeding && !modelLoading)) return;
  if (!engine || typeof engine.terminate !== 'function') {
    setStatus('En este navegador no se puede interrumpir inmediatamente el cálculo. Esperá a que termine.');
    return;
  }
  if (!confirm('¿Cancelar la transcripción pendiente? El texto ya generado se conserva, pero puede estar incompleto.')) return;
  dead = true;
  processingEpoch++;
  engine.terminate();
  engine = null;
  ready = null; readyKey = '';
  modelLoading = false; modelErr = '';
  jobs = []; outstanding = 0; busy = false; feeding = false;
  chain = Promise.resolve();
  failAll(new Error('Procesamiento cancelado por el usuario'));
  clearInterval(timer); timer = null;
  unlockWake();
  lockUI(false);
  $('rec').disabled = false;
  $('bar').style.display = 'none';
  $('tp').classList.remove('on');
  $('busy').classList.remove('on');
  $('processingTimer').hidden = true;
  $('cancelProcessing').hidden = true;
  $('cancelNote').hidden = true;
  stoppedAt = null;
  processingStartedAt = 0;
  refreshTranscriptionDock();
  setStatus('Procesamiento cancelado. El texto visible puede estar incompleto.');
  refreshTitle();
  logDiag('El usuario canceló el procesamiento pendiente.');
  refreshRetry();
}
$('cancelProcessing').onclick = cancelProcessing;
$('transcriptionDockCancel').onclick = () => $('cancelProcessing').click();
function resetPipeline(){
  processingEpoch++;
  stoppedAt = null;
  $('diagFailure').hidden = true;
  dead = false; jobs = []; busy = false; outstanding = 0; gotText = false; lastMs = 0; modelErr = ''; chain = Promise.resolve(); failedParts = 0; warnParts = 0; oddParts = 0; segN = 0; diagLines = []; totalSec = 0; doneSec = 0; procMs = 0; procSec = 0; $('diag').textContent = '';
  feed = {pos: 0, len: 0, done: 0};
}

/* ---------- Reloj, pausa y marcas ---------- */
function elapsedMs(){ return tAcc + (tRun ? Date.now() - tRun : 0); }
function fmtClock(ms){
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = n => String(n).padStart(2, '0');
  return h ? h + ':' + p(m) + ':' + p(x) : p(m) + ':' + p(x);
}
function endClock(){ if (tRun) { tAcc += Date.now() - tRun; tRun = 0; } }
function beginClock(){ tAcc = 0; tRun = Date.now(); paused = false; clearInterval(clockT); clockT = setInterval(updClock, 250); updClock(); }
function refreshTitle(){
  const base = 'DictaVoz · Prueba Delta';
  let p = '';
  if (recording) p = (paused ? '⏸ ' : '● ') + fmtClock(elapsedMs());
  else if (busy || outstanding > 0 || feeding) p = '⏳ Transcribiendo';
  document.title = p ? p + ' · ' + base : base;
}
function updClock(){
  refreshEditorFeedback();
  const c = $('clock'); c.textContent = recording ? fmtClock(elapsedMs()) : "00:00"; c.classList.toggle('on', recording && !paused);
  refreshTitle();
  updateDockRecording();
}
function setCtl(on){
  $('pause').disabled = !on; $('mark').disabled = !on;
  if (!on) { $('pause').textContent = 'Pausar'; $('pause').classList.remove('p'); $('rec').classList.remove('paused'); }
  $('keepOn').hidden = !(on && recEng === 'whisper' && matchMedia('(pointer:coarse)').matches);
}
function setPaused(p){
  if (!recording || p === paused) return;
  if (recEng === 'native') { pauseNative(p); return; }
  paused = p;
  if (p) endClock(); else tRun = Date.now();
  if (recEng === 'whisper') {
    logDiag((p ? 'Pausa' : 'Reanudación') + ' a los ' + Math.floor(elapsedMs() / 1000) + ' s' + (!p && pauseAt ? ' · estuvo en pausa ' + Math.round((Date.now() - pauseAt) / 1000) + ' s' : ''));
    pauseAt = p ? Date.now() : 0;
    if (p) { if (seg) seg.flush(); $('lvI').style.width = '0'; $('lvTxt').textContent = ''; } // lo grabado hasta acá se transcribe mientras estás en pausa
    if (p) checkpointRecordedAudio('pausa');
    if (mr && mr.state !== 'inactive') { try { p ? mr.pause() : mr.resume(); } catch (e) {} }
    recordingService(true, p);
  }
  $('pause').textContent = p ? 'Reanudar' : 'Pausar'; $('pause').classList.toggle('p', p); $('rec').classList.toggle('paused', p);
  updClock(); if (recEng === 'whisper') { refreshStatus(); updProgress(); }
}
/* Marca de tiempo: se corta el audio en este punto y la marca entra en el texto en su lugar exacto */
function addMark(){
  if (!recording) return;
  const label = fmtClock(elapsedMs());
  if (recEng === 'native') appendMachine('[' + label + ']', '\n\n');
  else {
    if (seg) seg.flush();
    checkpointRecordedAudio('marca');
    const epoch = processingEpoch;
    outstanding++;
    chain = chain.then(() => { if (dead || epoch !== processingEpoch) return; jobs.push({mark: label}); pump(); }).catch(() => {});
  }
  const b = $('mark'); b.textContent = 'Marcado ✓'; clearTimeout(markT); markT = setTimeout(() => b.textContent = 'Marcar', 1200);
}
$('pause').onclick = () => setPaused(!paused);
$('mark').onclick = addMark;
document.addEventListener('keydown', e => {
  if (!recording || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && ((t.matches && t.matches('input,textarea,select')) || t.isContentEditable)) return;
  if (e.key === 'p' || e.key === 'P') { e.preventDefault(); setPaused(!paused); }
  else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); addMark(); }
});
window.addEventListener('beforeunload', e => { if (recording || busy || outstanding > 0 || feeding) { e.preventDefault(); e.returnValue = ''; } });
