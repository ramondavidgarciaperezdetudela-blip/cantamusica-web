// Inicio: éxitos, lanzamientos, artistas, radio de una canción, emisoras en directo,
// historial del mes, racha de días, fichas y código para pasar las listas a otro móvil.
// Todo sin claves ni cuentas: Deezer (catálogo público) y Radio Browser (emisoras libres).
import { jsonp } from './sources.js';

const DZ = 'https://api.deezer.com';
async function deezer(path, fetchFn = fetch) {
  const url = DZ + path;
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); const j = await r.json(); if (j.error) throw new Error(); return j; }
  catch (e) {
    if (typeof document === 'undefined') throw new Error('Deezer no responde');
    return jsonp(url + (url.includes('?') ? '&' : '?') + 'output=jsonp');
  }
}

// Ficha de canción del catálogo: al darle a Play la app busca la versión completa
export function dzTrack(t, base = {}) {
  return {
    id: 'dz:' + t.id, title: t.title_short || t.title, artist: t.artist?.name || base.artist || '',
    album: t.album?.title || base.album || '', albumId: t.album?.id ? 'dz:' + t.album.id : (base.albumId || ''),
    artwork: t.album?.cover_xl || t.album?.cover_big || base.artwork || '', duration: t.duration || 0,
    artistId: t.artist?.id || base.artistId || 0,
    stream: t.preview || '', source: 'Se busca completa', full: false, needsMatch: true, downloadable: false,
  };
}

export async function topTracks(fetchFn = fetch, limit = 50) {
  const j = await deezer(`/chart/0/tracks?limit=${limit}`, fetchFn);
  return (j.data || []).map((t, i) => ({ ...dzTrack(t), rank: i + 1 }));
}
export async function popularArtists(fetchFn = fetch, limit = 20) {
  const j = await deezer(`/chart/0/artists?limit=${limit}`, fetchFn);
  return (j.data || []).map((a, i) => ({ id: a.id, name: a.name, picture: a.picture_big || a.picture_medium || '', rank: i + 1 }));
}
export async function featuredReleases(fetchFn = fetch, limit = 20) {
  let list = [];
  try { list = (await deezer(`/editorial/0/releases?limit=${limit}`, fetchFn)).data || []; } catch {}
  if (!list.length) list = (await deezer(`/chart/0/albums?limit=${limit}`, fetchFn)).data || [];
  return list.map(a => ({ id: 'dz:' + a.id, title: a.title, artist: a.artist?.name || '', artwork: a.cover_xl || a.cover_big || '', date: a.release_date || '' }));
}
export async function artistTop(artistId, fetchFn = fetch, limit = 20) {
  const j = await deezer(`/artist/${artistId}/top?limit=${limit}`, fetchFn);
  return (j.data || []).map(t => dzTrack(t));
}
export async function artistReleases(artistId, fetchFn = fetch, limit = 5) {
  const j = await deezer(`/artist/${artistId}/albums?limit=25`, fetchFn);
  return (j.data || []).sort((a, b) => String(b.release_date).localeCompare(String(a.release_date))).slice(0, limit)
    .map(a => ({ id: 'dz:' + a.id, title: a.title, artwork: a.cover_big || a.cover_medium || '', date: a.release_date || '' }));
}
export async function findArtist(name, fetchFn = fetch) {
  const j = await deezer(`/search/artist?limit=1&q=${encodeURIComponent(name)}`, fetchFn);
  const a = (j.data || [])[0];
  return a ? { id: a.id, name: a.name, picture: a.picture_big || '' } : null;
}

// Radio de una canción: canciones parecidas que no se acaban (radio del artista y de artistas afines)
export async function songRadio(track, fetchFn = fetch, limit = 40) {
  let id = track.artistId;
  if (!id && track.artist) id = (await findArtist(track.artist, fetchFn))?.id;
  if (!id) throw new Error('No encuentro canciones parecidas');
  let list = [];
  try { list = ((await deezer(`/artist/${id}/radio?limit=${limit}`, fetchFn)).data || []).map(t => dzTrack(t)); } catch {}
  if (list.length < 10) {
    try {
      const rel = ((await deezer(`/artist/${id}/related?limit=5`, fetchFn)).data || []).slice(0, 5);
      for (const a of rel) { try { list.push(...(await artistTop(a.id, fetchFn, 5))); } catch {} }
    } catch {}
  }
  const key = t => (t.artist + '|' + t.title).toLowerCase();
  const seen = new Set([key(track)]);
  return shuffleList(list.filter(t => !seen.has(key(t)) && seen.add(key(t)))).slice(0, limit);
}
export function shuffleList(a, rnd = Math.random) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Emisoras de radio en directo (Radio Browser: directorio libre y gratuito)
const RB = ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://de2.api.radio-browser.info'];
export function stationTrack(s) {
  return {
    id: 'radio:' + (s.stationuuid || s.url), title: (s.name || 'Emisora').trim(), artist: [s.country, (s.tags || '').split(',')[0]].filter(Boolean).join(' · '),
    artwork: s.favicon || '', stream: s.url_resolved || s.url, source: 'En directo', full: true, live: true, downloadable: false,
  };
}
export async function liveStations({ q = '', country = '', tag = '', limit = 30 } = {}, fetchFn = fetch) {
  const p = new URLSearchParams({ limit: String(limit), hidebroken: 'true', order: 'clickcount', reverse: 'true' });
  if (q) p.set('name', q); if (country) p.set('countrycode', country); if (tag) p.set('tag', tag);
  let lastErr;
  for (const host of RB) {
    try {
      const r = await fetchFn(`${host}/json/stations/search?${p}`); if (!r.ok) throw new Error('HTTP ' + r.status);
      const list = await r.json();
      // Solo emisoras que el reproductor del móvil abre bien (MP3 o AAC, con https)
      return list.filter(s => (s.url_resolved || s.url) && !s.hls && /^(MP3|AAC\+?|OGG)$/i.test(s.codec || 'MP3') && /^https:/.test(s.url_resolved || s.url)).map(stationTrack);
    } catch (e) { lastErr = e; }
  }
  throw new Error('No se pudo cargar la lista de emisoras' + (lastErr ? '' : ''));
}

// Historial: lo escuchado en los últimos 31 días
export const MONTH_MS = 31 * 864e5;
export function addHistory(hist, t, now = Date.now()) {
  if (!t || t.live) return hist;
  const last = hist[hist.length - 1];
  if (last && last.id === t.id && now - last.at < 60000) return hist;
  const { stream, previewStream, ...keep } = t;
  const out = hist.filter(h => now - h.at < MONTH_MS);
  out.push({ ...keep, at: now });
  return out.slice(-1500);
}
export function monthStats(hist, now = Date.now()) {
  const recent = hist.filter(h => now - h.at < MONTH_MS);
  const by = new Map();
  for (const h of recent) { const k = h.id; const e = by.get(k) || { track: h, plays: 0 }; e.plays++; e.track = h; by.set(k, e); }
  const top = [...by.values()].sort((a, b) => b.plays - a.plays);
  const artists = new Map(); for (const h of recent) if (h.artist) artists.set(h.artist, (artists.get(h.artist) || 0) + 1);
  return { plays: recent.length, songs: by.size, top, artists: [...artists.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) };
}

// Racha de días seguidos escuchando música (sin límite)
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dayDiff(a, b) { return Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5); }
export function touchStreak(st, today = dayKey()) {
  st = { current: 0, best: 0, last: '', total: 0, ...(st || {}) };
  if (st.last === today) return { ...st, changed: false };
  const gap = st.last ? dayDiff(st.last, today) : 99;
  const current = gap === 1 ? st.current + 1 : 1;
  return { current, best: Math.max(st.best, current), last: today, total: st.total + 1, changed: true };
}
export function streakAlive(st, today = dayKey()) {
  if (!st?.last) return 0;
  return dayDiff(st.last, today) <= 1 ? st.current : 0;
}

// Fichas: se ganan escuchando, cantando, jugando y manteniendo la racha
export const LEVELS = [[0, 'Bronce'], [100, 'Plata'], [300, 'Oro'], [700, 'Platino'], [1500, 'Diamante'], [3000, 'Leyenda']];
export function levelOf(chips) { let l = LEVELS[0]; for (const x of LEVELS) if (chips >= x[0]) l = x; const i = LEVELS.indexOf(l); return { name: l[1], next: LEVELS[i + 1]?.[0] ?? null, min: l[0] }; }
export function award(st, n, reason, now = Date.now()) {
  st = { chips: 0, log: [], ...(st || {}) };
  return { ...st, chips: st.chips + n, log: [...st.log, { n, reason, at: now }].slice(-50) };
}
// Código de jugador para el ranking con amigos: nombre y fichas con una comprobación sencilla
function sum(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 46656).toString(36).padStart(3, '0'); }
export function playerCode(name, chips) {
  const n = encodeURIComponent((name || 'Yo').slice(0, 20));
  return `CMF-${n}-${chips}-${sum(n + chips)}`;
}
export function readPlayerCode(code) {
  const m = /^CMF-(.+)-(\d+)-([0-9a-z]{3})$/.exec(String(code || '').trim());
  if (!m || sum(m[1] + m[2]) !== m[3]) return null;
  return { name: decodeURIComponent(m[1]), chips: +m[2] };
}
export function rankTable(me, friends) {
  return [{ ...me, me: true }, ...(friends || [])].sort((a, b) => b.chips - a.chips).map((p, i) => ({ ...p, pos: i + 1 }));
}

// Código para pasar las listas a otro móvil: las listas comprimidas en un texto que se copia o se lee con QR
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 3) { const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < bytes.length ? B64[n >> 6 & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : ''); } return s; }
function fromB64(s) { const out = []; for (let i = 0; i < s.length; i += 4) { const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63); out.push(n >> 16 & 255); if (i + 2 < s.length) out.push(n >> 8 & 255); if (i + 3 < s.length) out.push(n & 255); } return new Uint8Array(out); }
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export function slimLists(playlists) {
  return playlists.filter(p => p.tracks.length || p.kind !== 'fav').map(p => ({
    n: p.name, k: p.kind === 'fav' ? 'f' : undefined,
    t: p.tracks.filter(t => !t.local && !t.recording).map(t => [t.title, t.artist || '', t.videoId || (/^(au|ia|cc):/.test(t.id) ? t.id : ''), t.album || ''].map(x => x || '')),
  }));
}
export async function encodeLists(playlists) {
  const json = JSON.stringify({ v: 1, p: slimLists(playlists) });
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') return 'CM1' + toB64(await pipe(bytes, new CompressionStream('deflate-raw')));
  return 'CM0' + toB64(bytes);
}
export async function decodeLists(code) {
  code = String(code || '').replace(/\s+/g, '');
  const m = /CM([01])([A-Za-z0-9_-]+)/.exec(code); if (!m) throw new Error('Ese código no es de RITMO');
  let bytes = fromB64(m[2]);
  if (m[1] === '1') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  return (data.p || []).map(p => ({
    name: p.n, kind: p.k === 'f' ? 'fav' : undefined,
    tracks: p.t.map(([title, artist, ref, album]) => {
      const base = { title, artist, album, artwork: '' };
      if (ref && /^[\w-]{11}$/.test(ref)) return { ...base, id: 'yt:' + ref, videoId: ref, source: 'YouTube', full: true };
      return { ...base, id: 'm:' + (artist + '|' + title).toLowerCase(), source: 'Se busca completa', full: false, needsMatch: true, downloadable: false };
    }),
  }));
}
// Une las listas recibidas con las que ya hay (por nombre), sin repetir canciones
export function mergeLists(mine, incoming, newId = () => 'pl-' + Math.random().toString(36).slice(2)) {
  const key = t => (t.artist + '|' + t.title).toLowerCase();
  let addedLists = 0, addedSongs = 0;
  for (const inc of incoming) {
    let pl = mine.find(p => inc.kind === 'fav' ? p.kind === 'fav' : (p.kind !== 'fav' && p.name === inc.name));
    if (!pl) { pl = { id: newId(), name: inc.name, tracks: [], created: Date.now(), ...(inc.kind ? { kind: inc.kind } : {}) }; mine.push(pl); addedLists++; }
    const have = new Set(pl.tracks.map(key));
    for (const t of inc.tracks) if (!have.has(key(t))) { pl.tracks.push(t); have.add(key(t)); addedSongs++; }
  }
  return { lists: addedLists, songs: addedSongs };
}

// ---------- 2.6: resumen del año, canciones irresistibles, estilos, regalos de racha y mezcla de gustos ----------
const pad2 = n => String(n).padStart(2, '0');
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
function slimT(t) {
  const o = {}; for (const k of ['id', 'title', 'artist', 'album', 'albumId', 'artwork', 'videoId', 'source', 'full', 'downloadable', 'needsMatch', 'duration', 'artistId', 'local']) if (t[k] !== undefined && t[k] !== '') o[k] = t[k];
  return o;
}
// Cuenta para siempre las veces que suena cada canción, mes a mes (el historial normal solo guarda 31 días)
export function addStat(st, t, now = Date.now()) {
  st = st && st.songs ? st : { songs: {}, months: {} };
  if (!t || t.live) return st;
  const ym = monthKey(new Date(now));
  const s = st.songs[t.id] || (st.songs[t.id] = { n: 0, m: {} });
  s.t = slimT(t); s.n++; s.m[ym] = (s.m[ym] || 0) + 1; s.last = now;
  const M = st.months[ym] || (st.months[ym] = { plays: 0, secs: 0 }); M.plays++;
  const ids = Object.keys(st.songs);
  if (ids.length > 4000) ids.sort((a, b) => st.songs[a].n - st.songs[b].n || st.songs[a].last - st.songs[b].last).slice(0, ids.length - 4000).forEach(id => delete st.songs[id]);
  return st;
}
export function addListenTime(st, secs, now = Date.now()) {
  st = st && st.songs ? st : { songs: {}, months: {} };
  const ym = monthKey(new Date(now));
  const M = st.months[ym] || (st.months[ym] = { plays: 0, secs: 0 }); M.secs += Math.max(0, secs);
  return st;
}
// Al estrenar la versión se aprovecha lo que ya había en el historial del mes
export function statsFromHistory(hist) { let st = { songs: {}, months: {} }; for (const h of hist || []) st = addStat(st, h, h.at); return st; }
// period: "2026" (año) o "2026-12" (mes)
export function summary(st, period) {
  st = st && st.songs ? st : { songs: {}, months: {} };
  const inP = k => period === 'all' ? true : period.length === 4 ? k.startsWith(period + '-') : k === period;
  const top = [];
  for (const s of Object.values(st.songs)) { let n = 0; for (const [k, v] of Object.entries(s.m)) if (inP(k)) n += v; if (n) top.push({ track: s.t, plays: n, total: s.n }); }
  top.sort((a, b) => b.plays - a.plays);
  const artists = new Map(); for (const x of top) if (x.track.artist) artists.set(x.track.artist, (artists.get(x.track.artist) || 0) + x.plays);
  const months = Object.entries(st.months).filter(([k]) => inP(k)).sort().map(([ym, v]) => ({ ym, plays: v.plays, minutes: Math.round(v.secs / 60) }));
  const plays = top.reduce((a, x) => a + x.plays, 0);
  const minutes = months.reduce((a, m) => a + m.minutes, 0);
  const topMonth = months.slice().sort((a, b) => b.plays - a.plays)[0] || null;
  return { period, plays, minutes, songs: top.length, top, artists: [...artists.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })), months, topMonth };
}
export function periods(st) {
  const ms = Object.keys(st?.months || {}).sort().reverse();
  return { years: [...new Set(ms.map(m => m.slice(0, 4)))], months: ms };
}
// Canciones irresistibles: las que no paras de poner (3 veces o más en los últimos 31 días)
export function irresistible(hist, now = Date.now(), min = 3) {
  const by = new Map();
  for (const h of hist || []) { if (now - h.at > MONTH_MS) continue; const e = by.get(h.id) || { track: h, plays: 0, last: 0 }; e.plays++; e.track = h; e.last = Math.max(e.last, h.at); by.set(h.id, e); }
  return [...by.values()].filter(e => e.plays >= min).sort((a, b) => b.plays - a.plays || b.last - a.last).slice(0, 20);
}
// Racha sin límite: cada 500 días seguidos hay un regalo
export const GIFT_EVERY = 500;
export const daysToGift = cur => GIFT_EVERY - (cur % GIFT_EVERY || 0);
export function giftReached(prev, cur) { return cur > 0 && Math.floor(cur / GIFT_EVERY) > Math.floor((prev || 0) / GIFT_EVERY) ? Math.floor(cur / GIFT_EVERY) : 0; }
export const GIFTS = [
  { id: 'confeti', name: 'Lluvia de confeti' },
  { id: 'aurora', name: 'Luces de aurora' },
  { id: 'estrellas', name: 'Cielo de estrellas' },
];
export const giftFor = n => GIFTS[(n - 1) % GIFTS.length];
// Estilos destacados (géneros del catálogo público de Deezer)
export async function genres(fetchFn = fetch) {
  const j = await deezer('/genre', fetchFn);
  return (j.data || []).filter(g => g.id).map(g => ({ id: g.id, name: g.name, picture: g.picture_big || g.picture_medium || '' }));
}
export async function genreTop(id, fetchFn = fetch, limit = 40) {
  const j = await deezer(`/chart/${id}/tracks?limit=${limit}`, fetchFn);
  return (j.data || []).map((t, i) => ({ ...dzTrack(t), rank: i + 1 }));
}
// Mezcla de gustos: intercala tus canciones favoritas con las de tus amigos, sin repetir
export function blendTastes(lists, max = 60) {
  const key = t => ((t.artist || '') + '|' + t.title).toLowerCase();
  const seen = new Set(), out = [];
  const n = Math.max(0, ...lists.map(l => l.length));
  for (let i = 0; i < n && out.length < max; i++) for (const l of lists) { const t = l[i]; if (t && !seen.has(key(t))) { seen.add(key(t)); out.push(t); if (out.length >= max) break; } }
  return out;
}

// ---------- 2.6: mejores álbumes, playlists y artistas, cuentas a seguir y podcasts ----------
export async function topAlbums(fetchFn = fetch, limit = 20) {
  const j = await deezer(`/chart/0/albums?limit=${limit}`, fetchFn);
  return (j.data || []).map((a, i) => ({ id: 'dz:' + a.id, title: a.title, artist: a.artist?.name || '', artwork: a.cover_xl || a.cover_big || '', rank: i + 1 }));
}
export async function topPlaylists(fetchFn = fetch, limit = 20) {
  const j = await deezer(`/chart/0/playlists?limit=${limit}`, fetchFn);
  return (j.data || []).map(p => ({ id: p.id, title: p.title, picture: p.picture_xl || p.picture_big || '', count: p.nb_tracks || 0, by: p.user?.name || '' }));
}
export async function playlistTracks(id, fetchFn = fetch, limit = 50) {
  const j = await deezer(`/playlist/${id}/tracks?limit=${limit}`, fetchFn);
  return (j.data || []).map(t => dzTrack(t));
}
// Cuentas a seguir: artistas parecidos a los que más escuchas (sin cuentas: se guardan en el móvil)
export async function suggestFollows(artistNames, follows, fetchFn = fetch, limit = 12) {
  const have = new Set((follows || []).map(f => f.id));
  const out = [], seen = new Set();
  for (const name of artistNames.slice(0, 3)) {
    try {
      const a = await findArtist(name, fetchFn); if (!a) continue;
      if (!have.has(a.id) && !seen.has(a.id)) { seen.add(a.id); out.push({ ...a, why: 'Lo escuchas mucho' }); }
      const j = await deezer(`/artist/${a.id}/related?limit=8`, fetchFn);
      for (const r of j.data || []) if (!have.has(r.id) && !seen.has(r.id)) { seen.add(r.id); out.push({ id: r.id, name: r.name, picture: r.picture_big || r.picture_medium || '', fans: r.nb_fan || 0, why: 'Parecido a ' + a.name }); }
    } catch {}
  }
  return out.slice(0, limit);
}
// Podcasts: la lista de Deezer y los episodios completos del catálogo público de Apple (sin claves)
export async function topPodcasts(fetchFn = fetch, limit = 20) {
  const j = await deezer(`/chart/0/podcasts?limit=${limit}`, fetchFn);
  return (j.data || []).map(p => ({ id: 'dzp:' + p.id, title: p.title, picture: p.picture_xl || p.picture_big || '', desc: p.description || '' }));
}
async function itunes(url, fetchFn) {
  try { const r = await fetchFn(url); if (!r.ok) throw new Error(); return await r.json(); }
  catch (e) { if (typeof document === 'undefined') throw new Error('iTunes no responde'); return jsonp(url); }
}
export async function searchPodcasts(q, fetchFn = fetch, limit = 12) {
  const j = await itunes(`https://itunes.apple.com/search?media=podcast&entity=podcast&country=es&limit=${limit}&term=${encodeURIComponent(q)}`, fetchFn);
  return (j.results || []).map(p => ({ id: 'itp:' + p.collectionId, itunesId: p.collectionId, title: p.collectionName, author: p.artistName || '', picture: p.artworkUrl600 || p.artworkUrl100 || '' }));
}
export async function podcastEpisodes(pod, fetchFn = fetch, limit = 25) {
  let id = pod.itunesId;
  if (!id) { const r = await searchPodcasts(pod.title, fetchFn, 1); id = r[0]?.itunesId; if (!id) return []; }
  const j = await itunes(`https://itunes.apple.com/lookup?id=${id}&entity=podcastEpisode&country=es&limit=${limit}`, fetchFn);
  return (j.results || []).filter(e => e.wrapperType === 'podcastEpisode' && e.episodeUrl).map(e => ({
    id: 'pod:' + e.trackId, title: e.trackName, artist: e.collectionName || pod.title, album: 'Podcast', artwork: e.artworkUrl600 || pod.picture || '',
    duration: Math.round((e.trackTimeMillis || 0) / 1000), stream: e.episodeUrl, source: 'Podcast', full: true, podcast: true, downloadable: false, date: (e.releaseDate || '').slice(0, 10),
  }));
}

// ---------- 3.1: menú de rachas y premium ----------
// Cada 60 días de racha se elige un premio: 7 días de premium o 50 fichas. 2000 fichas se cambian por premium.
export const STREAK_PRIZE_EVERY = 60, PRIZE_PREMIUM_DAYS = 7, PRIZE_CHIPS = 50;
export const CHIPS_FOR_PREMIUM = 2000, CHIPS_PREMIUM_DAYS = 7, PROMO_DAYS = 6;
export function streakPrizesDue(best, claimed = 0) { return Math.max(0, Math.floor((best || 0) / STREAK_PRIZE_EVERY) - claimed); }
export const daysToPrize = cur => STREAK_PRIZE_EVERY - ((cur || 0) % STREAK_PRIZE_EVERY);
export function addPremium(pr, days, why, now = Date.now()) {
  pr = { until: 0, log: [], used: [], ...(pr || {}) };
  const from = Math.max(now, pr.until || 0);
  return { ...pr, until: from + days * 864e5, log: [...pr.log, { days, why, at: now }].slice(-30) };
}
export const premiumOn = (pr, now = Date.now()) => !!pr && (pr.until || 0) > now;
export const premiumDaysLeft = (pr, now = Date.now()) => premiumOn(pr, now) ? Math.ceil((pr.until - now) / 864e5) : 0;

// Códigos de promoción: RITMO-XXXXXX-YYYYYY. Llevan los días de premium y una firma, así que no vale inventarse uno.
// Se usan una sola vez en cada móvil. Con tools/generar-codigo.mjs se crean los de pago cuando haya cobro.
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PROMO_KEY = 'ritmo-premium-2026-v1';
function sig(payload) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (const ch of PROMO_KEY + '|' + payload + '|' + PROMO_KEY) {
    const c = ch.charCodeAt(0);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ (c + 131), 0x5bd1e995) >>> 0; b ^= b >>> 15;
  }
  let n = (a ^ Math.imul(b, 2654435761)) >>> 0, m = (b + a * 7) >>> 0, out = '';
  for (let i = 0; i < 6; i++) { out += ALPHA[(i % 2 ? m : n) % 32]; if (i % 2) m = Math.floor(m / 32); else n = Math.floor(n / 32); }
  return out;
}
export function makePromoCode(days, nonce = Math.floor(Math.random() * 32 ** 4)) {
  days = Math.max(1, Math.min(31 * 12, Math.round(days)));
  const d = ALPHA[Math.floor(days / 32) % 32] + ALPHA[days % 32];
  let r = ''; for (let i = 0, x = nonce; i < 4; i++) { r += ALPHA[x % 32]; x = Math.floor(x / 32); }
  const p = d + r;
  return `RITMO-${p}-${sig(p)}`;
}
export function readPromoCode(code) {
  const m = String(code || '').toUpperCase().replace(/[\s_]/g, '').match(/^(?:RITMO-?)?([2-9A-Z]{6})-?([2-9A-Z]{6})$/);
  if (!m || sig(m[1]) !== m[2]) return null;
  const days = ALPHA.indexOf(m[1][0]) * 32 + ALPHA.indexOf(m[1][1]);
  return days > 0 ? { days, id: m[1], code: `RITMO-${m[1]}-${m[2]}` } : null;
}

// ---------- 3.6: ideas de los resúmenes de fin de año de otras apps, hechas a nuestra manera ----------
// Estado musical: según cómo repartes tu tiempo entre artistas
export function soundStatus(s) {
  const a = s?.artists || [], tot = a.reduce((x, y) => x + y.n, 0);
  if (!tot) return null;
  const p1 = a[0].n / tot, p2 = (a[1]?.n || 0) / tot;
  if (a.length >= 12 && p1 < 0.12) return { id: 'explorador', name: 'Corazón explorador', text: 'No te casas con nadie: siempre estás descubriendo artistas nuevos.' };
  if (p2 && p1 - p2 < 0.08 && p1 + p2 >= 0.4) return { id: 'triangulo', name: 'Triángulo amoroso', text: `Tu corazón está dividido entre ${a[0].name} y ${a[1].name}.` };
  if (p1 >= 0.45) return { id: 'fiel', name: 'Amor fiel', text: `${a[0].name} se lleva casi todo tu tiempo. Eso es fidelidad.` };
  if (a.length <= 4) return { id: 'pocos', name: 'Pocos pero buenos', text: 'Tienes un círculo pequeño de artistas y no lo cambias.' };
  return { id: 'equilibrio', name: 'Gusto equilibrado', text: `Repartes tu tiempo, aunque ${a[0].name} va un poco por delante.` };
}
// Tu año como un libro: un título hecho con tu música
const BOOK_A = ['Crónica de', 'El misterio de', 'Las noches de', 'El viaje de', 'La leyenda de', 'Memorias de', 'El verano de', 'Todo sobre'];
const BOOK_B = ['una voz que no se callaba', 'mil canciones repetidas', 'un estribillo eterno', 'los auriculares puestos', 'un corazón con ritmo', 'la última canción de la noche'];
export function yearBook(s) {
  if (!s?.plays) return null;
  const seed = [...(s.top[0]?.track.title || '') + (s.artists[0]?.name || '')].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381);
  const art = s.artists[0]?.name;
  const title = art && seed % 2 ? `${BOOK_A[seed % BOOK_A.length]} ${art}` : `${BOOK_A[seed % BOOK_A.length]} ${BOOK_B[(seed >> 3) % BOOK_B.length]}`;
  const chapters = s.top.slice(0, 3).map((x, i) => `Capítulo ${i + 1}: ${x.track.title}`);
  return { title, chapters };
}
// Máquina del tiempo: cómo ha cambiado tu gusto (por años y, si solo hay uno, por meses)
export function timeMachine(st) {
  const keys = Object.keys(st?.months || {}).sort();
  const years = [...new Set(keys.map(k => k.slice(0, 4)))];
  const byYear = years.length > 1;
  const steps = byYear ? years : keys.slice(-12);
  return steps.map(p => { const s = summary(st, p); return { period: p, artist: s.artists[0]?.name || '', song: s.top[0]?.track || null, plays: s.plays, minutes: s.minutes }; }).filter(x => x.plays);
}
// Trivial de tu año: preguntas con tus propios datos
export function yearTrivia(s, rnd = Math.random) {
  const qs = [];
  const opts = (right, pool) => { const o = [right, ...pool.filter(x => x && x !== right).sort(() => rnd() - 0.5).slice(0, 3)]; return o.sort(() => rnd() - 0.5); };
  const arts = (s?.artists || []).map(a => a.name), songs = (s?.top || []).map(x => x.track.title);
  const fill = ['Bad Bunny', 'Taylor Swift', 'Rosalía', 'Coldplay', 'Shakira', 'Queen', 'Aitana', 'Dua Lipa'];
  if (arts.length) qs.push({ q: '¿Cuál ha sido tu artista más escuchado?', right: arts[0], options: opts(arts[0], [...arts.slice(1), ...fill]) });
  if (songs.length >= 2) qs.push({ q: '¿Qué canción has puesto más veces?', right: songs[0], options: opts(songs[0], songs.slice(1)) });
  if (s?.topMonth) { const m = s.topMonth.ym; const ms = (s.months || []).map(x => x.ym); qs.push({ q: '¿En qué mes escuchaste más música?', right: m, options: opts(m, ms.length > 3 ? ms : ['2026-01', '2026-04', '2026-07', '2026-10', ...ms]), month: true }); }
  if (s?.top?.[0]) { const n = s.top[0].plays; const nums = [n, n + 3, Math.max(1, n - 2), n * 2 + 1].map(String); qs.push({ q: `¿Cuántas veces sonó "${s.top[0].track.title}"?`, right: String(n), options: opts(String(n), nums) }); }
  if (arts.length >= 3) qs.push({ q: '¿Quién fue tu artista número 3?', right: arts[2], options: opts(arts[2], [...arts.slice(0, 2), ...arts.slice(3), ...fill]) });
  return qs;
}
// Tiquet de escucha: las líneas del ticket, como en una tienda
export function listeningReceipt(s, label) {
  if (!s?.plays) return null;
  const items = s.top.slice(0, 10).map((x, i) => ({ n: i + 1, name: `${x.track.title}${x.track.artist ? ' - ' + x.track.artist : ''}`, qty: x.plays }));
  return { label, items, total: s.plays, minutes: s.minutes, songs: s.songs, code: (s.plays * 7919 + s.minutes * 104729).toString(36).toUpperCase().slice(-8) };
}
