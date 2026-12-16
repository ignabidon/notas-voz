function initDictaVozRouter(){
  /* Las cuatro pantallas comparten un solo DOM para mantener la grabación activa al cambiar de vista. */
  const validDeltaViews = ['grabacion','transcripcion','anonimizar','ajustes'];
  function chooseDeltaView(view, scrollToTop=true) {
    if (!validDeltaViews.includes(view)) view='grabacion';
    document.body.dataset.view=view;
    if (view==='ajustes') document.getElementById('ajustes').open=true;
    document.querySelectorAll('[data-delta-view]').forEach(link=>{
      if (link.dataset.deltaView===view) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
    if (scrollToTop) window.scrollTo({top:0,behavior:'auto'});
    return view;
  }
  document.querySelectorAll('[data-delta-view]').forEach(link=>{
    link.addEventListener('click',event=>{
      event.preventDefault();
      if (link.dataset.deltaView==='transcripcion' && event.isTrusted) document.getElementById('convBack').click();
      const view=chooseDeltaView(link.dataset.deltaView);
      if (window.location.hash!=='#'+view) history.replaceState(null,'','#'+view);
    });
  });
  function viewFromHash() {
    const hash=window.location.hash.slice(1);
    if (hash==='localPrivacy') {
      chooseDeltaView('ajustes',false);
      if (window.ajShow) window.ajShow('borrar',false);
      document.getElementById('localPrivacy').open=true;
      return;
    }
    chooseDeltaView(hash,false);
  }
  window.addEventListener('hashchange',viewFromHash);
  viewFromHash();
  const nav = globalThis.Capacitor?.Plugins?.DictaVozNavigation;
  if (nav && globalThis.Capacitor.isNativePlatform()) {
    const paintBars = () => nav.appearance({light: document.documentElement.dataset.theme !== 'dark'}).catch(()=>{});
    new MutationObserver(paintBars).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    paintBars();
    const prompt = document.getElementById('exitPrompt');
    let leaving = false;
    window.addEventListener('dictavozBack', () => {
      if (leaving) return;
      const modal = document.querySelector('dialog[open]');
      if (modal) { modal.requestClose?.(); if (!modal.requestClose) modal.close(); return; }
      if (typeof convMenuOpen !== 'undefined' && convMenuOpen) { convCloseMenu(true); return; }
      if (document.getElementById('vaultLock').hidden && document.body.dataset.view === 'ajustes' &&
          window.ajShow && document.getElementById('ajHome').hidden) {
        window.ajShow('home');
        return;
      }
      if (document.getElementById('vaultLock').hidden && document.body.dataset.view !== 'grabacion') {
        chooseDeltaView('grabacion');
        history.replaceState(null,'','#grabacion');
        return;
      }
      prompt.inert = false;
      prompt.showModal();
    });
    prompt.addEventListener('cancel', e => { if (leaving) e.preventDefault(); });
    document.getElementById('exitNo').onclick = () => { if (!leaving) prompt.close(); };
    document.getElementById('exitYes').onclick = async () => {
      if (leaving) return;
      if (vaultBusy() || convSaving || vault.transitioning || androidModelBusy || vaultPrivacyHold) {
        prompt.close();
        alert('Terminá la tarea pendiente o recuperá el borrador antes de salir.');
        return;
      }
      leaving = true;
      try {
        if (vault.state === 'open') {
          vault.exitAfterLock = true;
          await vaultLockNow(false);
        } else {
          if (vault.state === 'off' && !await saveDraft()) { alert('No se pudo guardar el borrador.'); return; }
          await nav.exit();
        }
      } finally {
        vault.exitAfterLock = false;
        leaving = false;
        prompt.close();
      }
    };
  }
  const startAction=document.getElementById('studioDockStart'),startButton=document.getElementById('rec');
  const syncStart=()=>{startAction.disabled=startButton.disabled;};
  new MutationObserver(syncStart).observe(startButton,{attributes:true,attributeFilter:['disabled']});
  syncStart();
  if (window.IntersectionObserver) new IntersectionObserver(entries => {
    document.body.classList.toggle('record-mic-visible', entries[0].isIntersecting && entries[0].intersectionRatio >= .99);
  }, {threshold:[0,.99,1]}).observe(startButton);
  startAction.addEventListener('click',()=>startButton.click());
  /* Atajos entre pantallas (por ejemplo, «Ver audios guardados»): cambian de pantalla y, si corresponde, bajan hasta ese bloque. */
  document.querySelectorAll('[data-go-view]').forEach(link=>{
    link.addEventListener('click',()=>{
      const target=link.dataset.goTarget?document.getElementById(link.dataset.goTarget):null;
      const spaceTarget=link.dataset.goTarget==='e3Space';
      const view=chooseDeltaView(spaceTarget?'ajustes':link.dataset.goView,!target);
      if(spaceTarget && window.ajShow) window.ajShow('espacio',false);
      if (window.location.hash!=='#'+view) history.replaceState(null,'','#'+view);
      if (target) requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
    });
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDictaVozRouter, {once: true});
else initDictaVozRouter();
