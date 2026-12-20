// PATRYCK: el asistente de CantaMusica.
// Las órdenes de la app (poner música, crear listas, temporizador...) se entienden aquí mismo, al instante.
// Las preguntas libres van a la IA gratuita de Pollinations, que no pide claves ni cuentas.

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const PRESETS = { graves: 'graves', bajos: 'graves', voz: 'voz', karaoke: 'voz', pop: 'pop', rock: 'rock', electronica: 'electronica', acustica: 'acustica', noche: 'noche', agudos: 'agudos', plano: 'plano', normal: 'plano' };
const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cinco: 5, diez: 10, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, sesenta: 60 };

export function parseCommand(text) {
  const t = norm(text); if (!t) return null;
  let m;
  if (/^(hola|buenas|hey|que tal|quien eres|como te llamas)\b/.test(t)) return { action: 'hello' };
  if (/\b(ayuda|que sabes hacer|que puedes hacer)\b/.test(t)) return { action: 'help' };
  if ((m = t.match(/\bvolumen\s+(?:al\s+|a\s+|en\s+)?(\d{1,3})\b/))) return { action: 'volume', arg: Math.min(100, +m[1]) };
  if (/\b(sube|subir|mas alto|mas fuerte)\b.*\b(volumen|musica)?\b/.test(t) && /\b(volumen|alto|fuerte)\b/.test(t)) return { action: 'volume', arg: '+' };
  if (/\b(baja|bajar|mas bajo|mas flojo)\b/.test(t) && /\b(volumen|bajo|flojo)\b/.test(t)) return { action: 'volume', arg: '-' };
  if (/\b(silencia|silencio|mute)\b/.test(t)) return { action: 'volume', arg: 0 };
  if (/\b(resumen|wrapped|lo que mas escucho|mas escuchadas?|cuantas veces)\b/.test(t)) return { action: 'wrap' };
  if (/\b(fusiona|fusionar|mezcla con la siguiente|funde)\b/.test(t)) return { action: 'fuse' };
  if (/\b(sala dj|modo dj|pinchar)\b/.test(t)) return { action: 'dj' };
  if (/\b(radio fm|emisora|emisoras|en directo)\b/.test(t)) return { action: 'live' };
  if (/\birresistibles?\b/.test(t)) return { action: 'irresistible' };
  if (/\b(tocadiscos|vinilo|disco de vinilo)\b/.test(t)) return { action: 'turntable', arg: /\b(quita|sal|salir|cierra|apaga)\b/.test(t) ? false : true };
  if (/\b(aleatorio|al azar|mezcla las canciones|shuffle)\b/.test(t)) return { action: 'shuffle', arg: !/\b(quita|desactiva|sin|apaga)\b/.test(t) };
  if (/\b(qr|pasar la cancion|pasale la cancion|compartir la cancion)\b/.test(t)) return { action: 'qr' };
  if (/\b(mezcla con amigos|gustos de mis amigos|fusionar gustos)\b/.test(t)) return { action: 'blend' };
  if (/^(recomiendame|recomienda|sorprendeme|ponme algo|pon algo|algo parecido|mas como esta)( algo| musica| canciones)?$/.test(t)) return { action: 'recommend' };
  if ((m = t.match(/\b(?:crea|crear|haz|hazme|nueva)\s+(?:una\s+)?(?:playlist|lista)(?:\s+(?:llamada|que se llame|con el nombre|de nombre))?\s+(.+)/))) return { action: 'createPlaylist', arg: m[1] };
  if (/\b(tararear|tarareo|tararea|silbar|silbando|tarareando)\b/.test(t)) return { action: 'hum' };
  if (/\b(que|cual) cancion (es esta|suena ahi|esta sonando fuera)\b|\breconoce\b|\bidentifica\b/.test(t)) return { action: 'recognize' };
  if (/\b(que|cual) (cancion )?(suena|esta sonando|es la que suena)\b|\bque estoy escuchando\b/.test(t)) return { action: 'nowPlaying' };
  if ((m = t.match(/\b(?:apaga|apagar|temporizador|para la musica en|duerme)\b.*?\b(\d+|un|una|dos|tres|cinco|diez|quince|veinte|treinta|cuarenta|sesenta)\s*(min|minutos|hora|horas)\b/))) {
    let n = +m[1] || NUM[m[1]] || 0; if (/hora/.test(m[2])) n *= 60; return { action: 'sleep', arg: n };
  }
  if ((m = t.match(/\becualizador\s+(?:en\s+|modo\s+|a\s+)?(\w+)/)) || (m = t.match(/\b(?:mas|pon mas)\s+(graves|bajos|agudos)\b/)) || (m = t.match(/\bmodo\s+(voz|karaoke|noche|rock|pop)\b/))) {
    const p = PRESETS[m[1]]; if (p) return { action: 'eq', arg: p };
  }
  if (/\bkaraoke\b|\bquiero cantar\b/.test(t)) return { action: 'karaoke' };
  if (/\b(libro|libros|leer|lectura)\b/.test(t)) return { action: 'books' };
  if (/\b(fondo|foto de fondo|wallpaper)\b/.test(t)) return { action: 'background' };
  if (/^(pausa|pausar|para|parar|deten|detener|stop)( la musica| la cancion)?$/.test(t)) return { action: 'pause' };
  if (/^(sigue|seguir|continua|continuar|reanuda|play|dale)( la musica)?$/.test(t)) return { action: 'resume' };
  if (/^(siguiente|la siguiente|salta|saltar|pasa|otra cancion|cambia de cancion)( cancion)?$/.test(t)) return { action: 'next' };
  if (/^(anterior|la anterior|atras|vuelve)( cancion)?$/.test(t)) return { action: 'prev' };
  if ((m = t.match(/^(?:pon|ponme|reproduce|toca|quiero (?:oir|escuchar)|escuchar|play)\s+(?:la cancion\s+|algo de\s+|musica de\s+)?(.+)/))) return { action: 'play', arg: m[1] };
  if ((m = t.match(/^(?:busca|buscar|buscame|encuentra)\s+(?:la cancion\s+|canciones de\s+)?(.+)/))) return { action: 'search', arg: m[1] };
  return null;
}

export const SYSTEM = 'Eres PATRYCK, el asistente de la app de música y karaoke CantaMusica. Respondes siempre en español de España, en frases cortas, cercano y con humor suave, sin emojis. Sabes de música, artistas, letras, géneros, historia de la música, karaoke y canto, y también puedes charlar de cualquier tema. Si recomiendas canciones, añade al final una línea por canción con el formato exacto CANCION: Artista - Título (máximo 5). No inventes datos: si no lo sabes, dilo.';

// Pregunta a una IA gratuita (anónima, sin claves). Si una no contesta se prueba la siguiente,
// y cada intento se corta a los pocos segundos para no dejarte esperando.
function withTimeout(fetchFn, url, opts, ms) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ac && setTimeout(() => ac.abort(), ms);
  return fetchFn(url, { ...opts, signal: ac?.signal }).finally(() => clearTimeout(tm));
}
const clean = t => (t || '').replace(/\n*-{3,}\n*\*\*Sponsor[\s\S]*$/i, '').replace(/^\s*"|"\s*$/g, '').trim();
export const AI_PROVIDERS = [
  // 1) Pollinations, formato de chat
  async (messages, f, ms) => {
    const r = await withTimeout(f, 'https://text.pollinations.ai/openai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'openai', messages }) }, ms);
    if (r.status === 402 || r.status === 429) { const e = new Error('ocupado'); e.wait = +(r.headers.get?.('Retry-After') || 10); throw e; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); return j.choices?.[0]?.message?.content || '';
  },
  // 2) Pollinations, la pregunta en la dirección (la forma más sencilla, sigue sin clave)
  async (messages, f, ms) => {
    const last = messages.filter(m => m.role !== 'system').slice(-4).map(m => (m.role === 'user' ? 'Usuario: ' : 'PATRYCK: ') + m.content).join('\n');
    const r = await withTimeout(f, 'https://text.pollinations.ai/' + encodeURIComponent(last.slice(-1500)) + '?system=' + encodeURIComponent(messages[0].content), {}, ms);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  },
  // 3) LLM7, de uso libre con la clave pública "unused"
  async (messages, f, ms) => {
    const r = await withTimeout(f, 'https://api.llm7.io/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer unused' }, body: JSON.stringify({ model: 'default', messages }) }, ms);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); return j.choices?.[0]?.message?.content || '';
  },
];
export async function askAI(history, fetchFn = fetch, ms = 12000, providers = AI_PROVIDERS) {
  const messages = [{ role: 'system', content: SYSTEM }, ...history.slice(-8)];
  let lastErr = null, busy = null;
  for (const p of providers) {
    try { const a = clean(await p(messages, fetchFn, ms)); if (a) return a; }
    catch (e) { lastErr = e; if (e.wait && !busy) busy = e; }
  }
  // Si alguna estaba solo ocupada, se avisa para reintentar en unos segundos
  throw busy || lastErr || new Error('sin respuesta');
}

// Saber sin IA: resumen de la Wikipedia en español (libre, sin claves) para "quién es...", "qué es..."
export function wikiTopic(text) {
  const t = norm(text);
  const m = t.match(/^(?:oye |dime |sabes )?(?:quien (?:es|era|fue|son|eran|fueron)|que (?:es|era|fue|son|significa)|cuentame (?:algo )?(?:de|sobre)|hablame (?:de|sobre)|informacion (?:de|sobre)|historia de|biografia de|de donde es|cuando nacio|donde nacio)\s+(.+)$/);
  return m ? m[1].replace(/^(el|la|los|las|un|una)\s+/, '').trim() : '';
}
export async function wikiAnswer(topic, fetchFn = fetch, ms = 8000) {
  if (!topic) return '';
  const base = 'https://es.wikipedia.org';
  const r = await withTimeout(fetchFn, `${base}/w/api.php?action=opensearch&format=json&limit=1&origin=*&search=` + encodeURIComponent(topic), {}, ms);
  if (!r.ok) return '';
  const j = await r.json(); const title = j?.[1]?.[0]; if (!title) return '';
  const r2 = await withTimeout(fetchFn, `${base}/api/rest_v1/page/summary/` + encodeURIComponent(title.replace(/ /g, '_')), {}, ms);
  if (!r2.ok) return '';
  const s = await r2.json(); const x = (s.extract || '').trim();
  if (!x || s.type === 'disambiguation') return '';
  const cut = x.split(/(?<=\.)\s+/).slice(0, 3).join(' ');
  return cut + ' (Fuente: Wikipedia)';
}

// Charla corta que se contesta al momento, sin internet
export function smallTalk(text, now = new Date()) {
  const t = norm(text);
  if (/\b(que hora es|dime la hora)\b/.test(t)) return `Son las ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}.`;
  if (/\b(que dia es hoy|que fecha es|a que estamos)\b/.test(t)) return 'Hoy es ' + now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.';
  if (/^(gracias|muchas gracias|genial|perfecto|vale gracias)\b/.test(t)) return 'A ti. Aquí estoy para lo que necesites.';
  if (/\b(como estas|que tal estas|como te va)\b/.test(t)) return 'Muy bien, con ganas de música. ¿Qué te pongo?';
  if (/\b(cuentame un chiste|dime un chiste|un chiste)\b/.test(t)) {
    const J = ['¿Por qué el músico se llevó una escalera al concierto? Porque quería llegar a las notas altas.', '¿Qué le dice una nota a otra? Nos vemos en el pentagrama.', 'Mi guitarra y yo tenemos una relación de cuerdas: a veces se tensa, pero siempre afina.'];
    return J[now.getSeconds() % J.length];
  }
  if (/\b(te quiero|eres el mejor|eres genial)\b/.test(t)) return 'Qué majo. Yo también te tengo cariño, sobre todo cuando cantas.';
  if (/^(adios|hasta luego|chao|nos vemos)\b/.test(t)) return 'Hasta luego. Si me necesitas, di "Patrick".';
  return '';
}

// Separa el texto de las canciones recomendadas
export function splitSongs(answer) {
  const songs = []; const lines = [];
  for (const l of (answer || '').split('\n')) {
    const m = l.match(/^\s*[-*]?\s*CANCI[OÓ]N:\s*(.+)$/i);
    if (m) songs.push(m[1].replace(/[*"]/g, '').trim()); else lines.push(l);
  }
  return { text: lines.join('\n').trim(), songs: songs.slice(0, 5) };
}
