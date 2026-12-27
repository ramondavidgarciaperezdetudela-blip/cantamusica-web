// 3.5: serenata de cumpleaños, mascota virtual y modo fiesta (votar con amigos)

// ---------- Cumpleaños ----------
// cfg: { day, month } ; state: { year, done, snoozeUntil }
export function isBirthday(cfg, now = new Date()) {
  return !!cfg && +cfg.day === now.getDate() && +cfg.month === now.getMonth() + 1;
}
export function serenadeDue(cfg, state, now = new Date()) {
  if (!isBirthday(cfg, now)) return false;
  const st = state || {};
  if (st.year === now.getFullYear() && st.done) return false;
  if (st.year === now.getFullYear() && st.snoozeUntil && now.getTime() < st.snoozeUntil) return false;
  return true;
}
// Melodía de "Cumpleaños feliz" (dominio público): [frecuencia, pulsos]
const N = { G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784 };
export const BIRTHDAY_TUNE = [
  [N.G4, 0.75], [N.G4, 0.25], [N.A4, 1], [N.G4, 1], [N.C5, 1], [N.B4, 2],
  [N.G4, 0.75], [N.G4, 0.25], [N.A4, 1], [N.G4, 1], [N.D5, 1], [N.C5, 2],
  [N.G4, 0.75], [N.G4, 0.25], [N.G5, 1], [N.E5, 1], [N.C5, 1], [N.B4, 1], [N.A4, 2],
  [N.F5, 0.75], [N.F5, 0.25], [N.E5, 1], [N.C5, 1], [N.D5, 1], [N.C5, 3],
];
// Dónde empieza cada verso (índice de nota) para enseñar la letra al compás
export const BIRTHDAY_LINES_AT = [0, 6, 12, 19];
export function birthdayLyrics(name) {
  const n = (name || '').trim() || 'amigo';
  return ['Cumpleaños feliz', 'cumpleaños feliz', `te deseamos, ${n}`, 'cumpleaños feliz'];
}
export function tuneSeconds(bpm = 100) { return BIRTHDAY_TUNE.reduce((s, [, b]) => s + b, 0) * 60 / bpm; }

// ---------- Mascota ----------
export const PETS = {
  gato: { name: 'Gato', body: '#f4a261', belly: '#fde2c4', ear: 'pointy', nose: '#e76f51' },
  perro: { name: 'Perro', body: '#b08968', belly: '#ede0d4', ear: 'floppy', nose: '#3d2b1f' },
  conejo: { name: 'Conejo', body: '#e9ecef', belly: '#ffffff', ear: 'long', nose: '#f28482' },
  panda: { name: 'Panda', body: '#f8f9fa', belly: '#ffffff', ear: 'round-dark', nose: '#222', patches: true },
  pinguino: { name: 'Pingüino', body: '#2b2d42', belly: '#ffffff', ear: 'none', nose: '#f4a261', beak: true },
  zorro: { name: 'Zorro', body: '#e76f51', belly: '#fff3e6', ear: 'pointy', nose: '#2b2d42' },
  dragon: { name: 'Dragón', body: '#52b788', belly: '#d8f3dc', ear: 'horns', nose: '#1b4332' },
  unicornio: { name: 'Unicornio', body: '#f1e4ff', belly: '#ffffff', ear: 'pointy', nose: '#c77dff', horn: true },
  // 3.10: más animales para elegir
  tiburon: { name: 'Tiburón', body: '#8d99ae', belly: '#ffffff', ear: 'fin', nose: '#2b2d42' },
  oso: { name: 'Oso', body: '#8b5e3c', belly: '#d9b38c', ear: 'round', nose: '#2b1d12' },
  leon: { name: 'León', body: '#f4c95d', belly: '#fff1c1', ear: 'round', nose: '#6b3e1e', mane: '#c97b28' },
  tigre: { name: 'Tigre', body: '#f8961e', belly: '#fff3e0', ear: 'round', nose: '#2b2d42', stripes: true },
  koala: { name: 'Koala', body: '#adb5bd', belly: '#e9ecef', ear: 'round-big', nose: '#343a40' },
  cerdito: { name: 'Cerdito', body: '#ffb3c6', belly: '#ffe5ec', ear: 'pointy', nose: '#ff8fab' },
  rana: { name: 'Rana', body: '#80b918', belly: '#d9ed92', ear: 'frog', nose: '#2b9348' },
  mono: { name: 'Mono', body: '#7f5539', belly: '#e6ccb2', ear: 'round-big', nose: '#3d2b1f' },
  vaca: { name: 'Vaca', body: '#ffffff', belly: '#ffd6e0', ear: 'horns', nose: '#ff8fab', patches: true },
  buho: { name: 'Búho', body: '#9c6644', belly: '#ede0d4', ear: 'pointy', nose: '#f4a261', beak: true },
  hamster: { name: 'Hámster', body: '#e9c46a', belly: '#fff8e1', ear: 'round', nose: '#e76f51' },
  tortuga: { name: 'Tortuga', body: '#52796f', belly: '#cad2c5', ear: 'none', nose: '#2f3e46', shell: '#84a98c' },
};
// Dibujo propio en SVG (sin imágenes externas). mood: 'feliz' | 'normal' | 'dormido' | 'hambre'
export function petSVG(type, mood = 'normal') {
  const p = PETS[type] || PETS.gato;
  const ears = {
    pointy: `<path d="M30 30 L36 8 L48 26 Z" fill="${p.body}"/><path d="M90 30 L84 8 L72 26 Z" fill="${p.body}"/><path d="M34 26 L37 14 L44 25 Z" fill="${p.nose}" opacity=".45"/><path d="M86 26 L83 14 L76 25 Z" fill="${p.nose}" opacity=".45"/>`,
    floppy: `<ellipse cx="30" cy="40" rx="10" ry="20" fill="#7f5539" transform="rotate(20 30 40)"/><ellipse cx="90" cy="40" rx="10" ry="20" fill="#7f5539" transform="rotate(-20 90 40)"/>`,
    long: `<ellipse cx="45" cy="14" rx="8" ry="22" fill="${p.body}"/><ellipse cx="75" cy="14" rx="8" ry="22" fill="${p.body}"/><ellipse cx="45" cy="16" rx="4" ry="15" fill="#f8c8d0"/><ellipse cx="75" cy="16" rx="4" ry="15" fill="#f8c8d0"/>`,
    'round-dark': `<circle cx="34" cy="24" r="11" fill="#222"/><circle cx="86" cy="24" r="11" fill="#222"/>`,
    horns: `<path d="M40 24 L36 4 L48 20 Z" fill="#ffd166"/><path d="M80 24 L84 4 L72 20 Z" fill="#ffd166"/>`,
    round: `<circle cx="34" cy="24" r="11" fill="${p.body}"/><circle cx="86" cy="24" r="11" fill="${p.body}"/><circle cx="34" cy="24" r="5" fill="${p.belly}"/><circle cx="86" cy="24" r="5" fill="${p.belly}"/>`,
    'round-big': `<circle cx="28" cy="32" r="16" fill="${p.body}"/><circle cx="92" cy="32" r="16" fill="${p.body}"/><circle cx="28" cy="32" r="9" fill="${p.belly}"/><circle cx="92" cy="32" r="9" fill="${p.belly}"/>`,
    fin: `<path d="M50 22 L66 0 L72 24 Z" fill="${p.body}"/>`,
    frog: `<circle cx="42" cy="22" r="12" fill="${p.body}"/><circle cx="78" cy="22" r="12" fill="${p.body}"/>`,
    none: '',
  }[p.ear] || '';
  const sleeping = mood === 'dormido';
  const eye = x => sleeping ? `<path d="M${x - 6} 50 q6 5 12 0" stroke="#222" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : `<circle cx="${x}" cy="50" r="6" fill="#222"/><circle cx="${x + 2}" cy="48" r="2" fill="#fff"/>`;
  const patches = p.patches ? `<ellipse cx="46" cy="50" rx="10" ry="12" fill="#222"/><ellipse cx="74" cy="50" rx="10" ry="12" fill="#222"/>` : '';
  const mouth = mood === 'feliz' ? '<path d="M50 66 q10 10 20 0" stroke="#222" stroke-width="3" fill="#ff8fa3" stroke-linecap="round"/>'
    : mood === 'hambre' ? '<ellipse cx="60" cy="68" rx="5" ry="6" fill="#222"/>'
    : '<path d="M52 66 q8 6 16 0" stroke="#222" stroke-width="3" fill="none" stroke-linecap="round"/>';
  const nose = p.beak ? `<path d="M54 58 L66 58 L60 66 Z" fill="${p.nose}"/>` : `<ellipse cx="60" cy="59" rx="4" ry="3" fill="${p.nose}"/>`;
  const mane = p.mane ? `<circle cx="60" cy="52" r="44" fill="${p.mane}"/>` : '';
  const shell = p.shell ? `<ellipse cx="60" cy="100" rx="40" ry="26" fill="${p.shell}"/>` : '';
  const stripes = p.stripes ? `<path d="M40 24 l6 12 M60 18 v14 M80 24 l-6 12" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/>` : '';
  const horn = p.horn ? '<path d="M56 22 L60 0 L64 22 Z" fill="#ffd166" stroke="#f4a261" stroke-width="1"/>' : '';
  const zz = sleeping ? '<text x="92" y="20" font-size="14" fill="#fff" font-family="sans-serif" font-weight="bold">z</text><text x="102" y="10" font-size="10" fill="#fff" font-family="sans-serif" font-weight="bold">z</text>' : '';
  const cheeks = mood === 'feliz' ? '<circle cx="38" cy="62" r="5" fill="#ff8fa3" opacity=".6"/><circle cx="82" cy="62" r="5" fill="#ff8fa3" opacity=".6"/>' : '';
  return `<svg viewBox="0 0 120 130" width="100%" height="100%" aria-hidden="true">${mane}${ears}${horn}${shell}
<ellipse cx="60" cy="104" rx="34" ry="24" fill="${p.body}"/><ellipse cx="60" cy="108" rx="20" ry="16" fill="${p.belly}"/>
<circle cx="60" cy="52" r="34" fill="${p.body}"/><ellipse cx="60" cy="62" rx="22" ry="16" fill="${p.belly}"/>
${stripes}${patches}${eye(46)}${eye(74)}${cheeks}${nose}${mouth}
<ellipse cx="38" cy="124" rx="10" ry="5" fill="${p.body}"/><ellipse cx="82" cy="124" rx="10" ry="5" fill="${p.body}"/>${zz}</svg>`;
}
// Estado de la mascota: comida y ánimo bajan con las horas; la música y los mimos los suben
export function petMood(pet, now = Date.now(), playing = false) {
  if (!pet) return 'normal';
  const hungry = petHunger(pet, now) > 70;
  const hour = new Date(now).getHours();
  if (!playing && (hour >= 0 && hour < 7)) return 'dormido';
  if (hungry) return 'hambre';
  if (playing || now - (pet.pettedAt || 0) < 8000) return 'feliz';
  return 'normal';
}
export function petHunger(pet, now = Date.now()) {
  const h = (now - (pet.fedAt ?? pet.born ?? now)) / 36e5;   // horas sin comer
  return Math.max(0, Math.min(100, Math.round(h * 8)));
}
export function petPhrase(pet, kind, song) {
  const n = pet?.name || 'tu mascota';
  const L = {
    toque: ['¡Hola! Me encanta que me hagas caso', '¿Ponemos algo para bailar?', 'Je, je, ¡cosquillas!', `Soy ${n}, tu fan número uno`],
    cancion: song ? [`¡Qué temazo, "${song}"!`, `Esta me la sé: "${song}"`, `¡A bailar con "${song}"!`] : ['¡Música!'],
    hambre: ['Tengo un poco de hambre...', '¿Me das algo de comer?', 'Mi barriga hace ruido'],
    comida: ['¡Ñam! Gracias', '¡Qué rico!', 'Ahora tengo energía para bailar'],
    dormido: ['Zzz...', 'Shhh, estoy soñando con canciones'],
  }[kind] || ['...'];
  return L[Math.floor(Math.random() * L.length)];
}

// ---------- Modo fiesta ----------
export const PARTY_QUESTIONS = [
  '¿Quién cantaría peor en un karaoke?', '¿Quién se sabe más letras de canciones?', '¿Quién bailaría encima de una mesa?',
  '¿Quién pone siempre la misma canción?', '¿Quién llora con las baladas?', '¿Quién sería la estrella del pop?',
  '¿Quién tiene el peor gusto musical?', '¿Quién se inventa las letras cuando canta?', '¿Quién iría a un concierto a la otra punta del mundo?',
  '¿Quién canta en la ducha más alto?', '¿Quién sería el mejor DJ de la fiesta?', '¿Quién escucha reguetón a escondidas?',
  '¿Quién ganaría un concurso de talentos?', '¿Quién hace el mejor baile de TikTok?', '¿Quién se duerme antes en una fiesta?',
  '¿Quién tendría una banda de rock?', '¿Quién hace playlists para cada momento del día?', '¿Quién se sube al escenario sin que se lo pidan?',
  '¿Quién canta villancicos en agosto?', '¿Quién conoce todos los grupos antes de que sean famosos?',
  '¿Quién se pondría a bailar en el supermercado?', '¿Quién haría el mejor dúo contigo?', '¿Quién perdería la voz el primero en un concierto?',
  '¿Quién pone la música más alta en el coche?', '¿Quién sería capaz de cantar ópera?',
];
export function pickQuestion(used = [], rnd = Math.random) {
  const left = PARTY_QUESTIONS.filter(q => !used.includes(q));
  const pool = left.length ? left : PARTY_QUESTIONS;
  return pool[Math.floor(rnd() * pool.length)];
}
// votes: [índice de opción por cada votante]. Devuelve recuento, ganadores (empate posible) y porcentajes
export function tallyVotes(options, votes) {
  const count = options.map(() => 0);
  for (const v of votes) if (v >= 0 && v < count.length) count[v]++;
  const max = Math.max(0, ...count);
  const winners = max ? count.map((c, i) => c === max ? i : -1).filter(i => i >= 0) : [];
  const total = votes.length || 1;
  return { count, winners, pct: count.map(c => Math.round(c * 100 / total)) };
}

// ---------- 3.7: ideas de la versión hecha con Muse ----------
// Solo estribillos: el estribillo suele ser la línea que más se repite. Sin letra, a un tercio de la canción.
const normLine = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, '').replace(/\s+/g, ' ').trim();
export function chorusStart(lines, duration = 0) {
  const fallback = duration ? Math.max(0, Math.min(duration - 35, Math.max(30, duration * 0.33))) : 45;
  if (!Array.isArray(lines) || lines.length < 4) return { at: fallback, found: false };
  const by = new Map();
  lines.forEach(l => { const k = normLine(l.text); if (k.length < 6) return; const e = by.get(k) || []; e.push(l.time); by.set(k, e); });
  let best = null;
  for (const [, times] of by) if (times.length >= 2 && (!best || times.length > best.length || (times.length === best.length && times[0] < best[0]))) best = times;
  if (!best) return { at: fallback, found: false };
  const from = duration ? duration * 0.12 : 15;
  const at = best.find(t => t >= from) ?? best[0];
  return { at: Math.max(0, at - 1), found: true };
}
// Gemelo musical: un código con tus artistas favoritos que se compara con el de tus amigos (sin servidor)
const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
const csum = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11) % 1679616;
export function tasteCode(name, artists) {
  const body = b64(JSON.stringify({ n: String(name || 'Yo').slice(0, 20), a: artists.slice(0, 12).map(a => String(a).slice(0, 40)) }));
  return `RTG-${body}-${csum(body).toString(36)}`;
}
export function readTasteCode(code) {
  const m = /^RTG-([\w-]+)-([0-9a-z]+)$/.exec(String(code || '').trim()); if (!m) return null;
  if (csum(m[1]).toString(36) !== m[2]) return null;
  try { const j = JSON.parse(unb64(m[1])); if (!Array.isArray(j.a)) return null; return { name: String(j.n || 'Amigo').slice(0, 20), artists: j.a.slice(0, 12).map(String) }; } catch { return null; }
}
export function tasteMatch(mine, theirs) {
  const A = mine.map(normLine), B = theirs.map(normLine);
  const w = i => 12 - Math.min(i, 11);
  let got = 0; const common = [];
  A.forEach((a, i) => { const j = B.indexOf(a); if (a && j >= 0) { got += w(i) + w(j); common.push(mine[i]); } });
  const max = A.reduce((s, _, i) => s + 2 * w(i), 0) || 1;
  return { pct: Math.min(100, Math.round(got / max * 100 * 1.6)), common };
}
