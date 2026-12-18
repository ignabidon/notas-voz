/* ====================================================================
   Funciones puras (se prueban aparte, sin navegador)
   ==================================================================== */
/*PURE-START*/
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const TOK = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\p{L}\p{N}]+/gu;
const WORDS = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const isWord = p => /^[\p{L}\p{N}]/u.test(p);
const isUp = s => !!s && s[0] !== s[0].toLowerCase();
const capFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;

function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/* Clave fonética del español rioplatense: v=b, s=z=c(e,i), ll=y, h muda, etc. */
function phon(w) {
  return norm(w).replace(/ch/g, '1').replace(/h/g, '').replace(/qu/g, 'k').replace(/gu(?=[ei])/g, 'G')
    .replace(/g(?=[ei])/g, 'j').replace(/c(?=[ei])/g, 's').replace(/[zc]/g, m => m === 'z' ? 's' : 'k')
    .replace(/G/g, 'g').replace(/ll/g, 'y').replace(/v/g, 'b').replace(/w/g, 'u').replace(/x/g, 'ks')
    .replace(/(.)\1+/g, '$1');
}

/* Diccionario: "dice => pone" (reglas) y palabras sueltas (nombres propios).
   Se guarda como un único texto (así viaja igual en las copias). Tres marcas dentro de ese texto:
   · «# Aprendido de tus correcciones»: bloque de versiones anteriores, que aprendían sin preguntar. Sus reglas
     no se borran, pero las que cambian letras o tildes quedan «por revisar» y no se aplican solas.
   · «# Correcciones que confirmaste»: lo que Ignacio aceptó de forma explícita.
   · «#off dice => pone»: regla desactivada (una versión anterior la lee como comentario y tampoco la aplica). */
const LEARN_HEADER = '# Aprendido de tus correcciones';
const OK_HEADER = '# Correcciones que confirmaste';
const OFF = '#off ';
const ruleKey = a => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ');

/* Qué cambia una regla: solo la forma (espacios, guiones, mayúsculas), solo tildes, o las palabras. La ñ cuenta como letra. */
function ruleKind(a, b) {
  const form = x => String(x).normalize('NFC').toLowerCase().replace(/[\s-‐‑]+/g, '');
  const bare = x => form(x).normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').normalize('NFC');
  if (!String(b || '').trim()) return 'contenido';
  if (form(a) === form(b)) return 'forma';
  return bare(a) === bare(b) ? 'tilde' : 'contenido';
}
/* Todas las reglas escritas, con su línea, estado ('activa', 'desactivada', 'revisar') y origen. */
function dictEntries(src) {
  const out = []; let section = 'otra';
  String(src || '').split('\n').forEach((raw, index) => {
    let line = raw.trim();
    if (!line) { section = 'otra'; return; }
    if (line === LEARN_HEADER) { section = 'aprendida'; return; }
    if (line === OK_HEADER) { section = 'confirmada'; return; }
    const off = line.startsWith(OFF);
    if (off) line = line.slice(OFF.length).trim();
    else if (line[0] === '#') { section = 'otra'; return; }
    const i = line.indexOf('=>');
    if (i <= 0) return;
    const a = line.slice(0, i).trim(), b = line.slice(i + 2).trim(), kind = ruleKind(a, b);
    if (!(a.match(WORDS) || []).length) return;
    const state = off ? 'desactivada' : (section === 'aprendida' && kind !== 'forma') ? 'revisar' : 'activa';
    out.push({index, a, b, kind, state, section});
  });
  return out;
}
/* Funciones de edición: reciben el texto del diccionario y devuelven el nuevo. Ninguna borra reglas que no se le pidan. */
function dictRemove(src, index) {
  return String(src || '').split('\n').filter((_, i) => i !== index).join('\n');
}
function dictDisable(src, index) {
  const lines = String(src || '').split('\n');
  if (dictEntries(src).some(e => e.index === index && e.state !== 'desactivada')) lines[index] = OFF + lines[index].trim();
  return lines.join('\n');
}
/* Regla aceptada de forma explícita: reemplaza cualquier otra con el mismo «dice» y queda en el bloque confirmado. */
function dictConfirm(src, a, b) {
  const gone = new Set(dictEntries(src).filter(e => ruleKey(e.a) === ruleKey(a)).map(e => e.index));
  const lines = String(src || '').split('\n').filter((_, i) => !gone.has(i));
  let at = lines.findIndex(l => l.trim() === OK_HEADER);
  if (at < 0) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (lines.length) lines.push('');
    at = lines.push(OK_HEADER) - 1;
  }
  let end = at + 1;
  while (end < lines.length && lines[end].trim() && (lines[end].trim().startsWith(OFF) || lines[end].trim()[0] !== '#')) end++;
  lines.splice(end, 0, String(a).trim() + ' => ' + String(b).trim());
  return lines.join('\n').replace(/\n*$/, '\n');
}
function parseDict(src) {
  const rules = [], V = [];
  dictEntries(src).forEach(e => {
    if (e.state === 'activa') rules.push({a: e.a, w: (e.a.match(WORDS) || []).map(x => x.toLowerCase()), b: e.b});
  });
  String(src || '').split(/\n/).forEach(line => {
    line = line.trim();
    if (!line || line[0] === '#' || line.indexOf('=>') > 0) return;
    line.split(',').map(s => s.trim()).filter(t => t && !/\s/.test(t)).forEach(t => V.push({t, l: t.toLowerCase(), k: phon(t)}));
  });
  rules.sort((x, y) => y.w.length - x.w.length);
  return {rules, V};
}
/* Palabra propia parecida a `v`. «safe» solo si es un nombre propio (con mayúscula en los dos lados) que suena
   exactamente igual: Winicot → Winnicott. «cesión» y «sesión» suenan igual pero son palabras distintas: nunca solas. */
function nearTerm(v, D) {
  if (v.length < 5) return null;
  const k = phon(v); let best = null, bd = 9;
  for (const t of D.V) {
    if (t.k.length < 4 || Math.abs(t.k.length - k.length) > 2) continue;
    const d = lev(k, t.k), th = t.k.length >= 8 ? 2 : 1;
    if (d <= th && d < bd) { best = t; bd = d; }
  }
  return best ? {t: best.t, safe: bd === 0 && isUp(best.t) && isUp(v)} : null;
}
/* Parecidos que NO se cambian solos, para preguntarle a la persona. */
function dictDoubts(text, D) {
  const out = [], seen = new Set();
  if (!D || !D.V.length) return out;
  for (const v of String(text || '').match(WORDS) || []) {
    if (seen.has(v) || D.V.some(t => t.l === v.toLowerCase())) continue;
    seen.add(v);
    const n = nearTerm(v, D);
    if (n && !n.safe) out.push({from: v, to: isUp(v) && !isUp(n.t) ? capFirst(n.t) : n.t});
    if (out.length >= 8) break;
  }
  return out;
}
function applyDict(text, D) {
  if (!D || !text || (!D.rules.length && !D.V.length)) return text;
  const parts = text.match(TOK) || [];
  const low = parts.map(p => isWord(p) ? p.toLowerCase() : null);
  const res = []; let i = 0, del = false;
  while (i < parts.length) {
    let hit = null;
    if (low[i] !== null) {
      for (const r of D.rules) {
        const k = r.w.length; let ok = true;
        for (let j = 0; j < k && ok; j++) {
          const p = i + 2 * j;
          if (low[p] !== r.w[j]) ok = false;
          else if (j < k - 1 && !/^\s+$/.test(parts[p + 1] || '')) ok = false;
        }
        if (ok) { hit = r; break; }
      }
    }
    if (hit) {
      const b = hit.b && isUp(parts[i]) && !isUp(hit.b) ? capFirst(hit.b) : hit.b;
      if (b) res.push({v: b, w: true, f: true}); else del = true;
      i += 2 * hit.w.length - 1;
    } else { res.push({v: parts[i], w: low[i] !== null, f: false}); i++; }
  }
  if (D.V.length) res.forEach(x => {
    if (!x.w || x.f) return;
    const v = x.v, l = v.toLowerCase();
    const ex = D.V.find(t => t.l === l);
    if (ex) { if (v !== ex.t && !(isUp(v) && !isUp(ex.t))) x.v = ex.t; return; }
    const n = nearTerm(v, D);
    if (n && n.safe) x.v = n.t;
  });
  let out = res.map(x => x.v).join('');
  if (del) out = out.replace(/ {2,}/g, ' ');
  return out;
}

/* Frases fantasma que Whisper inventa con silencio o ruido */
const HALL = /^(?:¡?gracias por (?:ver|vernos|su atenci[oó]n)[^.]*\.?|subt[ií]tulos?[^.]*\.?|suscr[ií]bete[^.]*\.?|¡?hasta la pr[oó]xima[^.]*\.?|amara\.org[^.]*)$/i;
function cleanText(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  return HALL.test(t) ? '' : t;
}

/* Aprender de lo que corregiste: compara el texto de la máquina con el tuyo.
   Solo propone cambios en minúsculas (así nunca sugiere nombres propios). */
function suggest(base, edited, known) {
  const A = base.match(WORDS) || [], B = edited.match(WORDS) || [];
  if (!A.length || !B.length || A.length * B.length > 4e6) return [];
  const al = A.map(w => w.toLowerCase()), bl = B.map(w => w.toLowerCase());
  const n = A.length, m = B.length, W = m + 1, L = new Uint16Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i * W + j] = al[i] === bl[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const hunks = []; let i = 0, j = 0, rem = [], add = [], pi = -1;
  const flush = (nextWord, nextOrig) => {
    if (rem.length && add.length) hunks.push({rem, add, prev: pi >= 0 ? al[pi] : null, prevOrig: pi >= 0 ? A[pi] : null, next: nextWord, nextOrig});
    rem = []; add = [];
  };
  while (i < n || j < m) {
    if (i < n && j < m && al[i] === bl[j]) { flush(al[i], A[i]); pi = i; i++; j++; }
    else if (i < n && (j >= m || L[(i + 1) * W + j] >= L[i * W + j + 1])) rem.push(A[i++]);
    else add.push(B[j++]);
  }
  flush(null, null);
  const seen = new Set(known || []), out = [], safeCtx = w => !!w && !/\p{Lu}|\p{N}/u.test(w);
  for (const h of hunks) {
    if (h.rem.length > 3 || h.add.length > 3) continue;
    const bad = h.rem.concat(h.add).some(t => /\p{Lu}|\p{N}/u.test(t));
    if (bad) continue;
    const ctxP = safeCtx(h.prevOrig) ? [h.prev] : [], ctxN = !ctxP.length && safeCtx(h.nextOrig) ? [h.next] : [];
    const a = ctxP.concat(h.rem.map(t => t.toLowerCase()), ctxN).join(' ');
    const b = ctxP.concat(h.add.map(t => t.toLowerCase()), ctxN).join(' ');
    if (a === b || seen.has(a)) continue;
    seen.add(a); out.push({a, b, rem: h.rem.map(t => t.toLowerCase()), add: h.add.map(t => t.toLowerCase()), prev: ctxP[0] || null, hasCtx: ctxP.length + ctxN.length > 0});
    if (out.length >= 8) break;
  }
  return out;
}

/* Propuestas de reglas a partir de tus correcciones (nada se guarda sin confirmación).
   Solo se propone lo que parece un error de transcripción: palabras que suenan parecido o se escriben parecido
   (contra transferencia → contratransferencia, tenes → tenés). Las reescrituras de contenido, las palabras
   cortas que cambian de sentido (el → la) y todo lo que tenga mayúsculas o cifras no se proponen
   (así no se guardan nombres de personas). Devuelve [{a, b}] listos para el diccionario. */
function learnable(rem, add) {
  const x = phon(rem.join('')), y = phon(add.join(''));
  if (!x || !y) return false;
  if (x === y) return true;
  const long = Math.max(x.length, y.length);
  if (long < 5) return false;
  return lev(x, y) <= Math.max(1, Math.floor(long * 0.34));
}
/* Recorta dos textos a la zona que cambió (más unas palabras de contexto), para poder comparar notas largas. */
function changedWindow(a, b, pad) {
  pad = pad || 80;
  const m = Math.min(a.length, b.length);
  let p = 0; while (p < m && a[p] === b[p]) p++;
  let q = 0; while (q < m - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
  let s = Math.max(0, p - pad); while (s > 0 && !/\s/.test(a[s - 1])) s--;
  let e = a.length - q + Math.min(q, pad); while (e < a.length && !/\s/.test(a[e])) e++;
  return {a: a.slice(s, e), b: b.slice(s, b.length - (a.length - e))};
}
function autoLearn(base, edited, known) {
  const have = new Set(known || []), out = [], w = changedWindow(base, edited);
  for (const s of suggest(w.a, w.b, known)) {
    if (!learnable(s.rem, s.add)) continue;
    // Una frase partida que se une en una palabra es un error típico de Whisper: la regla no necesita contexto.
    const joined = s.rem.length > 1 && phon(s.rem.join('')) === phon(s.add.join(''));
    if (!joined && !s.hasCtx) continue;
    const a = joined ? s.rem.join(' ') : s.a, b = joined ? s.add.join(' ') : s.b;
    if (have.has(a) || have.has(s.rem.join(' '))) continue;
    have.add(a); out.push({a, b});
  }
  return out;
}

/* Nivelador previo a la detección de voz: si la voz llega muy baja, la sube antes de decidir qué es silencio
   (el umbral de voz tiene un tope fijo y con voz floja descartaba sílabas reales).
   Referencia: nivel que superan el 15 % de los bloques de los últimos 8 s. Solo sube (hasta ×6) y no toca
   lo que parece ruido de fondo (referencia < 0,012). Sube despacio y baja rápido para no saturar.
   Modifica el bloque recibido; devuelve la ganancia aplicada. stats() informa la ganancia máxima usada. */
function makeLeveler(rate) {
  const keep = Math.max(10, Math.round(8 / (4096 / rate))), ring = [];
  let gain = 1, top = 1;
  return {
    apply(b) {
      let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i];
      ring.push(Math.sqrt(s / b.length)); if (ring.length > keep) ring.shift();
      let want = 1;
      if (ring.length >= 10) {
        const sorted = ring.slice().sort((x, y) => x - y);
        const ref = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.85))];
        if (ref >= 0.012) want = Math.min(6, Math.max(1, 0.1 / ref));
      }
      gain += (want - gain) * (want > gain ? 0.1 : 0.4);
      if (gain > top) top = gain;
      if (gain > 1.02) for (let i = 0; i < b.length; i++) { const v = b[i] * gain; b[i] = v > 0.99 ? 0.99 : v < -0.99 ? -0.99 : v; }
      return gain;
    },
    stats() { return {max: top}; }
  };
}

/* Corta la grabación en partes de hasta ~29 s, en las pausas, y comprime los silencios largos.
   Whisper procesa siempre una ventana de 30 s: cuanta más voz entra en cada ventana, menos tarda. */
function makeSegmenter(rate, emit, o) {
  o = o || {};
  const d = 4096 / rate;
  const minEff = Math.round((o.minSec || 20) / d), maxEff = Math.round((o.maxSec || 29) / d);
  const earlyMin = Math.ceil(8 / d), longPause = Math.ceil(2 / d);
  const cap = Math.round((o.capSil || 0.8) / d), look = Math.round(2.5 / d), keepN = Math.ceil(0.25 / d), floorN = Math.round(8 / d);
  let seg = [], silRun = 0, drop = 0, thrLo = Infinity, thrHi = 0; const ring = [];
  const rms = b => { let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i]; return Math.sqrt(s / b.length); };
  /* Además de las partes de audio, entrega un resumen (info) para los diagnósticos:
     por qué se cortó, cuánta voz había, volumen máximo y ruido de fondo. No contiene audio ni texto. */
  function out(n, why) {
    const a = seg.slice(0, n); seg = seg.slice(n);
    if (!a.length) return;
    const voiced = a.reduce((c, x) => c + (x.s ? 0 : 1), 0);
    const info = {why, blocks: a.length, sec: a.length * d, voiceSec: voiced * d,
      maxRms: a.reduce((m, x) => Math.max(m, x.r), 0), noise: ring.length ? Math.min.apply(null, ring) : 0,
      dropSec: drop * d, thrMin: thrLo === Infinity ? 0 : thrLo, thrMax: thrHi};
    drop = 0; thrLo = Infinity; thrHi = 0;
    if (voiced >= keepN) emit(a.map(x => x.d), info);
    else if (o.onSkip) o.onSkip(info);
  }
  return {
    push(b) {
      const r = rms(b); ring.push(r); if (ring.length > floorN) ring.shift();
      const thr = Math.min(0.015, Math.max(0.004, 2.5 * Math.min.apply(null, ring)));
      const s = r < thr;
      if (thr < thrLo) thrLo = thr;
      if (thr > thrHi) thrHi = thr;
      silRun = s ? silRun + 1 : 0;
      /* En vivo, un tramo de 8 s o más se adelanta tras 2 s de pausa solo si Whisper está libre
         (o.idle): así aprovecha tiempo ocioso sin sumar fragmentos a una cola atrasada. */
      if (s && silRun > cap) { drop++; if (seg.length >= minEff || (o.live && seg.length >= earlyMin && silRun >= longPause && (!o.idle || o.idle()))) out(seg.length, 'silencio'); return; }
      seg.push({d: b, r, s});
      if (seg.length >= maxEff) {
        let k = seg.length - 1, best = Infinity;
        for (let i = Math.max(0, seg.length - look); i < seg.length; i++) if (seg[i].r < best) { best = seg[i].r; k = i; }
        out(k + 1, 'limite');
      }
    },
    flush() { out(seg.length, 'manual'); }
  };
}

/* Sube el volumen de un audio flojo antes de transcribirlo (Whisper rinde peor con voz muy baja).
   Referencia: el valor por debajo del cual está el 99 % de las muestras (no el pico, que puede ser un golpe).
   Solo sube: máximo ×8, y no toca el silencio (referencia < 0,01) ni el audio que ya tiene buen nivel.
   Modifica el arreglo recibido y devuelve la ganancia aplicada (1 = sin cambios). */
function boostQuiet(a) {
  const n = a ? a.length : 0;
  if (n < 1600) return 1;
  const bins = new Uint32Array(1001);
  for (let i = 0; i < n; i++) { const v = Math.abs(a[i]); bins[v >= 1 ? 1000 : Math.floor(v * 1000)]++; }
  const want = Math.ceil(n * 0.99);
  let acc = 0, ref = 0;
  for (let b = 0; b <= 1000; b++) { acc += bins[b]; if (acc >= want) { ref = (b + 1) / 1000; break; } }
  if (ref < 0.01) return 1;
  const gain = Math.min(8, 0.3 / ref);
  if (gain < 1.25) return 1;
  for (let i = 0; i < n; i++) { const v = a[i] * gain; a[i] = v > 0.99 ? 0.99 : v < -0.99 ? -0.99 : v; }
  return gain;
}

/* Describe un texto transcripto sin guardar su contenido: cantidad de palabras y cifras,
   la repetición más larga de una misma palabra y si parece un «bucle» de Whisper o casi solo números. */
function analyzeText(t) {
  const tok = String(t || '').toLowerCase().split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  const n = tok.length;
  let digits = 0, numTokens = 0, run = 1, maxRepeat = n ? 1 : 0;
  tok.forEach((w, i) => {
    const dg = (w.match(/\d/g) || []).length; digits += dg; if (dg) numTokens++;
    if (i && w === tok[i - 1]) { run++; if (run > maxRepeat) maxRepeat = run; } else run = 1;
  });
  const distinct = new Set(tok).size;
  return {words: n, digits, numTokens, maxRepeat, distinct,
    loop: maxRepeat >= 4 || (n >= 8 && distinct / n < 0.35),
    mostlyNumbers: n >= 3 && numTokens / n >= 0.5};
}
/* ---- Anonimización por listas ----
   NAMES_OK: nombres y apellidos comunes que no son palabras corrientes: se ocultan en cualquier posición.
   NAMES_AMB: nombres que también son palabras (Rosa, Luz, Sol…): solo con mayúscula y en medio de la oración;
   al empezar una oración quedan como "sospechosos" para que los revises. */
const mkSet = s => new Set(s.split(/\s+/).filter(Boolean).map(norm));
const NAMES_OK = mkSet(`
maria ana anna laura marta carmen lucia sofia camila valentina martina julieta florencia agustina micaela carolina natalia veronica monica patricia adriana alicia beatriz cecilia gabriela graciela silvia liliana susana teresa ramona olga hilda irene lidia berta josefa juana julia marcela elena paula lorena brenda daiana yamila selene karina cristina andrea sandra romina emilia catalina isabella delfina renata bianca lara ema eva elsa nora mabel noelia melisa mariana antonella ailen aylen anahi araceli ariana carla claudia daniela ines ivana jimena jessica johana leonor luciana lourdes magdalena malena miriam nadia nancy nelida nelly noemi paola pamela rebeca rosana roxana ruth sabrina sara silvana stella tamara tatiana valeria vanesa viviana ximena yanina zulma analia cintia constanza eugenia evelyn fabiana fernanda giselle gisela griselda lilian luisa maite marisa marisol maribel mirta ofelia oriana priscila rafaela sonia tomasa ursula rita alejandra
jose juan luis carlos jorge pedro pablo miguel manuel mario ricardo roberto alberto eduardo daniel fernando javier sergio diego gustavo ruben hector oscar raul walter marcelo matias nicolas agustin joaquin tomas mateo benjamin bruno valentin facundo lucas santiago martin gonzalo ramiro lautaro thiago dante hugo ariel andres alejandro adrian alan alexis antonio armando augusto cesar cristian damian dario emanuel emilio enrique ernesto esteban ezequiel fabian federico felipe francisco gabriel gaston german guillermo horacio ignacio ivan jeremias joel julian kevin leandro leonardo lisandro luciano mauricio maximiliano nahuel nelson norberto octavio omar patricio rafael ramon renzo rodolfo rodrigo samuel santino sebastian simon teodoro tobias vicente victor waldo abel adolfo alfredo anibal braian brian bryan christian cristobal dylan elias esequiel fausto fidel florencio genaro gerardo gregorio ismael isaac jonatan jonathan jesus lazaro lorenzo lucio matheo maxi nestor nicanor orlando osvaldo pascual rolando saul severo silvio ulises felix
pepe nacho mati fede facu santi paco lalo beto toto tito juancito pedrito nico cami agus juampi luli mili valen maru caro vero gaby seba guille manu tobi tomy bauti benja joaco lauty tincho romi tami euge rochi belu vicky cande pili pau
gonzalez rodriguez fernandez lopez martinez perez gomez sanchez diaz romero alvarez ramirez benitez acosta medina herrera suarez aguirre gimenez gutierrez pereyra pereira molina castro ortiz silva nunez juarez cabrera dominguez munoz alonso navarro vazquez peralta sosa ledesma ibarra vargas roldan cardozo maidana godoy rivero montenegro sandoval quiroga villalba figueroa carrizo cardenas miranda pacheco duarte bustos arias ojeda ferreyra ferreira garcia ponce coria leiva mansilla olivera palacios sanabria tapia toledo valdez valdes varela velazquez vidal villarreal zapata zarate zalazar aranda avila baez barrera bianchi chavez contreras escobar galvan gallardo gauna guzman heredia hernandez lezcano maldonado marquez montiel nieva ocampo orellana pavon quinteros rinaldi rivas rossi russo saavedra soto trejo ugarte urquiza vallejos vilchez yanez ybarra zamora zelaya ferrari esposito colombo ricci conti greco
`);
const NAMES_AMB = mkSet(`
rosa luz paz sol victoria pilar angel amparo consuelo dolores mercedes soledad esperanza gloria salvador santos cruz rocio estrella milagros belen nieves mora alma estela norma nina mia morena franco marcos rosario candela celeste violeta margarita paloma aurora jazmin flor perla ambar iris guadalupe trinidad leon bautista marina lila vera clara diana pia luna blanco castillo bravo correa rios morales moreno ramos vega
campos salas salinas paredes reyes fuentes pinto arce cejas mendoza torres romano jara lagos mercado coronel marino robles oliva lucero barrios rojas
`);
/* Palabras muy comunes al empezar una oración: no se muestran como "sospechosas" */
const COMMON_START = mkSet(`
el la los las un una unos unas y o u e pero porque entonces despues antes ayer hoy manana ahora bueno bien si no yo tu vos el ella nosotros ustedes ellos ellas mi mis tu tus su sus este esta estos estas ese esa esos esas eso esto aquel aquella cuando donde como que quien cual cuanto cuantos tambien tampoco ademas igual mientras aunque luego primero segundo tercero finalmente por para con sin sobre entre hasta desde hacia segun durante todo todos todas nada algo alguien nadie cada otro otra otros otras mas menos muy mucho muchos mucha muchas poco pocos tan tanto asi aca alla aqui ahi claro obvio capaz tal quizas en de a al del ya todavia siempre nunca hay habia tengo tiene tienen tenia estaba estaban esta estan es son era eran fue fueron soy somos ser estar hacer hace hizo dice dijo digo decir quiere queria puede podia vamos va voy ve vi veo mira fijate sabes sabe creo pienso siento paso lo le les me te se nos ningun ninguna ninguno persona dentro fuera arriba abajo lunes martes miercoles jueves viernes sabado domingo
`);
const maxPersona = t => (String(t || '').match(/\[Persona (\d+)\]/g) || []).reduce((m, s) => Math.max(m, +s.match(/\d+/)[0]), 0);
/* Estado de una pasada: reglas de la tabla, palabras a ocultar/respetar, numeración de [Persona N] */
function mkAnon(o){
  const S = Object.assign({rules: [], hide: new Set(), keep: new Set(), ids: new Map(), np: {n: 0}, rulesOnly: false, found: [], sus: new Set(), stat: {t: 0}}, o);
  /* Misma persona: frase igual, o primer nombre solo si no es ambiguo ("José Pérez" -> "José").
     Dos nombres completos con igual primer nombre ("María López" y "María González") o "María" y "María José" son personas distintas. */
  S.person = text => {
    const toks = text.split(/\s+/).filter(Boolean).map(norm), key = toks.join(' '), f = 'f:' + toks[0];
    let id = S.ids.get(key);
    if (!id && toks.length === 1) {
      const alias = S.ids.get(f);
      if (alias && alias !== '__ambiguous__') id = alias;
    }
    if (!id) id = '[Persona ' + (++S.np.n) + ']';
    if (!S.ids.has(key)) S.ids.set(key, id);
    if (!S.ids.has(f)) S.ids.set(f, id);
    else if (S.ids.get(f) !== id) S.ids.set(f, '__ambiguous__');
    return id;
  };
  return S;
}
/* Reemplaza: 1) personas de la tabla (con código), 2) nombres comunes (como [Persona N]) */
function anonNames(text, S){
  const parts = String(text || '').match(TOK) || [], n = parts.length;
  const isW = parts.map(isWord), nw = parts.map((p, i) => isW[i] ? norm(p) : null);
  const mid = i => { for (let j = i - 1; j >= 0; j--) { if (isW[j]) return true; if (/[.!?\n¿¡:]/.test(parts[j])) return false; } return false; };
  const sp = i => i >= 0 && i < n && /^[ \t]+$/.test(parts[i]);
  const rule = i => {
    for (const r of S.rules) {
      const k = r.w.length; let ok = true;
      for (let j = 0; j < k && ok; j++) {
        const p = i + 2 * j;
        if (p >= n || !isW[p] || (j < k - 1 && !sp(p + 1))) { ok = false; break; }
        if (nw[p] !== r.w[j] && !(k === 1 && r.k && nw[p].length >= 4 && phon(parts[p]) === r.k)) ok = false;
      }
      if (ok) return r;
    }
    return null;
  };
  const kind = i => {
    const w = nw[i]; if (w === null) return null;
    if (S.hide.has(w)) return 'name';
    if (S.rulesOnly || S.keep.has(w)) return null;
    if (NAMES_OK.has(w)) return 'name';
    if (NAMES_AMB.has(w) && isUp(parts[i])) { if (mid(i)) return 'name'; S.sus.add(parts[i]); return 'sus'; }
    return null;
  };
  /* palabra con mayúscula que no es de ninguna lista: se suma a un nombre vecino (Sofronio López, José Quevedo) */
  const cap = j => !S.rulesOnly && isUp(parts[j]) && parts[j].length >= 3 && !S.keep.has(nw[j]) && !COMMON_START.has(nw[j]);
  const NAME_LINK = new Set(['de','del','la','los','las','di','da','van','von','san','santa']);
  const isNameTok = j => j < n && isW[j] && !rule(j) && (kind(j) === 'name' || cap(j));
  const nextPart = last => {
    if (last + 2 < n && sp(last + 1) && isNameTok(last + 2)) return last + 2;
    if (last + 4 < n && sp(last + 1) && isW[last + 2] && NAME_LINK.has(nw[last + 2]) && sp(last + 3) && isNameTok(last + 4)) return last + 4;
    if (last + 6 < n && sp(last + 1) && isW[last + 2] && nw[last + 2] === 'de' && sp(last + 3) && isW[last + 4] && (nw[last + 4] === 'la' || nw[last + 4] === 'los' || nw[last + 4] === 'las') && sp(last + 5) && isNameTok(last + 6)) return last + 6;
    return -1;
  };
  const out = []; let i = 0;
  while (i < n) {
    if (!isW[i]) { out.push(parts[i]); i++; continue; }
    const r = rule(i);
    if (r) { // persona de la tabla o frase de ocultar; si es de la tabla y le sigue un apellido, se absorbe
      let last = i + 2 * (r.w.length - 1);
      if (r.out) {
        let nxt; while ((nxt = nextPart(last)) > 0) last = nxt;
        if (S.trackRules) S.found.push(parts.slice(i, last + 1).join(''));
        out.push(r.out); S.stat.t++;
      } else {
        const phrase = parts.slice(i, last + 1).join('');
        S.found.push(phrase); out.push(S.person(phrase));
      }
      i = last + 1; continue;
    }
    if (kind(i) === 'name' || (cap(i) && mid(i) && sp(i + 1) && isW[i + 2] && !rule(i + 2) && kind(i + 2) === 'name')) {
      let last = i;
      let nxt; while ((nxt = nextPart(last)) > 0) last = nxt;
      const phrase = parts.slice(i, last + 1).join('');
      S.found.push(phrase); out.push(S.person(phrase)); i = last + 1; continue;
    }
    out.push(parts[i]); i++;
  }
  return out.join('');
}
/* Palabras con mayúscula al empezar una oración que no están en ninguna lista ni aparecen en minúscula: pueden ser nombres */
function sentenceStarters(text, S){
  const parts = String(text || '').match(TOK) || [], low = new Set();
  parts.forEach(p => { if (isWord(p) && !isUp(p)) low.add(norm(p)); });
  const res = [], seen = new Set();
  parts.forEach((p, i) => {
    if (!isWord(p) || !isUp(p) || p.length < 3 || /^\p{N}/u.test(p)) return;
    if (i > 0 && /\[$/.test(parts[i - 1])) return;
    for (let j = i - 1; j >= 0; j--) { if (isWord(parts[j])) return; if (/[.!?\n¿¡:]/.test(parts[j])) break; }
    const w = norm(p);
    if (/(ó|aron|ieron|ando|iendo|mente)$/i.test(p)) return; // verbos y adverbios, no nombres
    if (seen.has(w) || low.has(w) || S.keep.has(w) || COMMON_START.has(w)) return;
    seen.add(w); res.push(p);
  });
  return res;
}
/* Teléfonos, DNI y secuencias numéricas (dígitos con espacios/guiones/puntos/comas y números hablados en español) */
const ANON_DIGIT_SEQ = /\+?(?:\(\d{1,5}\)[ \t.-]*)?\d(?:[ \t().-]|,[ \t]*|\.[ \t]*(?=\d)|\d){4,}\d/g;
const ANON_NUM_WORDS = new Set([
  'cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve',
  'diez','once','doce','trece','catorce','quince','dieciseis','diecisiete','dieciocho','diecinueve',
  'veinte','veintiuno','veintidos','veintitres','veinticuatro','veinticinco','veintiseis','veintisiete','veintiocho','veintinueve',
  'treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa',
  'cien','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos','mil','millon','millones'
]);
const ANON_NUM_CUES = new Set(['telefono','tel','celular','cel','whatsapp','dni','documento','cuil','cuit','cbu','numero','nro','fijo','movil']);
function anonMaskSpokenNumbers(text, onHit){
  const parts = String(text || '').match(TOK) || [], n = parts.length;
  const isNumTok = p => /^\d+$/.test(p) || ANON_NUM_WORDS.has(norm(p));
  const isSep = p => /^[ \t,.-]+$/.test(p) && !/\n/.test(p);
  const inBracket = idx => {
    const before = parts.slice(0, idx).join('');
    return before.lastIndexOf('[') > before.lastIndexOf(']');
  };
  const hasCueBefore = idx => {
    let words = 0;
    for (let j = idx - 1; j >= 0 && words < 5; j--) {
      if (/[.!?\n¿¡]/.test(parts[j])) break;
      if (/^[\p{L}\p{N}]+$/u.test(parts[j])) {
        words++;
        if (ANON_NUM_CUES.has(norm(parts[j]))) return true;
      }
    }
    return false;
  };
  const out = []; let i = 0;
  while (i < n) {
    if (isNumTok(parts[i]) && !inBracket(i)) {
      let last = i, valCount = 0, digitCount = 0;
      const addTok = p => {
        if (/^\d+$/.test(p)) { digitCount += p.length; valCount++; }
        else { const w = norm(p); if (w !== 'mil' && w !== 'millon' && w !== 'millones') valCount++; }
      };
      addTok(parts[i]);
      let k = i;
      while (k + 1 < n) {
        if (k + 2 < n && isSep(parts[k + 1]) && isNumTok(parts[k + 2]) && !inBracket(k + 2)) {
          k += 2; last = k; addTok(parts[k]); continue;
        }
        if (k + 4 < n && /^[ \t]+$/.test(parts[k + 1]) && norm(parts[k + 2]) === 'y' && /^[ \t]+$/.test(parts[k + 3]) && isNumTok(parts[k + 4]) && !inBracket(k + 4)) {
          k += 4; last = k; addTok(parts[k]); continue;
        }
        break;
      }
      const phrase = parts.slice(i, last + 1).join('');
      if (valCount >= 4 || digitCount >= 6 || (valCount >= 3 && hasCueBefore(i))) {
        if (onHit) onHit(phrase);
        out.push('[número]'); i = last + 1; continue;
      }
    }
    out.push(parts[i]); i++;
  }
  return out.join('');
}
function anonMaskNumbers(text, onHit){
  let s = String(text || '');
  s = s.replace(ANON_DIGIT_SEQ, (m, off, str) => {
    const before = str.slice(0, off);
    if (before.lastIndexOf('[') > before.lastIndexOf(']')) return m;
    if ((m.match(/\d/g) || []).length < 6) return m;
    if (onHit) onHit(m);
    return '[número]';
  });
  return anonMaskSpokenNumbers(s, onHit);
}
function anonFindNumbers(text){
  const hits = [];
  anonMaskNumbers(text, h => hits.push(h));
  return hits;
}
/* Correos electrónicos (escritos y dictados por voz con «arroba … punto …») */
const ANON_EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const ANON_SPOKEN_EMAIL_RE = /\b[\p{L}\p{N}._-]{2,40}[ \t]+arroba[ \t]+[\p{L}\p{N}-]{2,30}(?:[ \t]+punto[ \t]+[a-z]{2,10})+\b/giu;
function anonMaskEmails(text, onHit){
  const mask = (s, re) => s.replace(re, (m, off, str) => {
    const before = str.slice(0, off);
    if (before.lastIndexOf('[') > before.lastIndexOf(']')) return m;
    if (onHit) onHit(m);
    return '[correo]';
  });
  return mask(mask(String(text || ''), ANON_EMAIL_RE), ANON_SPOKEN_EMAIL_RE);
}
function anonFindEmails(text){
  const hits = [];
  anonMaskEmails(text, h => hits.push(h));
  return hits;
}
/* Fechas numéricas (dd/mm/aaaa) y en texto hablado («15 de marzo de 1994», «3 de abril») */
const ANON_SLASH_DATE_RE = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;
const ANON_SPOKEN_DATE_RE = /\b\d{1,2}[ \t]+de[ \t]+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:[ \t]+(?:de|del)[ \t]+\d{2,4})?\b/gi;
function anonMaskDates(text, onHit){
  const mask = (s, re) => s.replace(re, (m, off, str) => {
    const before = str.slice(0, off);
    if (before.lastIndexOf('[') > before.lastIndexOf(']')) return m;
    if (onHit) onHit(m);
    return '[fecha]';
  });
  return mask(mask(String(text || ''), ANON_SLASH_DATE_RE), ANON_SPOKEN_DATE_RE);
}
function anonFindDates(text){
  const hits = [];
  anonMaskDates(text, h => hits.push(h));
  return hits;
}
/*PURE-END*/
/*CONV-START*/
/* ====================================================================
   Rediseño conversacional · modelo de datos (fases 1 a 3, 16/11/2026).
   Ver docs/REDISENO-CONVERSACIONAL-2026-11-16.md, secciones 2.5 y 2.6.
   - Nota = conversación (cuaderno); mensaje = burbuja.
   - Un mensaje existe solo después de tocar Guardar. savedAt (ms UTC, momento
     en que terminó de guardarse) es el sello visible: se escribe una vez y
     nunca cambia. recordedAt (inicio de la captura) es un dato técnico opcional.
   - Una nota nueva se titula con la fecha y hora de guardado.
   - Funciones puras salvo convMakeStore, que recibe el almacén desde afuera.
     Desde la fase 3 la pantalla Notas las usa (ver «Notas en cuadernos»).
   ==================================================================== */
const CONV_SCHEMA = 2;
const CONV_KEY = 'notasvoz.dictanota.v2';
const CONV_KINDS = ['audio', 'texto', 'importado', 'heredado'];
const CONV_STATUS = ['pendiente', 'procesando', 'listo', 'error'];
const CONV_MAX_MS = 8640000000000000;
const convIsMs = v => Number.isFinite(v) && Math.abs(v) < CONV_MAX_MS;
const convIsOffset = v => Number.isInteger(v) && Math.abs(v) <= 18 * 60;
const convMsOrNull = v => convIsMs(v) ? v : null;
function convNewId(){
  try { if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
function convEmpty(){ return {schema: CONV_SCHEMA, conversations: [], entries: []}; }
/* «16/11/2026 · 10:42». tzOffsetMin = getTimezoneOffset() del momento de guardar; si falta, la zona actual del dispositivo. */
function convStamp(ms, tzOffsetMin){
  if (!convIsMs(ms)) return '';
  const off = convIsOffset(tzOffsetMin) ? tzOffsetMin : new Date(ms).getTimezoneOffset();
  const d = new Date(ms - off * 60000), p = n => String(n).padStart(2, '0');
  return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' · ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
const convHasContent = e => (typeof e.text === 'string' && e.text.trim() !== '') || (typeof e.audioId === 'string' && e.audioId !== '');
function convCleanEntry(e){
  const aid = typeof e.audioId === 'string' && e.audioId ? e.audioId : null;
  return {id: e.id, conversationId: e.conversationId, kind: e.kind, savedAt: convMsOrNull(e.savedAt),
    recordedAt: convMsOrNull(e.recordedAt), tzOffsetMin: convIsOffset(e.tzOffsetMin) ? e.tzOffsetMin : null,
    text: e.text, textEditedAt: convMsOrNull(e.textEditedAt),
    audioId: aid,
    // Cuántas partes del audio quedaron CONFIRMADAS al guardar la nota. Un borrador viejo nunca puede recortar por debajo de esto.
    audioParts: aid && Number.isInteger(e.audioParts) && e.audioParts >= 1 && e.audioParts <= 100000 ? e.audioParts : null,
    durationMs: convIsMs(e.durationMs) && e.durationMs >= 0 ? e.durationMs : null,
    transcriptionStatus: CONV_STATUS.includes(e.transcriptionStatus) ? e.transcriptionStatus : 'listo',
    // AO (D1): texto original antes de anonimizar, guardado solo mientras la protección cifrada está activa.
    originalText: typeof e.originalText === 'string' && e.originalText.trim() ? e.originalText : null};
}
/* Lectura defensiva: descarta lo malformado sin tocar el original. */
function convValid(raw){
  const out = convEmpty(); let dropped = 0;
  if (!raw || typeof raw !== 'object' || raw.schema !== CONV_SCHEMA || !Array.isArray(raw.conversations) || !Array.isArray(raw.entries)) return {data: out, dropped: raw == null ? 0 : 1, ok: raw == null};
  const seen = new Set();
  for (const c of raw.conversations) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !c.id || seen.has(c.id) || typeof c.title !== 'string') { dropped++; continue; }
    seen.add(c.id);
    out.conversations.push({id: c.id, title: c.title, createdAt: convMsOrNull(c.createdAt), updatedAt: convMsOrNull(c.updatedAt),
      tags: Array.isArray(c.tags) ? c.tags.filter(t => typeof t === 'string') : []});
  }
  const seenE = new Set();
  for (const e of raw.entries) {
    const okKind = e && typeof e === 'object' && CONV_KINDS.includes(e.kind);
    const okTime = okKind && (e.kind === 'heredado' ? (e.savedAt === null || convIsMs(e.savedAt)) : convIsMs(e.savedAt));
    if (!okTime || typeof e.id !== 'string' || !e.id || seenE.has(e.id) || !seen.has(e.conversationId) || typeof e.text !== 'string') { dropped++; continue; }
    seenE.add(e.id);
    out.entries.push(convCleanEntry(e));
  }
  return {data: out, dropped, ok: dropped === 0};
}
/* Mensajes de un cuaderno en orden de guardado (los heredados sin fecha, primero). */
function convEntriesOf(data, conversationId){
  return data.entries.map((e, i) => [e, i]).filter(([e]) => e.conversationId === conversationId)
    .sort((a, b) => ((a[0].savedAt ?? -Infinity) - (b[0].savedAt ?? -Infinity)) || a[1] - b[1]).map(([e]) => e);
}
/* Guarda un mensaje (se llama al tocar Guardar). Sin conversationId (captura global) crea SIEMPRE un cuaderno nuevo
   titulada con la fecha y hora de guardado. Sin texto ni audio no crea nada. No modifica los datos recibidos. */
function convAddEntry(data, input, opts = {}){
  const newId = opts.newId || convNewId;
  const kind = input && input.kind;
  if (!CONV_KINDS.includes(kind) || kind === 'heredado') throw new Error('Tipo de mensaje no válido.');
  if (!convIsMs(input.savedAt)) throw new Error('Falta la fecha y hora de guardado.');
  const entry = convCleanEntry({...input, id: newId(), conversationId: null, kind, text: typeof input.text === 'string' ? input.text : '', textEditedAt: null});
  if (!convHasContent(entry)) return {data, entry: null, conversation: null, created: false};
  let conversations = data.conversations, conversation;
  if (input.conversationId == null) {
    // U12: el nombre es opcional; vacío (o solo espacios) = fecha y hora, como siempre (U7).
    const custom = typeof opts.title === 'string' ? opts.title.trim().slice(0, 120) : '';
    conversation = {id: newId(), title: custom || convStamp(entry.savedAt, entry.tzOffsetMin), createdAt: entry.savedAt, updatedAt: entry.savedAt, tags: []};
    conversations = conversations.concat(conversation);
  } else {
    const c = conversations.find(x => x.id === input.conversationId);
    if (!c) throw new Error('El cuaderno de destino no existe.');
    conversation = {...c, updatedAt: entry.savedAt};
    conversations = conversations.map(x => x.id === c.id ? conversation : x);
  }
  entry.conversationId = conversation.id;
  return {data: {...data, conversations, entries: data.entries.concat(entry)}, entry, conversation, created: input.conversationId == null};
}
/* Editar el texto nunca toca el sello: la última edición queda aparte. */
function convEditText(data, entryId, text, now = Date.now()){
  if (typeof text !== 'string') throw new Error('Texto no válido.');
  const e = data.entries.find(x => x.id === entryId); if (!e) throw new Error('El mensaje no existe.');
  if (e.text === text) return data;
  return {...data, entries: data.entries.map(x => x.id === entryId ? {...x, text, textEditedAt: now} : x)};
}
/* AO (Fase 3C): adjunta o borra el original recuperable cifrado de una nota, sin tocar sellos. */
function convSetOriginal(data, entryId, originalText){
  if (!data.entries.some(x => x.id === entryId)) throw new Error('El mensaje no existe.');
  const clean = typeof originalText === 'string' && originalText.trim() ? originalText : null;
  return {...data, entries: data.entries.map(x => x.id === entryId ? {...x, originalText: clean} : x)};
}
/* AO: restaura el texto original sobre la nota y limpia el respaldo original. */
function convRestoreOriginal(data, entryId, now = Date.now()){
  const e = data.entries.find(x => x.id === entryId);
  if (!e) throw new Error('El mensaje no existe.');
  if (!e.originalText) throw new Error('Esta nota no tiene texto original guardado.');
  return {...data, entries: data.entries.map(x => x.id === entryId ? {...x, text: x.originalText, originalText: null, textEditedAt: now} : x)};
}
/* AO (D1/D3): retira todos los originales guardados (al desactivar la protección cifrada). */
function convStripOriginals(data){
  return {...data, entries: data.entries.map(x => x.originalText ? {...x, originalText: null} : x)};
}
function convOriginalsCount(data){
  return data && Array.isArray(data.entries) ? data.entries.filter(e => typeof e.originalText === 'string' && e.originalText.trim() !== '').length : 0;
}
function convRename(data, conversationId, title, now = Date.now()){
  const t = typeof title === 'string' ? title.trim() : '';
  if (!t) throw new Error('El título no puede quedar vacío.');
  if (!data.conversations.some(c => c.id === conversationId)) throw new Error('El cuaderno no existe.');
  return {...data, conversations: data.conversations.map(c => c.id === conversationId ? {...c, title: t, updatedAt: now} : c)};
}
/* Mover (no copiar) uno o varios mensajes a otro cuaderno. Solo cambial cuaderno de destino. Devuelve lo necesario para «Deshacer». */
function convMoveEntries(data, entryIds, targetId, now = Date.now()){
  if (!data.conversations.some(c => c.id === targetId)) throw new Error('El cuaderno de destino no existe.');
  const ids = [...new Set(entryIds)], moves = [];
  for (const id of ids) {
    const e = data.entries.find(x => x.id === id); if (!e) throw new Error('El mensaje no existe.');
    if (e.conversationId !== targetId) moves.push({entryId: id, from: e.conversationId});
  }
  if (!moves.length) return {data, undo: null};
  const touched = new Set(moves.map(m => m.from).concat(targetId)), moving = new Set(moves.map(m => m.entryId));
  return {data: {...data,
      conversations: data.conversations.map(c => touched.has(c.id) ? {...c, updatedAt: now} : c),
      entries: data.entries.map(x => moving.has(x.id) ? {...x, conversationId: targetId} : x)},
    undo: {to: targetId, moves}};
}
const convMoveEntry = (data, entryId, targetId, now) => convMoveEntries(data, [entryId], targetId, now);
/* Pasar TODOS los mensajes de un cuaderno a otra. El cuaderno de origen queda vacía y no se borra solo. */
function convMoveAll(data, fromId, targetId, now = Date.now()){
  if (fromId === targetId) throw new Error('Elegí otro cuaderno de destino.');
  if (!data.conversations.some(c => c.id === fromId)) throw new Error('El cuaderno no existe.');
  return convMoveEntries(data, data.entries.filter(e => e.conversationId === fromId).map(e => e.id), targetId, now);
}
function convUndoMove(data, undo, now = Date.now()){
  if (!undo) return data;
  for (const m of undo.moves) {
    const e = data.entries.find(x => x.id === m.entryId);
    if (!e || e.conversationId !== undo.to || !data.conversations.some(c => c.id === m.from)) throw new Error('No se puede deshacer: el cuaderno cambió.');
  }
  const touched = new Set(undo.moves.map(m => m.from).concat(undo.to)), back = new Map(undo.moves.map(m => [m.entryId, m.from]));
  return {...data, conversations: data.conversations.map(c => touched.has(c.id) ? {...c, updatedAt: now} : c),
    entries: data.entries.map(x => back.has(x.id) ? {...x, conversationId: back.get(x.id)} : x)};
}
const convIsEmpty = (data, conversationId) => !data.entries.some(e => e.conversationId === conversationId);
/* E2: une un audio a una nota guardada (editar una nota y grabar sobre ella). No toca sellos ni texto. */
function convSetAudio(data, entryId, audioId, durationMs, audioParts){
  if (!data.entries.some(e => e.id === entryId)) throw new Error('El mensaje no existe.');
  return {...data, entries: data.entries.map(x => x.id === entryId ? convCleanEntry({...x, audioId, durationMs, audioParts}) : x)};
}
/* ¿Alguna nota (salvo exceptEntryId) usa este audio? Borrar o reasignar un audio en uso cruzaría audios entre notas. */
function convAudioInUse(data, audioId, exceptEntryId){
  return typeof audioId === 'string' && !!audioId && data.entries.some(e => e.audioId === audioId && e.id !== exceptEntryId);
}
function convDeleteEntry(data, entryId){
  if (!data.entries.some(e => e.id === entryId)) throw new Error('El mensaje no existe.');
  return {...data, entries: data.entries.filter(e => e.id !== entryId)};
}
/* Solo se borra un cuaderno vacío: nunca se pierden mensajes al borrar un cuaderno. */
function convDeleteConversation(data, conversationId){
  if (!data.conversations.some(c => c.id === conversationId)) throw new Error('El cuaderno no existe.');
  if (!convIsEmpty(data, conversationId)) throw new Error('El cuaderno todavía tiene mensajes.');
  return {...data, conversations: data.conversations.filter(c => c.id !== conversationId)};
}
/* Lista de cuadernos para mostrar: la de actividad más reciente primero. */
function convSummaries(data){
  return data.conversations.map((c, i) => {
    const es = data.entries.filter(e => e.conversationId === c.id);
    const last = es.reduce((m, e) => convIsMs(e.savedAt) && e.savedAt > m ? e.savedAt : m, -Infinity);
    // Vista previa (B3): el texto de la nota más reciente que tenga texto. Solo se muestra; no se guarda en ningún lado.
    const withText = convEntriesOf(data, c.id).filter(e => typeof e.text === 'string' && e.text.trim());
    return {id: c.id, title: c.title, count: es.length, lastSavedAt: last === -Infinity ? null : last, preview: withText.length ? withText[withText.length - 1].text : '',
      order: convIsMs(c.updatedAt) ? c.updatedAt : -Infinity, i};
  }).sort((a, b) => (b.order - a.order) || (a.i - b.i)).map(({order, i, ...x}) => x);
}
/* Fecha corta para la lista de cuadernos (B3): «Hoy 12:44», «Ayer 09:10» o el día. Es solo presentación: ningún sello guardado cambia. */
function convRelative(ms, now = Date.now()){
  if (!convIsMs(ms)) return '';
  const d = new Date(ms), n = new Date(now), p = x => String(x).padStart(2, '0');
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000), hm = p(d.getHours()) + ':' + p(d.getMinutes());
  if (diff === 0) return 'Hoy ' + hm;
  if (diff === 1) return 'Ayer ' + hm;
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
}
/* Una línea de vista previa: sin saltos de línea y recortada. */
function convPreview(text, max = 60){
  const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}
/* Texto de todo un cuaderno para copiar o llevar a otro lado: título y, por mensaje, su fecha en una línea aparte.
   opts.mode = 'original' usa el original recuperable cuando existe (AO); por defecto usa el texto actual/anonimizado. */
function convCopyText(data, conversationId, opts){
  const c = data.conversations.find(x => x.id === conversationId); if (!c) throw new Error('El cuaderno no existe.');
  const useOrig = opts && opts.mode === 'original';
  const parts = convEntriesOf(data, conversationId)
    .map(e => ({e, body: (useOrig && e.originalText ? e.originalText : e.text).trim()}))
    .filter(x => x.body)
    .map(x => (x.e.savedAt === null ? 'Sin fecha' : convStamp(x.e.savedAt, x.e.tzOffsetMin)) + '\n' + x.body);
  return [c.title].concat(parts).join('\n\n');
}
/* AO (D9): cuenta notas con texto, cuántas tienen original guardado y cuántas nunca fueron anonimizadas. */
function convExportStats(data, conversationId, anonTagRe){
  const re = anonTagRe || /\[(?:Persona \d+|correo|fecha|número|[^\[\]\n]{1,40} de [^\[\]\n]{1,20}|[A-Z0-9_-]{2,14})\]/;
  const es = convEntriesOf(data, conversationId).filter(e => typeof e.text === 'string' && e.text.trim() !== '');
  let withOriginal = 0, unanonymized = 0;
  for (const e of es) {
    if (e.originalText) withOriginal++;
    else if (!re.test(e.text)) unanonymized++;
  }
  return {total: es.length, withOriginal, unanonymized};
}
/* Control antes de guardar: ningún mensaje existente puede cambiar su sello ni duplicarse. */
function convCheckWrite(before, after){
  const ids = new Set();
  for (const e of after.entries) { if (ids.has(e.id)) return 'Mensaje duplicado.'; ids.add(e.id); }
  const next = new Map(after.entries.map(e => [e.id, e]));
  for (const e of before.entries) {
    const n = next.get(e.id); if (!n) continue;
    if (n.savedAt !== e.savedAt || n.recordedAt !== e.recordedAt) return 'Se intentó cambiar la fecha y hora de un mensaje.';
    if (n.tzOffsetMin !== e.tzOffsetMin) return 'Se intentó cambiar la zona horaria de un mensaje.';
  }
  return '';
}
/* Notas viejas ({id, text, title, ts, tags}) → un cuaderno con UNA burbuja por nota (decisión del usuario, 16/11/2026).
   ts era la hora del último guardado: pasa a ser el sello. Repetirla no duplica (ids «legacy:…»). No toca las notas viejas. */
function convFromLegacy(data, notes){
  if (!Array.isArray(notes)) return {data, added: 0};
  const have = new Set(data.conversations.map(c => c.id));
  const conversations = [], entries = [];
  for (const n of notes) {
    if (!n || typeof n.id !== 'string' || typeof n.text !== 'string' || !n.text.trim()) continue;
    const cid = 'legacy:' + n.id; if (have.has(cid)) continue; have.add(cid);
    const ts = convIsMs(n.ts) && n.ts > 0 ? n.ts : null;
    conversations.push({id: cid, title: typeof n.title === 'string' && n.title.trim() ? n.title.trim() : (ts ? convStamp(ts) : 'Nota anterior'),
      createdAt: ts, updatedAt: ts, tags: Array.isArray(n.tags) ? n.tags.filter(t => typeof t === 'string') : []});
    entries.push(convCleanEntry({id: cid + ':1', conversationId: cid, kind: 'heredado', savedAt: ts, text: n.text}));
  }
  if (!conversations.length) return {data, added: 0};
  return {data: {...data, conversations: data.conversations.concat(conversations), entries: data.entries.concat(entries)}, added: conversations.length};
}
/* Volver atrás: cada cuaderno → una nota plana del formato anterior. Las fechas no se meten en el texto. */
function convToLegacyNotes(data){
  return data.conversations.map(c => {
    const es = convEntriesOf(data, c.id);
    const times = es.flatMap(e => [e.savedAt, e.textEditedAt]).concat(c.updatedAt, c.createdAt).filter(convIsMs);
    return {id: c.id, title: c.title, text: es.map(e => e.text).filter(t => t.trim()).join('\n\n'),
      ts: times.length ? Math.max(...times) : 0, tags: c.tags.slice()};
  }).filter(n => n.text);
}
/* Guardado de conversaciones. store: objeto con getItem/setItem (en la app, el almacén cifrado); ready(): true solo si
   la protección está apagada o abierta. Bloqueada no lee ni escribe: nunca se sobrescribe lo que no se pudo leer. */
function convMakeStore(store, ready){
  let data = null, readWarning = false;
  const api = {
    get data(){ return data; },
    get readWarning(){ return readWarning; },
    load(){
      data = null; readWarning = false;
      if (!ready()) return {ok: false, error: 'Protección bloqueada.'};
      let raw;
      try { raw = store.getItem(CONV_KEY); } catch (e) { readWarning = true; return {ok: false, error: 'No se pudo leer.'}; }
      if (raw === null) { data = convEmpty(); return {ok: true}; }
      let parsed; try { parsed = JSON.parse(raw); } catch (e) { parsed = undefined; }
      const v = convValid(parsed === undefined ? 1 : parsed);
      data = v.data; readWarning = !v.ok;
      return v.ok ? {ok: true} : {ok: false, error: 'Hay datos de conversaciones dañados: se muestran los recuperables y no se sobrescriben.'};
    },
    save(next){
      if (!ready() || data === null) return {ok: false, error: 'Las conversaciones no están cargadas.'};
      if (readWarning) return {ok: false, error: 'Hay datos de conversaciones dañados: no se sobrescriben.'};
      const err = convCheckWrite(data, next); if (err) return {ok: false, error: err};
      const json = JSON.stringify(next);
      try { store.setItem(CONV_KEY, json); } catch (e) { return {ok: false, error: e && e.name === 'OtraPestana' ? e.message : 'No se pudo guardar en este navegador.'}; }
      let back; try { back = store.getItem(CONV_KEY); } catch (e) { back = null; }
      if (back !== json) return {ok: false, error: 'No se pudo comprobar el guardado.'};
      data = next; return {ok: true};
    },
    /* Vuelve al estado anterior a un save() cuyo cifrado no llegó al almacenamiento (falta de espacio).
       prevRaw: lo que había en el almacén antes; null si no había nada. */
    revert(prevData, prevRaw){
      data = prevData;
      try { if (prevRaw === null) store.removeItem(CONV_KEY); else store.setItem(CONV_KEY, prevRaw); } catch (e) {}
    },
    migrate(notes){
      if (data === null) return {ok: false, added: 0, error: 'Las conversaciones no están cargadas.'};
      const r = convFromLegacy(data, notes);
      if (!r.added) return {ok: true, added: 0};
      const s = api.save(r.data);
      return {ok: s.ok, added: s.ok ? r.added : 0, error: s.error};
    }
  };
  return api;
}
/*CONV-END*/
