// DictaVoz · corrector rioplatense del motor «Al toque» (prototipo B, 27/12/2026). Copia sin cambios de criollo.js.
// Corrector rioplatense del Prototipo B. SPDX-License-Identifier: GPL-3.0-or-later
// El motor oye bien pero escribe en español neutro: «sabes», «fíjate», «puedes».
// Esto lo pasa a como se habla acá: «sabés», «fijate», «podés». Devuelve también lo que
// había escrito el motor, para que cada cambio se pueda ver y deshacer.
(function (raiz) {
  // infinitivo, o infinitivo:raíz de «tú» cuando cambia (pensar → piens-)
  const AR = `hablar llamar mandar dejar pasar mirar sacar comprar preguntar levantar doblar avisar escuchar contar:cuent mostrar:muestr acordar:acuerd sentar:sient quedar fijar llegar pensar:piens necesitar buscar tomar entrar trabajar esperar terminar probar:prueb cerrar:cierr empezar:empiez comenzar:comienz jugar:jueg ayudar cuidar olvidar anotar cambiar usar llevar tirar bajar guardar arreglar agarrar charlar bancar prestar calmar tranquilizar imaginar animar enojar preocupar explicar revisar andar estudiar faltar parar gustar encontrar:encuentr cocinar limpiar lavar pagar gastar viajar manejar caminar cortar tocar apagar cargar grabar transcribir_ recordar:recuerd despertar:despiert acostar:acuest levantar enviar:enví confiar:confí presentar preparar invitar visitar lograr intentar tratar aprovechar disfrutar ganar cantar bailar descansar desayunar almorzar:almuerz cenar firmar borrar copiar pegar marcar señalar contestar conversar comentar relajar soltar:suelt apoyar aguantar aceptar acercar alejar alcanzar cobrar ahorrar alquilar negar:nieg regalar rezar:rez_ comunicar indicar recomendar:recomiend ubicar tapar lograr odiar llorar extrañar notar opinar perdonar disculpar felicitar saludar besar abrazar amar acompañar armar atar averiguar bañar callar calentar:calient castigar chequear cruzar dibujar dudar elevar enfocar enseñar escapar evitar exagerar festejar funcionar girar golpear guiar:guí hinchar identificar informar insultar inventar juntar lastimar mejorar mezclar molestar mudar nadar ocupar pintar pisar plantear practicar quemar quitar respetar respirar retar romper_ saltar separar sumar superar tardar votar`;
  const ER = `querer:quier poder:pued tener:tien saber creer entender:entiend hacer traer leer comer correr perder:pierd volver:vuelv poner conocer aprender ver_ beber responder meter prometer deber mover:muev resolver:resuelv devolver:devuelv ofrecer agradecer parecer merecer crecer vender esconder encender:enciend atender:atiend defender:defiend proponer suponer romper reconocer obedecer`;
  const IR = `venir:vien decir:dic preferir:prefier salir seguir:sigu escribir abrir vivir sentir:sient pedir:pid dormir:duerm subir confundir conseguir:consigu elegir:elig servir:sirv repetir:repit mentir:mient compartir decidir discutir recibir permitir sufrir vestir:vist despedir:despid reunir:reún asistir insistir resistir existir cumplir definir describir dividir corregir:corrig medir:mid perseguir:persigu transcribir`;

  // formas de «tú» que también son sustantivos u otra cosa: solo se tocan si el contexto muestra que es un verbo
  const DUDOSAS = new Set(`cuentas notas preguntas compras llamas entradas tomas pruebas ayudas cargas bajas cocinas cortas tocas charlas copias pasas miras firmas faltas paras tiras guardas ganas escuchas marcas dudas mandas sales debes comes bebes partes señalas esperas buscas llegas cobras gastas presentas visitas armas sumas mudas juntas giras pintas informas crees_ mezclas pegas cenas tapas cruzas saludas quemas practicas quejas separas despiertas atas sueltas`.split(' '));
  const SOLO_VOS = new Set(['sientas']);   // también es de «sentir» («que te sientas cómodo»)
  const ANTES_VERBO = new Set('vos no te me lo le nos si nunca cuando'.split(' '));

  const sinT = s => s.normalize('NFD').replace(/([aeiou])\u0301/g, '$1').normalize('NFC');
  const ACENTO = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
  // pone la tilde en la vocal tónica de la raíz: dej → déj, cambi → cámbi, acuerd → acuérd
  function tildar(r) {
    if (/[áéíóú]/.test(r)) return r;
    let i = r.length - 1;
    if (/[iu]$/.test(r) && /[aeiou].*[iu]$/.test(r)) i--;
    while (i >= 0 && !/[aeiou]/.test(r[i])) i--;
    if (i < 0) return r;
    if (/[iu]/.test(r[i]) && /[aeo]/.test(r[i - 1] || '')) i--;
    return r.slice(0, i) + ACENTO[r[i]] + r.slice(i + 1);
  }

  const PRES = new Map(), CLIT = new Map(), DESNUDO = new Map(), VOS = new Set(), VOSIMP = new Set(), SUBJ = new Set();
  const UNO = ['me', 'te', 'lo', 'la', 'le', 'los', 'las', 'les', 'nos'];
  const DOS = ['me', 'te', 'se', 'nos'].flatMap(a => ['lo', 'la', 'los', 'las'].map(b => a + b));
  function verbo(e, tv, vv, vt) {           // terminación tú, vocal del imperativo de vos, tónica
    if (e.includes('_')) return;
    let [inf, r2] = e.split(':'); const r = inf.slice(0, -2); r2 = r2 || r;
    const tu = r2 + tv + 's', vos = r + vt + 's';
    if (tu !== vos) PRES.set(tu, vos);
    VOS.add(vos);
    const imp = r + vt; VOSIMP.add(imp); DESNUDO.set(r2 + tv, imp);
    for (const c of UNO) { const a = tildar(r2) + tv + c, b = r + vv + c; if (a !== b) CLIT.set(a, b); VOSIMP.add(b); }
    for (const c of DOS) { const a = tildar(r2) + tv + c, b = r + vt + c; if (a !== b) CLIT.set(a, b); VOSIMP.add(b); }
    if (tv === 'a') SUBJ.add(r2.replace(/c$/, 'qu').replace(/g$/, 'gu').replace(/z$/, 'c') + 'e');
  }
  AR.split(' ').forEach(e => verbo(e, 'a', 'a', 'á'));
  ER.split(' ').forEach(e => verbo(e, 'e', 'e', 'é'));
  IR.split(' ').forEach(e => verbo(e, 'e', 'i', 'í'));
  // «podes», «preferis»: voseo al que solo le falta la tilde
  for (const v of [...VOS]) { const u = sinT(v); if (!PRES.has(u) && !DUDOSAS.has(u) && !['partis', 'vas', 'das', 'estas', 'cruces'].includes(u)) PRES.set(u, v); }
  // irregulares que la regla no arma
  for (const k of ['quier', 'pued', 'sab', 'tien', 'vien', 'dic', 'hac', 'pon', 'sal']) DESNUDO.delete(k + 'e');
  Object.entries({ oyes: 'oís', ríes: 'reís' }).forEach(([a, b]) => { PRES.set(a, b); VOS.add(b); });
  Object.entries({
    dime: 'decime', dile: 'decile', diles: 'deciles', dinos: 'decinos', dímelo: 'decímelo', díselo: 'decíselo',
    hazme: 'haceme', hazlo: 'hacelo', hazla: 'hacela', hazle: 'hacele', hazte: 'hacete', házmelo: 'hacémelo',
    ponme: 'poneme', ponte: 'ponete', ponle: 'ponele', ponlo: 'ponelo', ponla: 'ponela', póntelo: 'ponételo',
    tenme: 'teneme', tenle: 'tenele', vete: 'andate', óyeme: 'escuchame'
  }).forEach(([a, b]) => { CLIT.set(a, b); VOSIMP.add(b); });
  const INICIO = { ven: 'vení', haz: 'hacé', pon: 'poné', ten: 'tené' };
  const MULETILLA = { mira: 'mirá', espera: 'esperá', escucha: 'escuchá', toma: 'tomá', perdona: 'perdoná', disculpa: 'disculpá', calla: 'callá' };
  const SIGUE_IMP = new Set('la el los las un una unos unas a al en con por sin tu tus mi mis ese esa eso este esta esto que si todo toda algo bien para derecho primero nada más dos'.split(' '));
  const LUGAR = new Set('a al'.split(' '));

  const limpia = w => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  function vestir(orig, nuevo) {            // conserva signos y mayúsculas de la palabra original
    const m = orig.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    const may = m[2] && m[2][0] !== m[2][0].toLowerCase();
    return m[1] + (may ? nuevo[0].toUpperCase() + nuevo.slice(1) : nuevo) + m[3];
  }
  const cierra = w => /[.?!…]["»)]*$/.test(w), coma = w => /[,;:]$/.test(w);

  // palabras: arreglo de textos con su puntuación. Devuelve [{t, o}] (o: lo que había escrito el motor, si cambió)
  function acriollar(palabras) {
    const out = palabras.map(t => ({ t }));
    let i0 = 0;
    for (let i = 0; i < out.length; i++) if (cierra(out[i].t) || i === out.length - 1) { oracion(out, i0, i + 1); i0 = i + 1; }
    return out;
  }
  function cambiar(p, nuevo, motivo) { if (p.o == null) p.o = p.t; p.t = vestir(p.t, nuevo); p.m = motivo; }
  function oracion(P, a, b) {
    const W = []; for (let i = a; i < b; i++) W.push(limpia(P[i].t));
    if (W.some(w => w === 'tú' || w === 'contigo' || w === 'ti')) return;   // está hablando de tú: no se toca
    const n = W.length; let imp = false, siVos = false;
    for (let k = 0; k < n; k++) {
      const p = P[a + k], w = W[k], ant = W[k - 1] || '';
      let v;
      if (w === 'os' && (k === 0 || VOS.has(W[k + 1]) || PRES.has(W[k + 1]))) { v = 'vos'; cambiar(p, v, 'voseo'); W[k] = v; }
      else if (w === 'eres' && W[k + 1] === 'que') { v = 'querés'; cambiar(p, v, 'voseo'); W[k] = v; }
      else if ((v = CLIT.get(w))) { cambiar(p, v, 'voseo'); W[k] = v; }
      else if ((v = PRES.get(w)) && (SOLO_VOS.has(w) ? ant === 'vos' : !DUDOSAS.has(w) || ANTES_VERBO.has(ant))) { cambiar(p, v, 'voseo'); W[k] = v; }
      if (k === 0 && INICIO[w] && n > 1 && !coma(p.t)) { v = INICIO[w]; cambiar(p, v, 'voseo'); W[k] = v; }
      if (k === 0 && MULETILLA[w] && coma(p.t)) { v = MULETILLA[w]; cambiar(p, v, 'voseo'); W[k] = v; }
      if (k === 0 && w === 'anda' && LUGAR.has(W[1])) { v = 'andá'; cambiar(p, v, 'voseo'); W[k] = v; }
      if (VOSIMP.has(W[k]) && !DESNUDO.has(W[k])) imp = true;
      if (W[0] === 'si' && VOS.has(W[k])) siVos = true;
    }
    // «¿Creés que te mande…?»: con el verbo en subjuntivo, lo que se dijo es «¿Querés que te mande…?»
    if (n > 3 && W[0] === 'creés' && P[a].t[0] === '¿' && W[1] === 'que' && UNO.includes(W[2]) && SUBJ.has(W[3])) { cambiar(P[a], 'querés', 'voseo'); W[0] = 'querés'; }
    // órdenes sin pronombre («sacá», «levantá»): solo si la oración ya muestra que se le está hablando a alguien
    if (!imp && !siVos) return;
    for (let k = 0; k < n; k++) {
      const v = DESNUDO.get(W[k]); if (!v || v === W[k]) continue;
      const tras = k === 0 || coma(P[a + k - 1].t) || W[k - 1] === 'y';
      const sig = W[k + 1] == null || SIGUE_IMP.has(W[k + 1]) || coma(P[a + k].t);
      if (tras && sig && (imp || k > 0)) { cambiar(P[a + k], v, 'voseo'); imp = true; W[k] = v; }
    }
  }

  // ——— Palabras propias: nombres y términos que el motor no conoce («Pinicot» → «Winnicott») ———
  function sonido(s) {                      // cómo suena en rioplatense, para comparar
    return sinT(s.toLowerCase()).replace(/[^a-zñü]/g, '').replace(/ll/g, 'y').replace(/ch/g, 'C').replace(/qu(?=[ei])/g, 'k')
      .replace(/gu(?=[ei])/g, 'g').replace(/g(?=[ei])/g, 'j').replace(/c(?=[ei])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's')
      .replace(/v/g, 'b').replace(/h/g, '').replace(/w/g, 'gu').replace(/x/g, 'ks').replace(/ü/g, 'u').replace(/(.)\1+/g, '$1');
  }
  const CERCA = ['bp', 'dt', 'gk', 'gj', 'sC', 'mn', 'lr', 'ei', 'ou', 'rd', 'yi', 'bg', 'pg', 'pk', 'tk'];
  const par = new Set(CERCA.flatMap(x => [x, x[1] + x[0]]));
  function distancia(a, b) {
    let f = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const g = [i];
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : par.has(a[i - 1] + b[j - 1]) ? 0.6 : 1;
        g[j] = Math.min(f[j - 1] + c, f[j] + 1, g[j - 1] + 1);
      }
      f = g;
    }
    return f[b.length];
  }
  // lexico: Set de palabras comunes (sin tilde) que nunca se reemplazan
  function propias(P, lista, lexico) {
    const L = lista.map(t => t.trim()).filter(t => sonido(t).length >= 4).map(t => ({ t, s: sonido(t), n: t.split(/\s+/).length }));
    if (!L.length) return P;
    const rara = w => w.length > 2 && !/\d/.test(w) && !lexico.has(sinT(w));
    for (let i = 0; i < P.length; i++) {
      const w = limpia(P[i].t); if (!w) continue;
      let mejor = null;
      for (const c of L) for (const len of [1, 2]) {
        if (i + len > P.length) continue;
        const ws = P.slice(i, i + len).map(p => limpia(p.t));
        if (len === 2 && (/[,.;:?!]$/.test(P[i].t) || (c.n === 1 && ws.some(x => x.length < 2)))) continue;
        if (ws.join(' ') === c.t.toLowerCase()) { if (len === 1 && lexico.has(sinT(ws[0]))) continue; mejor = { c, len, d: -1 }; continue; }
        if (len === 2 && c.n === 1 ? !ws.every(rara) : !ws.some(rara)) continue;
        const s = sonido(ws.join('')), d = distancia(s, c.s) / Math.max(s.length, c.s.length);
        if (d <= (c.s.length <= 5 ? 0.2 : 0.3) && (!mejor || d < mejor.d)) mejor = { c, len, d };
      }
      if (!mejor) continue;
      const viejo = P.slice(i, i + mejor.len).map(p => p.o ?? p.t).join(' ');
      const ini = P[i].t.match(/^[^\p{L}\p{N}]*/u)[0], fin = P[i + mejor.len - 1].t.match(/[^\p{L}\p{N}]*$/u)[0];
      const nuevo = ini + mejor.c.t + fin;
      if (nuevo !== P.slice(i, i + mejor.len).map(p => p.t).join(' ')) P.splice(i, mejor.len, { ...P[i], t: nuevo, o: viejo, m: 'propia' });
    }
    return P;
  }
  const API = { acriollar, propias, sonido, sinT, limpia, _: { PRES, CLIT, VOSIMP } };
  if (typeof module !== 'undefined') module.exports = API; else raiz.Criollo = API;
})(typeof self !== 'undefined' ? self : globalThis);
