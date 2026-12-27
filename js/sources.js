// Fuentes de música con licencia o con API oficial
export const APP_NAME = 'CantaMusica';
let AUDIUS = 'https://api.audius.co/v1';

// Si el punto de entrada principal de Audius falla, se pide la lista de servidores y se usa uno
async function audiusFetch(path, fetchFn) {
  try { const r = await fetchFn(AUDIUS + path); if (r.ok) return r; } catch {}
  const hosts = await (await fetchFn('https://api.audius.co')).json();
  const list = hosts.data || [];
  for (const h of list.slice(0, 3)) {
    try { const r = await fetchFn(h + '/v1' + path); if (r.ok) { AUDIUS = h + '/v1'; return r; } } catch {}
  }
  throw new Error('Audius no responde');
}

// JSONP: plan B para el catálogo de Apple cuando el navegador bloquea la petición normal
export function jsonp(url) {
  return new Promise((res, rej) => {
    const cb = '__cmjsonp' + Math.random().toString(36).slice(2);
    const s = document.createElement('script');
    const done = () => { delete window[cb]; s.remove(); };
    window[cb] = j => { done(); res(j); };
    s.onerror = () => { done(); rej(new Error('JSONP falló')); };
    setTimeout(() => { if (window[cb]) { done(); rej(new Error('Tiempo agotado')); } }, 10000);
    s.src = url + (url.includes('?') ? '&' : '?') + 'callback=' + cb;
    document.head.append(s);
  });
}

// Audius: canciones completas que los propios artistas suben para escucha gratuita
export async function searchAudius(q, fetchFn = fetch) {
  const r = await audiusFetch(`/tracks/search?query=${encodeURIComponent(q)}&app_name=${APP_NAME}`, fetchFn);
  const j = await r.json();
  return (j.data || []).filter(t => t.is_streamable !== false).slice(0, 25).map(t => ({
    id: 'audius:' + t.id,
    title: t.title,
    artist: t.user?.name || '',
    duration: t.duration || 0,
    artwork: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '',
    album: t.album || '',
    stream: `${AUDIUS}/tracks/${t.id}/stream?app_name=${APP_NAME}`,
    download: (t.downloadable || t.is_downloadable) ? `${AUDIUS}/tracks/${t.id}/download?app_name=${APP_NAME}` : '',
    source: 'Audius',
    full: true,
    downloadable: true,   // se guarda dentro de la app para escuchar sin conexión
    fileExport: !!(t.downloadable || t.is_downloadable),   // el artista permite bajar el archivo original
  }));
}

// Catálogo de Apple (iTunes Search API): fragmentos oficiales de 30 segundos
export async function searchItunes(q, fetchFn = fetch) {
  const url = `https://itunes.apple.com/search?media=music&entity=song&limit=25&country=es&term=${encodeURIComponent(q)}`;
  let j;
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); j = await r.json(); }
  catch (e) { if (typeof document === 'undefined') throw new Error('iTunes no responde'); j = await jsonp(url); }
  return (j.results || []).filter(t => t.previewUrl).map(t => ({
    id: 'itunes:' + t.trackId,
    title: t.trackName,
    artist: t.artistName,
    duration: Math.round((t.trackTimeMillis || 0) / 1000),
    artwork: (t.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
    album: t.collectionName || '',
    collectionId: t.collectionId,
    stream: t.previewUrl,
    source: 'Vista previa 30 s',
    full: false,
    downloadable: false,
  }));
}

// YouTube: búsqueda con la API oficial; se reproduce con el reproductor oficial incrustado
export function cleanYTTitle(title, channel) {
  const t = title.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const clean = t.replace(/\((official|oficial|video|lyric|letra|audio|hd|4k|visualizer)[^)]*\)|\[(official|oficial|video|lyric|letra|audio|hd|4k)[^\]]*\]/gi, '').replace(/\s+/g, ' ').trim();
  const m = clean.match(/^(.+?)\s+[-–]\s+(.+)$/);
  const noFeat = x => x.replace(/\s+[(\[]?(ft\.?|feat\.?|featuring)\s.*$/i, '').trim();
  return m ? { artist: m[1].trim(), title: noFeat(m[2]) } : { artist: (channel || '').replace(/\s*-\s*Topic$/, '').replace(/VEVO$/, ''), title: clean };
}
export async function searchYouTube(q, apiKey, fetchFn = fetch) {
  if (!apiKey) return [];
  const r = await fetchFn(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=15&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`);
  if (!r.ok) throw new Error('YouTube respondió con error ' + r.status);
  const j = await r.json();
  return (j.items || []).filter(it => it.id?.videoId).map(it => ({
    id: 'yt:' + it.id.videoId,
    videoId: it.id.videoId,
    ...cleanYTTitle(it.snippet.title, it.snippet.channelTitle),
    album: '',
    duration: 0,
    artwork: it.snippet.thumbnails?.high?.url || it.snippet.thumbnails?.default?.url || '',
    source: 'YouTube',
    full: true,
    downloadable: false,
  }));
}

// YouTube sin clave: se buscan los vídeos en servidores públicos de Piped e Invidious (solo los datos:
// título, artista e identificador) y la canción suena entera con el reproductor oficial de YouTube.
const PIPED = ['https://pipedapi.kavin.rocks', 'https://pipedapi.adminforge.de', 'https://api.piped.private.coffee', 'https://pipedapi.r4fo.com'];
const INVIDIOUS = ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de', 'https://yewtu.be', 'https://invidious.f5.si', 'https://iv.ggtyler.dev'];
let ytFreeLast = null;   // último servidor que respondió bien
async function getJSON(url, fetchFn, ms = 7000) {
  // En la app nativa se usa la conexión del propio móvil (sin las limitaciones del navegador)
  const http = typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
  if (http && fetchFn === fetch) {
    const r = await http.get({ url, connectTimeout: ms, readTimeout: ms });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctl?.abort(), ms);
  try { const r = await fetchFn(url, ctl ? { signal: ctl.signal } : undefined); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(timer); }
}
export const ytItem = (videoId, title, channel, secs, thumb) => ({
  id: 'yt:' + videoId, videoId, ...cleanYTTitle(title || '', channel || ''), album: '', duration: secs || 0,
  artwork: thumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, source: 'YouTube', full: true, downloadable: false,
  rawTitle: title || '', channel: channel || '',
});
const isSong = t => !t.duration || (t.duration >= 60 && t.duration <= 900);   // fuera directos y vídeos de horas
// 3.8.1: búsqueda directa en YouTube (la misma que usa su web), sin depender de servidores Piped/Invidious,
// que se caen a menudo. En la app del móvil va por la conexión nativa. Solo se leen títulos e ids:
// la canción se escucha con el reproductor oficial de YouTube.
const YT_CLIENT = { clientName: 'WEB', clientVersion: '2.20261201.00.00', hl: 'es', gl: 'ES' };
const ytRuns = t => t?.simpleText || (t?.runs || []).map(r => r.text).join('') || '';
const ytDur = s => String(s || '').split(':').reduce((a, x) => a * 60 + (+x || 0), 0);
export function parseYTSearch(j) {
  const out = [], seen = new Set();
  const walk = o => {
    if (!o || typeof o !== 'object' || out.length >= 20) return;
    const v = o.videoRenderer;
    if (v?.videoId) { if (!seen.has(v.videoId)) { seen.add(v.videoId); out.push(ytItem(v.videoId, ytRuns(v.title), ytRuns(v.ownerText || v.longBylineText || v.shortBylineText), ytDur(v.lengthText?.simpleText), v.thumbnail?.thumbnails?.at?.(-1)?.url)); } return; }
    for (const k in o) walk(o[k]);
  };
  walk(j); return out;
}
async function ytPost(body, fetchFn, ms = 9000) {
  const url = 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false';
  const http = typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
  if (http && fetchFn === fetch && http.post) {
    const r = await http.post({ url, headers: { 'Content-Type': 'application/json' }, data: body, connectTimeout: ms, readTimeout: ms });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const r = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
}
export async function youtubeDirectSearch(q, fetchFn = fetch) {
  const j = await ytPost({ context: { client: YT_CLIENT }, query: q, params: 'EgIQAQ==' }, fetchFn);
  return parseYTSearch(j);
}
async function pipedSearch(base, q, fetchFn) {
  const j = await getJSON(`${base}/search?q=${encodeURIComponent(q)}&filter=music_songs`, fetchFn);
  let items = (j.items || []).filter(i => i.url?.includes('watch?v='));
  if (!items.length) items = ((await getJSON(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`, fetchFn)).items || []).filter(i => i.url?.includes('watch?v='));
  return items.map(i => ytItem(i.url.split('v=')[1].split('&')[0], i.title, i.uploaderName, i.duration, i.thumbnail));
}
async function invidiousSearch(base, q, fetchFn) {
  const j = await getJSON(`${base}/api/v1/search?q=${encodeURIComponent(q)}&type=video`, fetchFn);
  return (Array.isArray(j) ? j : []).filter(v => v.videoId).map(v => ytItem(v.videoId, v.title, v.author, v.lengthSeconds, `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`));
}
// 3.10: más rápido. Primero YouTube directo (5 s como mucho); si no responde, se pregunta a todos los
// servidores a la vez y gana el primero que traiga canciones (antes se probaban de uno en uno).
const timeLimit = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error('tarda demasiado')), ms))]);
export async function searchYouTubeFree(q, fetchFn = fetch) {
  try {
    const list = (await timeLimit(youtubeDirectSearch(q, fetchFn), 5000)).filter(isSong);
    if (list.length) { ytFreeLast = ['d', 'youtube']; return list.slice(0, 15); }
  } catch {}
  const servers = [...PIPED.map(b => ['p', b]), ...INVIDIOUS.map(b => ['i', b])];
  if (ytFreeLast && ytFreeLast[0] !== 'd') servers.sort((a, b) => (b[1] === ytFreeLast[1]) - (a[1] === ytFreeLast[1]));
  const ask = ([kind, base]) => timeLimit(kind === 'p' ? pipedSearch(base, q, fetchFn) : invidiousSearch(base, q, fetchFn), 6000)
    .then(l => { const list = l.filter(isSong); if (!list.length) throw new Error('vacío'); return [kind, base, list]; });
  try {
    const [kind, base, list] = await Promise.any(servers.map(ask));
    ytFreeLast = [kind, base]; return list.slice(0, 15);
  } catch { throw new Error('YouTube no responde ahora'); }
}

// Internet Archive: música con licencia libre o de dominio público (Creative Commons, netlabels,
// conciertos autorizados, discos de 78 rpm). Canciones enteras que se pueden descargar en MP3.
export async function searchArchive(q, fetchFn = fetch) {
  const query = `(${q}) AND mediatype:(audio) AND (licenseurl:* OR collection:(netlabels OR etree OR georgeblood OR freemusicarchive))`;
  const j = await getJSON(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&rows=6&output=json`, fetchFn, 8000);
  const docs = j.response?.docs || [];
  const words = normalize(q).split(' ').filter(w => w.length > 2);
  const per = await Promise.allSettled(docs.map(async d => {
    const m = await getJSON(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`, fetchFn, 8000);
    const files = (m.files || []).filter(f => /mp3/i.test(f.format || '') || /\.mp3$/i.test(f.name || ''));
    const scoreF = f => words.filter(w => normalize(`${f.title || ''} ${f.name}`).includes(w)).length;
    return files.sort((a, b) => scoreF(b) - scoreF(a)).slice(0, 2).map(f => {
      const url = `https://archive.org/download/${encodeURIComponent(d.identifier)}/${f.name.split('/').map(encodeURIComponent).join('/')}`;
      const len = String(f.length || '').includes(':') ? f.length.split(':').reduce((a, x) => a * 60 + +x, 0) : Math.round(+f.length || 0);
      return {
        id: `ia:${d.identifier}/${f.name}`, title: f.title || f.name.replace(/\.mp3$/i, '').replace(/^\d+[\s._-]*/, ''),
        artist: f.creator || f.artist || [].concat(d.creator || m.metadata?.creator || '')[0] || '', album: f.album || [].concat(d.title || '')[0],
        duration: len, artwork: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        stream: url, download: url, source: 'Internet Archive', full: true, downloadable: true, fileExport: true,
      };
    });
  }));
  return per.flatMap(x => x.status === 'fulfilled' ? x.value : []).filter(t => !t.duration || t.duration >= 45).slice(0, 10);
}

// ccMixter: canciones con licencia Creative Commons, descarga directa en MP3 y sin clave
export async function searchCcMixter(q, fetchFn = fetch) {
  const j = await getJSON(`https://ccmixter.org/api/query?f=json&limit=10&search_type=all&search=${encodeURIComponent(q)}`, fetchFn, 8000);
  return (Array.isArray(j) ? j : []).map(u => {
    const f = (u.files || []).find(x => /mpeg|mp3/i.test(x.file_format_info?.mime_type || '') || /\.mp3$/i.test(x.file_name || x.download_url || '')) || {};
    if (!f.download_url) return null;
    const secs = String(f.file_format_info?.ps || '').split(':').reduce((a, x) => a * 60 + (+x || 0), 0);
    return {
      id: 'ccm:' + u.upload_id, title: u.upload_name, artist: u.user_real_name || u.user_name || '', album: 'ccMixter',
      duration: secs, artwork: u.user_avatar_url || '', stream: f.download_url, download: f.download_url,
      source: 'ccMixter', license: u.license_name || '', full: true, downloadable: true, fileExport: true,
    };
  }).filter(Boolean);
}

// Spotify: catálogo completo para buscar; el audio se busca después en una fuente que se pueda reproducir
export async function searchSpotify(q, token, fetchFn = fetch) {
  if (!token) return [];
  const r = await fetchFn(`https://api.spotify.com/v1/search?type=track&limit=15&q=${encodeURIComponent(q)}`, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('Spotify respondió con error ' + r.status);
  const j = await r.json();
  return (j.tracks?.items || []).map(t => ({
    id: 'sp:' + t.id,
    title: t.name,
    artist: t.artists?.[0]?.name || '',
    album: t.album?.name || '',
    duration: Math.round((t.duration_ms || 0) / 1000),
    artwork: t.album?.images?.[0]?.url || '',
    source: 'Spotify',
    full: false,
    needsMatch: true,
    downloadable: false,
  }));
}

// Deezer: catálogo enorme sin clave ni registro, con carátulas y vistas previas de 30 s
export async function searchDeezer(q, fetchFn = fetch) {
  const url = `https://api.deezer.com/search?limit=25&q=${encodeURIComponent(q)}`;
  let j;
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); j = await r.json(); }
  catch (e) { if (typeof document === 'undefined') throw new Error('Deezer no responde'); j = await jsonp(url + '&output=jsonp'); }
  return (j.data || []).filter(t => t.readable !== false).map(t => ({
    id: 'dz:' + t.id,
    title: t.title_short || t.title,
    artist: t.artist?.name || '',
    album: t.album?.title || '',
    duration: t.duration || 0,
    artwork: t.album?.cover_xl || t.album?.cover_big || '',
    albumId: t.album?.id ? 'dz:' + t.album.id : '',
    stream: t.preview || '',
    source: 'Vista previa 30 s',
    full: false,
    downloadable: false,
  })).filter(t => t.stream);
}

// Une resultados de todas las fuentes y quita repetidos, dejando primero las canciones completas
// En modo "solo canciones completas" una vista previa no se reproduce nunca: queda como ficha del catálogo
// (carátula, álbum, duración) y al darle a Play se busca la canción entera en otra fuente.
export function toFullOnly(t) {
  if (t.full || t.local || t.missing) return t;
  const { stream, ...rest } = t;
  if (t.needsMatch && !stream) return t;   // Spotify y similares: ya se buscan completas
  return { ...rest, previewStream: stream || t.previewStream, source: 'Se busca completa', needsMatch: true, downloadable: false };
}
export function mergeResults(lists, fullOnly = false) {
  if (fullOnly) lists = lists.map(l => l.map(toFullOnly));
  const seen = new Set(), out = [];
  const rank = t => t.full ? 2 : t.needsMatch ? 1 : 0;   // completa, luego Spotify (se completa al reproducir), luego vista previa
  const all = lists.flat().sort((a, b) => rank(b) - rank(a));
  for (const t of all) {
    const k = normalize(t.artist) + '|' + normalize(t.title);
    if (!t.full && seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}

// 3.4: ordena los resultados por lo que se parece cada uno a lo que has escrito.
// Antes salían primero las completas aunque fueran otra canción, una versión, un karaoke o un directo.
const EXTRA_WORDS = ['cover', 'karaoke', 'instrumental', 'remix', 'live', 'en vivo', 'directo', 'acustico', 'acoustic', 'slowed', 'sped up', 'reverb', '8d', 'nightcore', 'tutorial', 'reaccion', 'reaction', 'como tocar', 'how to play', 'piano', 'guitar', 'guitarra', 'mashup', 'parodia', 'parody', 'tribute', 'tributo', 'medley', 'mix', 'hora', 'hour', 'version', 'bass boosted', 'lofi', 'lo fi', 'chipmunk'];
export function queryScore(t, q) {
  const nq = normalize(q); if (!nq) return 0;
  const qWords = nq.split(' ').filter(w => w.length > 1 || /\d/.test(w));
  const title = normalize(t.title), artist = normalize(t.artist), both = `${artist} ${title}`.trim();
  const rawBoth = String(`${t.artist || ''} ${t.title || ''}`).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hay = ` ${both} `;
  const hits = qWords.filter(w => hay.includes(` ${w} `) || both.includes(w)).length;
  let s = qWords.length ? (hits / qWords.length) * 6 : 0;
  if (title === nq || both === nq || `${title} ${artist}` === nq) s += 5;
  else if (title && (nq.includes(title) && title.length >= 3)) s += 2.5;
  if (artist && artist.length >= 2 && nq.includes(artist)) s += 2;
  // Palabras de la canción que no has pedido (cover, karaoke, directo, remix...) bajan mucho
  for (const w of EXTRA_WORDS) if (rawBoth.includes(w) && !nq.includes(w)) s -= w === 'version' || w === 'mix' ? 1.2 : 3;
  // Títulos con mucho más texto que lo buscado suelen ser recopilatorios o vídeos que no son la canción
  const extra = title.split(' ').filter(w => w && !nq.includes(w)).length;
  s -= Math.min(2.5, Math.max(0, extra - 2) * 0.4);
  if (t.full) s += 0.8; else if (t.needsMatch) s += 0.4;
  if (t.duration && (t.duration < 60 || t.duration > 900)) s -= 2;
  return s;
}
// 3.9.1: el vídeo de YouTube correcto para una canción (mismo título y artista, misma duración,
// mejor el audio oficial o el canal del artista; fuera covers, karaokes, directos y remezclas que no se piden).
export function ytVideoScore(c, want) {
  let s = score({ ...c, full: false }, want);
  const wt = normalize(lyricsTitle(want.title || '')), ct = normalize(c.title), rt = normalize(c.rawTitle || '');
  if (wt && !(ct.includes(wt) || wt.includes(ct) || rt.includes(wt))) s -= 5;   // si el título no cuadra, no es esa canción
  const raw = String(`${c.rawTitle || c.title} ${c.channel || ''}`).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wantRaw = normalize(`${want.title} ${want.artist}`);
  const cmp = x => normalize(cleanArtist(x)).replace(/\s+/g, ''), wa = cmp(want.artist), ca = cmp(c.artist), cch = cmp(c.channel);
  if (wa && wa.length >= 3 && normalize(c.artist) !== normalize(want.artist) && (ca === wa || cch === wa || (ca && (ca.includes(wa) || wa.includes(ca))) || (cch && cch.includes(wa)))) s += 1.5;
  for (const w of EXTRA_WORDS) if (raw.includes(w) && !wantRaw.includes(w)) s -= w === 'version' || w === 'mix' || w === 'hora' ? 0.8 : 2.5;
  if (/official audio|audio oficial|\(audio\)|\[audio\]/.test(raw)) s += 1.2;
  else if (/official (music )?video|video oficial|videoclip oficial/.test(raw)) s += 0.8;
  if (/ - topic$|vevo/.test(String(c.channel || '').toLowerCase())) s += 0.8;
  if (want.duration && c.duration) { const d = Math.abs(want.duration - c.duration); s -= d <= 6 ? 0 : Math.min(3, d / 25); }
  if (c.videoId && c.duration && (c.duration < 60 || c.duration > 900)) s -= 3;   // en YouTube: fuera vídeos cortos o de horas
  return s;
}
export function pickYouTubeVideo(list, want) {
  let best = null, bestS = 3;   // como mínimo, el título tiene que coincidir y algo más
  for (const c of list || []) { if (!c?.videoId) continue; const s = ytVideoScore(c, want); if (s > bestS) { best = c; bestS = s; } }
  return best;
}
export async function findYouTubeVideo(want, fetchFn = fetch, opts = {}) {
  if (want?.videoId) return want;
  const base = `${want.artist || ''} ${lyricsTitle(want.title || '')}`.trim();
  const seen = new Map();
  for (const q of [base, base + ' audio']) {
    const list = await (opts.ytKey ? searchYouTube(q, opts.ytKey, fetchFn) : searchYouTubeFree(q, fetchFn)).catch(() => []);
    for (const c of list) if (!seen.has(c.videoId)) seen.set(c.videoId, c);
    const best = pickYouTubeVideo([...seen.values()], want);
    if (best && ytVideoScore(best, want) >= 5.5) return best;   // muy claro: no hace falta otra búsqueda
  }
  return pickYouTubeVideo([...seen.values()], want);
}
export function rankForQuery(list, q) {
  return list.map((t, i) => ({ t, i, s: queryScore(t, q) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.t);
}
export async function searchAll(q, fetchFn = fetch, opts = {}) {
  const jobs = [searchAudius(q, fetchFn), searchDeezer(q, fetchFn), searchItunes(q, fetchFn)];
  if (opts.archive !== false) jobs.push(searchArchive(q, fetchFn), searchCcMixter(q, fetchFn));
  if (opts.ytKey) jobs.unshift(searchYouTube(q, opts.ytKey, fetchFn));
  else if (opts.ytFree !== false) jobs.unshift(searchYouTubeFree(q, fetchFn));
  if (opts.spToken) jobs.push(searchSpotify(q, opts.spToken, fetchFn));
  // 3.10: ninguna fuente lenta hace esperar a las demás más de 9 segundos
  const res = await Promise.allSettled(jobs.map(j => timeLimit(j, 9000)));
  if (res.every(x => x.status === 'rejected')) throw new Error('No hay conexión con los buscadores. Revisa tu conexión a internet.');
  return rankForQuery(mergeResults(res.map(x => x.status === 'fulfilled' ? x.value : []), !!opts.fullOnly), q);
}

// Enlaces para abrir la canción en las apps donde ya tienes la sesión iniciada
export function openInLinks(t) {
  const q = encodeURIComponent(`${t.artist || ''} ${t.title || ''}`.trim());
  return [
    { name: 'YouTube Music', url: `https://music.youtube.com/search?q=${q}` },
    { name: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` },
    { name: 'Spotify', url: `https://open.spotify.com/search/${q}` },
    { name: 'Amazon Music', url: `https://music.amazon.es/search/${q}` },
    { name: 'Apple Music', url: `https://music.apple.com/es/search?term=${q}` },
  ];
}

// Reconocimiento de canciones tipo Shazam con AudD (necesita clave propia)
export async function recognize(blob, apiToken, fetchFn = fetch) {
  // Sin clave AudD permite unas pocas consultas gratis al día; con clave no hay ese límite
  const fd = new FormData();
  if (apiToken) fd.append('api_token', apiToken);
  fd.append('return', 'apple_music,spotify');
  fd.append('file', blob, 'muestra.' + (blob.type.includes('mp4') ? 'm4a' : 'webm'));
  const r = await fetchFn('https://api.audd.io/', { method: 'POST', body: fd });
  const j = await r.json();
  if (j.status !== 'success') {
    if (j.error?.error_code === 901) throw new Error('Se han acabado los reconocimientos gratis de hoy. Mañana vuelve a funcionar, o pon una clave de AudD en Opciones avanzadas.');
    throw new Error(j.error?.error_message || 'No se pudo reconocer la canción');
  }
  const x = j.result;
  if (!x) return null;
  const am = x.apple_music || {}, sp = x.spotify || {};
  const artwork = am.artwork?.url ? am.artwork.url.replace('{w}', '600').replace('{h}', '600') : (sp.album?.images?.[0]?.url || '');
  return {
    id: 'rec:' + (am.isrc || sp.external_ids?.isrc || x.artist + x.title),
    title: x.title, artist: x.artist, album: x.album || am.albumName || '',
    duration: Math.round((am.durationInMillis || sp.duration_ms || 0) / 1000),
    artwork, source: 'Reconocida', full: false, needsMatch: true, downloadable: false,
    stream: am.previews?.[0]?.url || '',
  };
}

// Busca la mejor coincidencia para una canción importada (artista + título)
export function normalize(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, '').replace(/feat\..*$/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function score(cand, want) {
  const wt = normalize(want.title), wa = normalize(want.artist);
  const ct = normalize(cand.title), ca = normalize(cand.artist);
  let s = 0;
  if (ct === wt) s += 3; else if (ct.includes(wt) || wt.includes(ct)) s += 2;
  if (wa && (ca === wa)) s += 2; else if (wa && (ca.includes(wa) || wa.includes(ca))) s += 1;
  if (cand.full) s += 0.5;
  return s;
}
export async function matchTrack(want, fetchFn = fetch, opts = {}) {
  const list = (await searchAll(`${want.artist} ${want.title}`.trim(), fetchFn, opts).catch(() => [])).filter(c => !c.needsMatch && (c.full || !opts.fullOnly));
  // 3.10: que suene la canción que es: el título tiene que coincidir, el artista también (aunque esté
  // escrito junto o con "VEVO"), fuera covers, karaokes, directos y remezclas, y con la misma duración
  let best = null, bestS = 3.4;
  for (const c of list) {
    let s = ytVideoScore(c, { ...want, duration: 0 }) + (c.full ? 0.3 : 0);
    if (want.duration && c.duration) s -= Math.min(1.5, Math.abs(want.duration - c.duration) / 40);
    if (s > bestS) { best = c; bestS = s; }
  }
  return best;
}

// Letras sincronizadas de LRCLIB (base de datos abierta)
// Quita del título lo que estorba para buscar la letra: (Official Video), feat., Remastered, [Lyrics]...
export function lyricsTitle(t) {
  return String(t || '')
    .replace(/\s*[\(\[][^\)\]]*(official|video|audio|lyric|letra|remaster|live|en vivo|directo|feat|ft\.|hd|4k|visuali[sz]er|version|versión)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+-\s+(remaster(ed)?|live|en vivo|single|radio edit|\d{4} remaster).*$/i, '')
    .replace(/\s+(feat\.?|ft\.?|con)\s.+$/i, '')
    .replace(/\s{2,}/g, ' ').trim();
}

// Busca la letra en varios sitios gratuitos y sin clave: LRCLIB (con tiempos) y, si no está, lyrics.ovh
export async function fetchLyrics(track, fetchFn = fetch) {
  const title = lyricsTitle(track.title) || track.title;
  const artist = String(track.artist || '').split(/,|&| y | x | feat/i)[0].trim();
  const tryJson = async url => { try { const r = await fetchFn(url); return r.ok ? await r.json() : null; } catch { return null; } };
  // 1. LRCLIB exacto (con la duración para coger la versión buena)
  const p = new URLSearchParams({ track_name: title, artist_name: artist });
  if (track.duration) p.set('duration', String(Math.round(track.duration)));
  let j = await tryJson('https://lrclib.net/api/get?' + p);
  if (j && (j.syncedLyrics || j.plainLyrics)) return { ...j, from: 'LRCLIB' };
  // 2. LRCLIB buscando por artista y título, y luego solo por título
  for (const q of [`${artist} ${title}`, title]) {
    const arr = await tryJson('https://lrclib.net/api/search?q=' + encodeURIComponent(q.trim()));
    const ok = Array.isArray(arr) ? arr.filter(x => (x.syncedLyrics || x.plainLyrics) && (q === title ? !artist || (x.artistName || '').toLowerCase().includes(artist.toLowerCase().slice(0, 4)) : true)) : [];
    const best = pickLyrics(ok, track);
    if (best) return { ...best, from: 'LRCLIB' };
  }
  // 3. lyrics.ovh (letra sin tiempos; la app la reparte por la canción)
  if (artist) {
    const o = await tryJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`);
    const txt = o?.lyrics?.replace(/\r/g, '').replace(/^Paroles de la chanson.*\n/i, '').trim();
    if (txt) return { plainLyrics: txt, from: 'lyrics.ovh' };
  }
  return null;
}

// De varias letras posibles, la sincronizada cuya duración se parece más a la canción que suena
export function pickLyrics(arr, track) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const d = track?.duration || 0;
  const cost = x => (x.syncedLyrics ? 0 : 1000) + (d && x.duration ? Math.abs(x.duration - d) : 30);
  return arr.slice().sort((a, b) => cost(a) - cost(b))[0];
}

// ¿Tiene letra para karaoke? (preferiblemente sincronizada)
export async function hasLyrics(track, fetchFn = fetch) {
  const j = await fetchLyrics(track, fetchFn);
  return !!(j && (j.syncedLyrics || j.plainLyrics));
}

// Busca la carátula del álbum en el catálogo de Apple cuando la fuente no trae ninguna
// 3.9.1: ficha oficial de una canción (título, artista, álbum y carátula como en las tiendas de música)
export const cleanArtist = a => String(a || '').replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(/\s*\(?(official|oficial)\)?\s*$/i, '').trim();
export async function officialInfo(want, fetchFn = fetch, opts = {}) {
  const title = lyricsTitle(want.title || ''), artist = cleanArtist(want.artist);
  if (!title) return null;
  const q = `${artist} ${title}`.trim();
  const [dz, it] = await Promise.all([searchDeezer(q, fetchFn).catch(() => []), searchItunes(q, fetchFn).catch(() => [])]);
  const w = { title, artist }, wt = normalize(title);
  let best = null, bestS = opts.loose ? 2.9 : 3.4;
  const compact = x => normalize(x).replace(/\s+/g, ''), wa = compact(artist);
  for (const c of [...dz, ...it]) {
    const ct = normalize(c.title);
    if (!ct || !(ct === wt || ct.includes(wt) || wt.includes(ct))) continue;
    let s = score({ ...c, full: false }, w);
    const ca = compact(c.artist);
    if (wa && ca && normalize(c.artist) !== normalize(artist) && (ca === wa || (wa.length >= 4 && (ca.includes(wa) || wa.includes(ca))))) s += 1.5;   // "EstrellaPop" = "Estrella Pop"
    if (!artist) s += 1;
    if (want.duration && c.duration) s -= Math.min(2, Math.abs(want.duration - c.duration) / 30);
    if (/karaoke|cover|tribute|instrumental/i.test(`${c.title} ${c.artist} ${c.album}`) && !/karaoke|cover|tribute|instrumental/i.test(want.title || '')) s -= 3;
    if (c.artwork) s += 0.2;
    if (s > bestS) { best = c; bestS = s; }
  }
  return best ? { title: best.title, artist: best.artist, album: best.album || '', artwork: best.artwork || '' } : null;
}
// Lo que cambia entre la ficha que hay y la oficial (sin contar mayúsculas, tildes ni "(Official Video)")
export function profilePatch(t, o) {
  if (!o) return null;
  const p = {};
  if (o.title && normalize(o.title) !== normalize(t.title)) p.title = o.title;
  else if (o.title && o.title !== t.title && /official|oficial|video|audio|lyrics|letra/i.test(t.title || '')) p.title = o.title;
  if (o.artist && normalize(o.artist) !== normalize(t.artist)) p.artist = o.artist;
  if (o.album && normalize(o.album) !== normalize(t.album)) p.album = o.album;
  if (o.artwork && (!t.artwork || /ytimg\.com|placeholder/i.test(t.artwork))) p.artwork = o.artwork;
  return Object.keys(p).length ? p : null;
}
export async function findCover(want, fetchFn = fetch) {
  try {
    const list = await searchItunes(`${want.artist} ${want.title}`.trim(), fetchFn);
    let best = null, bestS = 1.9;
    for (const c of list) { const s = score(c, want); if (s > bestS && c.artwork) { best = c; bestS = s; } }
    return best ? { artwork: best.artwork, album: best.album } : null;
  } catch { return null; }
}

// Todas las canciones de un álbum (Deezer, sin clave). Se marcan para buscar la versión completa al sonar.
export async function albumTracks(albumId, base = {}, fetchFn = fetch) {
  const id = String(albumId).replace(/^dz:/, '');
  const url = `https://api.deezer.com/album/${id}/tracks?limit=100`;
  let j;
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); j = await r.json(); }
  catch (e) { if (typeof document === 'undefined') throw new Error('Deezer no responde'); j = await jsonp(url + '&output=jsonp'); }
  return (j.data || []).map(t => ({
    id: 'dz:' + t.id, title: t.title_short || t.title, artist: t.artist?.name || base.artist || '',
    album: base.album || '', albumId: 'dz:' + id, artwork: base.artwork || '', duration: t.duration || 0,
    stream: t.preview || '', source: 'Vista previa 30 s', full: false, needsMatch: true, downloadable: false,
  }));
}

// Versión ligera de las carátulas para el modo de ahorro de datos
export function smallArtwork(url) {
  return (url || '').replace('600x600bb', '200x200bb').replace('1000x1000', '250x250').replace('480x480', '150x150');
}

// Lista de éxitos de Deezer (sin clave): se usa en el juego "Adivina la canción"
export async function chartTracks(fetchFn = fetch) {
  const url = 'https://api.deezer.com/chart/0/tracks?limit=60';
  let j;
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); j = await r.json(); }
  catch (e) { if (typeof document === 'undefined') throw new Error('Deezer no responde'); j = await jsonp(url + '&output=jsonp'); }
  return (j.data || []).filter(t => t.preview).map(t => ({ title: t.title_short || t.title, artist: t.artist?.name || '', stream: t.preview, artwork: t.album?.cover_big || '' }));
}

// Lista de YouTube o YouTube Music sin clave (servidores públicos Piped e Invidious): solo títulos y artistas
export async function ytPlaylistFree(id, fetchFn = fetch) {
  for (const base of PIPED) {
    try {
      const j = await getJSON(`${base}/playlists/${encodeURIComponent(id)}`, fetchFn, 9000);
      const items = (j.relatedStreams || []).map(v => { const c = cleanYTTitle(v.title || '', v.uploaderName || ''); return { title: c.title, artist: c.artist, duration: v.duration || 0 }; });
      if (items.length) return { name: j.name || 'YouTube', items };
    } catch {}
  }
  for (const base of INVIDIOUS) {
    try {
      const j = await getJSON(`${base}/api/v1/playlists/${encodeURIComponent(id)}`, fetchFn, 9000);
      const items = (j.videos || []).map(v => { const c = cleanYTTitle(v.title || '', v.author || ''); return { title: c.title, artist: c.artist, duration: v.lengthSeconds || 0 }; });
      if (items.length) return { name: j.title || 'YouTube', items };
    } catch {}
  }
  return null;
}

// Vídeos musicales completos con licencia libre (Internet Archive): se pueden ver y descargar en MP4
export async function searchArchiveVideos(q, fetchFn = fetch) {
  const query = `(${q}) AND mediatype:(movies) AND (subject:(music OR musica OR "music video" OR concert OR concierto) OR collection:(musicvideos OR concerts)) AND licenseurl:*`;
  const j = await getJSON(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&rows=8&output=json`, fetchFn, 9000);
  const docs = j.response?.docs || [];
  const per = await Promise.allSettled(docs.map(async d => {
    const m = await getJSON(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`, fetchFn, 9000);
    const vids = (m.files || []).filter(f => /\.(mp4|webm|ogv)$/i.test(f.name || '') && !/thumb|sample/i.test(f.name));
    const f = vids.find(x => /\.mp4$/i.test(x.name) && /h\.?264|mpeg4|512kb/i.test(x.format || x.name)) || vids.find(x => /\.mp4$/i.test(x.name)) || vids[0];
    if (!f) return [];
    const url = `https://archive.org/download/${encodeURIComponent(d.identifier)}/${f.name.split('/').map(encodeURIComponent).join('/')}`;
    const len = String(f.length || '').includes(':') ? f.length.split(':').reduce((a, x) => a * 60 + +x, 0) : Math.round(+f.length || 0);
    return [{
      id: `iav:${d.identifier}`, title: [].concat(d.title || m.metadata?.title || d.identifier)[0], artist: [].concat(d.creator || m.metadata?.creator || '')[0] || '',
      album: 'Vídeo', duration: len, artwork: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
      stream: url, download: url, videoUrl: url, video: true, videoSize: +f.size || 0, license: [].concat(d.licenseurl || '')[0],
      source: 'Internet Archive', full: true, downloadable: true, fileExport: true,
    }];
  }));
  return per.flatMap(x => x.status === 'fulfilled' ? x.value : []);
}

// ---------- 3.6: traducir la letra a tu idioma (servicio gratuito sin clave; se guarda para no repetir) ----------
export async function translateLines(lines, to = 'es', fetchFn = fetch) {
  const out = new Array(lines.length).fill(''); let src = '';
  const idx = lines.map((t, i) => [String(t || '').trim(), i]).filter(([t]) => t);
  // Bloques pequeños para no pasarse del tamaño de una petición
  const chunks = []; let cur = [];
  for (const it of idx) { if (cur.length && (cur.reduce((a, [t]) => a + t.length + 1, 0) + it[0].length > 1200)) { chunks.push(cur); cur = []; } cur.push(it); }
  if (cur.length) chunks.push(cur);
  for (const ch of chunks) {
    const q = ch.map(([t]) => t).join('\n');
    const r = await fetchFn(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(q)}`);
    if (!r.ok) throw new Error('No se pudo traducir');
    const j = await r.json();
    src = src || j[2] || '';
    const parts = (j[0] || []).map(x => x[0]).join('').split('\n');
    ch.forEach(([, i], k) => { out[i] = (parts[k] || '').trim(); });
  }
  return { lines: out, from: src, same: src && src.split('-')[0] === to.split('-')[0] };
}
