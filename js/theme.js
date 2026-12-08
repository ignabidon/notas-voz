/* U5 (18/11/2026) · Apariencia (Clara, Nocturna o Automática). Se aplica ANTES de pintar la página, para que no haya destello claro al abrir
   en nocturno, y se repite en la pantalla de bloqueo y en todas las pantallas (todo sale de las variables de :root). Lee solo el campo «theme»
   de la configuración existente (notasvoz.gamma.cfg.v1, sin cifrar): no contiene datos de pacientes. Ver SEGURIDAD.md, regla 7. */
var dvTheme=(function(){
  var CFG='notasvoz.gamma.cfg.v1',BG={light:'#F7F2EA',dark:'#282229'},mq=null,pref='light';
  try{mq=matchMedia('(prefers-color-scheme: dark)')}catch(e){}
  function resolved(){return pref==='dark'||(pref==='auto'&&!!mq&&mq.matches)?'dark':'light'}
  function paint(){
    var r=resolved(),d=document.documentElement;
    d.dataset.theme=r;d.dataset.themePref=pref;
    var cs=document.querySelector('meta[name="color-scheme"]'),tc=document.querySelector('meta[name="theme-color"]');
    if(cs)cs.setAttribute('content',r);
    if(tc)tc.setAttribute('content',BG[r]);
    return r;
  }
  function set(p){pref=(p==='dark'||p==='auto')?p:'light';return paint()}
  if(mq&&mq.addEventListener)mq.addEventListener('change',function(){if(pref==='auto')paint()});
  try{var c=JSON.parse(localStorage.getItem(CFG)||'{}');set(c&&c.theme)}catch(e){set('light')}
  return {set:set,get:function(){return pref},resolved:resolved};
})();
