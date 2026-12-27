import { isMp3Blob, toMp3 } from './mp3.js';
import { ytItem, score, hasLyrics, toFullOnly, searchYouTubeFree, findYouTubeVideo, officialInfo, profilePatch, searchArchive, searchCcMixter, searchAll, matchTrack, fetchLyrics, lyricsTitle, searchArchiveVideos, ytPlaylistFree, jsonp as jsonpGet, findCover, recognize, searchAudius, searchItunes, searchYouTube, searchSpotify, searchDeezer, openInLinks, albumTracks, smallArtwork, chartTracks, translateLines } from './sources.js';
import { Games } from './games.js';
import { Realtime, checkNick, roomCode, randomId, presenceList, openRooms, onlineRanking, publicSong, sendReport, ROOM_MAX } from './online.js';
import { Mixer } from './mixer.js';
import { topTracks, popularArtists, featuredReleases, artistTop, artistReleases, findArtist, songRadio, liveStations, addHistory, monthStats, touchStreak, streakAlive, dayKey, award, levelOf, playerCode, readPlayerCode, rankTable, encodeLists, decodeLists, mergeLists, dzTrack, addStat, addListenTime, statsFromHistory, summary, periods, monthKey, irresistible, GIFT_EVERY, daysToGift, giftReached, giftFor, genres, genreTop, blendTastes, topAlbums, topPlaylists, playlistTracks, suggestFollows, topPodcasts, searchPodcasts, podcastEpisodes, STREAK_PRIZE_EVERY, PRIZE_PREMIUM_DAYS, PRIZE_CHIPS, CHIPS_FOR_PREMIUM, CHIPS_PREMIUM_DAYS, PROMO_DAYS, streakPrizesDue, daysToPrize, addPremium, premiumOn, premiumDaysLeft, makePromoCode, readPromoCode, soundStatus, yearBook, timeMachine, yearTrivia, listeningReceipt } from './home.js';
import { parseEpub, parseTxt, searchFreeBooks } from './books.js';
import { parseCommand, askAI, splitSongs, wikiTopic, wikiAnswer, smallTalk } from './patryck.js';
import { YTPlayer } from './ytplayer.js';
import { playlistToXSPF, playlistsToCSV, youTubeListUrls, playlistToCSV, playlistToTXT, playlistToM3U, parseM3U, buildBackup, mergeBackup, readID3 } from './library.js';
import { Battle, RelayBattle, Tournament, encodeTourTurn, decodeTourTurn, encodeTourScore, decodeTourScore, challengeLink, decodeChallenge, encodeChallenge } from './battle.js';
import { isBirthday, serenadeDue, BIRTHDAY_TUNE, BIRTHDAY_LINES_AT, birthdayLyrics, PETS, petSVG, petMood, petHunger, petPhrase, pickQuestion, tallyVotes, chorusStart, tasteCode, readTasteCode, tasteMatch } from './party.js';
import { parseLRC, activeLineIndex, approxLRC, lineProgress } from './lrc.js';
import { parsePlaylistFile, parseTextList, parseCSV, importYouTube, importSpotify, spotifyLogin, spotifyHandleRedirect, splitArtistTitle, importFromLink, detectMusicLink } from './importers.js';
import { store, audioDB } from './db.js';
import { LANGS, tr, setLang, getLang } from './i18n.js';
import { AudioEngine, Scorer, EQ_PRESETS, EQ_BANDS, lineVerdict } from './karaoke.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const fmt = s => { if (s === Infinity) return '--:--'; s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

function toast(msg) { const t = $('#toast'); t.textContent = tr(msg); t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2800); }

// ---------- Estado ----------
let playlists = store.load();
let downloads = ls.get('cm_downloads', []);   // metadatos de pistas guardadas en IndexedDB
let recordings = ls.get('cm_recordings', []);
let customArt = ls.get('cm_art', {});        // carátulas elegidas por el usuario (id -> imagen)
let editMode = false, dlEditMode = false;
const PLACEHOLDER = 'icons/icon-192.png';
const quality = () => ls.get('cm_quality', 'high');   // max | high | saver
const offlineArt = {};   // 3.9.1: carátulas guardadas en el móvil (se ven sin conexión)
const artOf = t => customArt[t.id] || offlineArt[t.id] || (quality() === 'saver' ? smallArtwork(t.artwork) : t.artwork) || PLACEHOLDER;
const plArt = p => customArt['pl:' + p.id] || (p.tracks.find(t => customArt[t.id] || t.artwork) ? artOf(p.tracks.find(t => customArt[t.id] || t.artwork)) : PLACEHOLDER);

// Reduce la imagen a 300 px para que ocupe poco
function pickImage() {
  return new Promise(res => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return res(null);
      // Un GIF animado se guarda tal cual para que siga moviéndose (si no es muy grande)
      if (f.type === 'image/gif' && f.size < 1500000) { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(f); return; }
      const img = new Image();
      img.onload = () => {
        const S = 300, c = document.createElement('canvas'); c.width = c.height = S;
        const k = Math.max(S / img.width, S / img.height), w = img.width * k, h = img.height * k;
        c.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => res(null);
      img.src = URL.createObjectURL(f);
    };
    inp.click();
  });
}
async function changeArt(key) {
  const data = await pickImage(); if (!data) return false;
  customArt[key] = data;
  try { ls.set('cm_art', customArt); } catch { delete customArt[key]; toast('No queda espacio para más imágenes'); return false; }
  toast('Carátula actualizada'); return true;
}
let lastResults = [];
let queue = [], qi = -1, current = null;
const bgCfg = ls.get('cm_bg', { global: false, songs: [], dim: 45 });   // foto de fondo
let bgUrl = null, bgKey = null, barUrl = null;
let thumbCfg = ls.get('cm_thumb', { kind: 'circulo', size: 22 });   // botón de la barra de progreso
bgCfg.bar ??= 'none'; bgCfg.barDim ??= 40;   // imagen de la barra de música
let openPl = null;
let stopGame = null;   // lo define el apartado de minijuegos
const favSections = () => playlists.filter(p => p.kind === 'fav');
const isFav = t => favSections().some(p => p.tracks.some(x => x.id === t.id));
// 3.10: "Favoritas" pasa a llamarse "Corazones"
if (!ls.get('cm_v310', false)) { ls.set('cm_v310', true); let ch = false; for (const pl of playlists) if (pl.kind === 'fav' && pl.name === 'Favoritas') { pl.name = 'Corazones'; ch = true; } if (ch) store.save(playlists); }
if (!favSections().length) { playlists.unshift({ id: 'fav-' + Date.now().toString(36), name: 'Corazones', kind: 'fav', tracks: [], created: Date.now() }); }
let lyricLines = [], lyricsFor = null;
let lastActive = -1, lyricApprox = false, kSyncMode = false;
// Inicio, radio, letras en la pantalla de bloqueo y estilo del reproductor (ver más abajo)
let lockLine = '', npLyIdx = -2, radioOn = false, radioBusy = false;
let npStyle = ls.get('cm_npstyle', 'clasico');
const lockLyr = () => ls.get('cm_locklyr', true);
const keepOnCfg = () => ls.get('cm_keepon', true);
const objectUrls = new Map();

let audio = $('#audio');
// Oyentes del reproductor: se guardan para pasarlos al reproductor nuevo cuando hay que cambiarlo (ver freeSongFromEngine)
const audioHooks = [];
function onAudio(type, fn) { audioHooks.push([type, fn]); audio.addEventListener(type, fn); }
// 3.2.1: informe de lo que pasa con la música (sobre todo al bloquear el móvil), para enviarlo desde Ajustes
let lastWantedPause = 0;
const DIAG_MAX = 250;
let diagLog = (() => { try { return JSON.parse(localStorage.getItem('cm_diag') || '[]'); } catch { return []; } })();
let diagSaveT = 0;
function diag(ev) {
  const d = new Date(), hh = d.toTimeString().slice(0, 8);
  diagLog.push(`${d.toISOString().slice(5, 10)} ${hh} ${ev}`);
  if (diagLog.length > DIAG_MAX) diagLog = diagLog.slice(-DIAG_MAX);
  clearTimeout(diagSaveT); diagSaveT = setTimeout(() => { try { localStorage.setItem('cm_diag', JSON.stringify(diagLog)); } catch { } }, 400);
}
const engine = new AudioEngine(audio);
const settings = () => ls.get('cm_settings', {});
const spToken = () => (localStorage.getItem('sp_token') && Date.now() < +localStorage.getItem('sp_expires')) ? localStorage.getItem('sp_token') : '';
const fullOnly = () => settings().fullOnly !== false;   // por defecto, nunca vistas previas de 30 s
const srcOpts = () => ({ ytKey: settings().yt, spToken: spToken(), fullOnly: fullOnly() });

// Reproductor único: <audio> para Audius, Apple y archivos propios; YouTube con su reproductor oficial
let mode = 'audio';
const handlers = {
  onPlay: () => { $('#playBtn').innerHTML = '&#10074;&#10074;'; $('#playBtn').setAttribute('aria-label', 'Pausa'); if (mode === 'yt') setTimeout(syncMedia, 0); },
  onPause: () => { $('#playBtn').innerHTML = '&#9654;'; $('#playBtn').setAttribute('aria-label', 'Reproducir'); if (mode === 'yt') setTimeout(syncMedia, 0); },
  onEnded: () => onEnded(),
  onError: () => ytEmbedFailed(),
};
const yt = new YTPlayer($('#ytBox'), handlers);
const player = {
  get paused() { return mode === 'yt' ? yt.paused : audio.paused; },
  get currentTime() { return mode === 'yt' ? yt.currentTime : audio.currentTime; },
  set currentTime(v) { if (mode === 'yt') yt.currentTime = v; else audio.currentTime = v; },
  get duration() { return mode === 'yt' ? yt.duration : audio.duration; },
  get hasSource() { return mode === 'yt' ? !!yt.videoId : !!audio.getAttribute('src'); },
  play() { return mode === 'yt' ? yt.play() : audio.play(); },
  pause() { lastWantedPause = Date.now(); if (mode === 'yt') yt.pause(); else audio.pause(); },
  set volume(v) { audio.volume = v; yt.volume = v; },
};
const scorer = new Scorer();

// ---------- Navegación ----------
function show(view) {
  if (view !== 'games') stopGame?.();
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'playlists') { renderPlaylists(); renderLibrary?.(); }
  if (view === 'downloads') renderDownloads();
  if (view === 'karaoke') loadLyrics();
  if (view === 'home') renderHome();
  document.body.classList.toggle('on-home', view === 'home');
  $('#navMore')?.classList.toggle('active', document.documentElement.classList.contains('ui-compacta') && !['home', 'search', 'playlists', 'settings'].includes(view));
  if (view === 'dj') renderDj();
  window.scrollTo(0, 0);
  updateKeepOn?.();
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.view));

// ---------- Derechos de autor ----------
// Las canciones comerciales (YouTube, Deezer, Apple, Spotify) se pueden escuchar, pero no descargar:
// RITMO solo informa del enlace y avisa de los problemas legales de bajarlas por otros medios.
const isProtected = t => !!t && !t.missing && !t.local && !t.downloadable && !t.live && !String(t.id || '').startsWith('mix:');
let crTrack = null;
function openCopyright(t, kind = 'mp3') {
  if (!t) return; crTrack = t;
  $('#crSong').textContent = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  $('#crKind').textContent = kind === 'video' ? 'el vídeo' : 'el MP3';
  const link = songLink(t) || '';
  $('#crLink').value = link; $('#crOpen').hidden = !link; $('#crCopy').hidden = !link;
  $('#crExt').hidden = !t.videoId;
  $('#crYt').hidden = true;
  $('#crDlg').showModal();
  if (!t.videoId) resolveYtLink(t);
  else showCrYt(t);
}
// 3.9.1: enlace directo al vídeo de YouTube de la canción (no a una búsqueda). Se guarda para no buscar otra vez.
const ytLinks = ls.get('cm_ytlinks', {});
const ytKeyOf = t => normalizeText(`${t.artist || ''}|${lyricsTitle(t.title || '')}`);
async function ytVideoFor(t) {
  if (t.videoId) return t;
  const k = ytKeyOf(t), c = ytLinks[k];
  if (c?.videoId) return { ...t, ...c };
  const v = await findYouTubeVideo(t, fetch, { ytKey: settings().yt });
  if (!v) return null;
  ytLinks[k] = { videoId: v.videoId, ytTitle: v.rawTitle || v.title, ytChannel: v.channel || v.artist, ytDuration: v.duration || 0 };
  const keys = Object.keys(ytLinks); if (keys.length > 400) delete ytLinks[keys[0]];
  ls.set('cm_ytlinks', ytLinks);
  return { ...t, ...ytLinks[k] };
}
function showCrYt(t) {
  const box = $('#crYt'); box.hidden = false;
  box.textContent = t.ytTitle ? `${tr('Vídeo de YouTube')}: ${t.ytTitle}${t.ytChannel ? ' - ' + t.ytChannel : ''}${t.ytDuration ? ' (' + fmt(t.ytDuration) + ')' : ''}` : tr('Enlace directo al vídeo de YouTube');
}
async function resolveYtLink(t) {
  const box = $('#crYt'); box.hidden = false; box.textContent = tr('Buscando el vídeo correcto en YouTube...');
  let v = null; try { v = await ytVideoFor(t); } catch {}
  if (crTrack !== t || !$('#crDlg').open) return;
  if (!v) { box.textContent = tr('No encuentro el vídeo exacto en YouTube. El enlace de arriba es de otra web.'); return; }
  crTrack = v; $('#crLink').value = ytUrl(v); $('#crOpen').hidden = false; $('#crCopy').hidden = false; $('#crExt').hidden = false;
  showCrYt(v);
}
$('#crCopy').onclick = async () => { if (await copyText($('#crLink').value)) toast('Enlace copiado'); };
$('#crOpen').onclick = () => window.open($('#crLink').value, '_blank');
$('#crExt').onclick = () => { $('#crDlg').close(); openExternal(crTrack); };
$('#crClose').onclick = () => $('#crDlg').close();
let crToldFor = null;
function copyrightNotice(t) {
  if (!isProtected(t) || crToldFor === t.id) return;
  crToldFor = t.id;
  if (!ls.get('cm_crtold', false)) { ls.set('cm_crtold', true); toast('Esta canción tiene derechos de autor: puedes escucharla entera, pero no descargarla. Lo verás en la etiqueta "Derechos de autor".'); }
}
// Vídeos completos de fuentes libres: se guardan en MP4 en Descargadas y en la carpeta Películas del móvil
async function saveVideo(t) {
  if (!t?.videoUrl) return openCopyright(t, 'video');
  if (t.videoSize > 400 * 1048576) return toast('Ese vídeo pesa demasiado para guardarlo en el móvil (más de 400 MB)');
  try {
    toast('Descargando el vídeo...');
    let blob = await fetchBlob(t.videoUrl);
    if (!/^video\//.test(blob.type)) blob = new Blob([blob], { type: /\.webm$/i.test(t.videoUrl) ? 'video/webm' : /\.ogv$/i.test(t.videoUrl) ? 'video/ogg' : 'video/mp4' });
    const vid = 'vid:' + t.id;
    await audioDB.put(vid, blob);
    const ext = blob.type.split('/')[1].replace('ogg', 'ogv');
    const entry = { ...t, id: vid, videoOf: t.id, video: true, savedAt: Date.now(), fileInfo: `${ext.toUpperCase()} · ${(blob.size / 1048576).toFixed(1)} MB`, local: true };
    if (!downloads.some(d => d.id === vid)) { downloads.push(entry); ls.set('cm_downloads', downloads); }
    const name = `${t.artist ? t.artist + ' - ' : ''}${t.title}.${ext}`.replace(/[\\/:*?"<>|]/g, '').slice(0, 120);
    const saver = nativeSaver();
    if (saver) { const datos = (await blobToDataURL(blob)).split(',')[1]; const r = await saver.guardarEnMusica({ nombre: name, datos, carpeta: 'musica', mime: blob.type }); toast('Vídeo guardado en ' + (r.ruta || 'Películas/CantaMusica').replace('Movies/', 'Películas/')); }
    else await saveBlob(blob, name);
    return true;
  } catch (e) { toast('No se pudo descargar el vídeo'); return false; }
}
async function watchVideo(t) {
  const blob = await audioDB.get(t.id); const src = blob ? URL.createObjectURL(blob) : t.videoUrl;
  if (!src) return toast('No encuentro el vídeo');
  if (!player.paused) player.pause();
  const v = $('#videoEl'); v.src = src; $('#videoTitle').textContent = t.title; $('#videoDlg').showModal(); v.play().catch(() => {});
  startVideoLyrics(t);
}
$('#videoDlg').addEventListener('close', () => { const v = $('#videoEl'); v.pause(); if (v.src.startsWith('blob:')) URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); });
window.__cmCr = { isProtected, ytVideoFor, get ytLinks() { return ytLinks; }, openCopyright, saveVideo, watchVideo };

// ---------- 3.4: letra sincronizada sobre el vídeo ----------
// Pinta la línea que suena (grande) y la siguiente (pequeña) en una caja .vid-lyr
function paintVidLyr(box, lines, t) {
  if (!box || box.hidden) return;
  const i = lines.length ? activeLineIndex(lines, t + 0.15) : -1;
  if (box.dataset.i === String(i)) return;
  box.dataset.i = String(i);
  const now = i >= 0 ? lines[i].text : '', nxt = lines[i + 1]?.text || '';
  box.querySelector('.vl-now').textContent = now || (i < 0 && lines.length ? '...' : '\u266A');
  box.querySelector('.vl-next').textContent = nxt;
}
async function lyricsLinesFor(t) {
  const mine = ls.get('cm_mylyrics', {})[t.id] || (t.videoOf && ls.get('cm_mylyrics', {})[t.videoOf]);
  const l = mine ? (/\[\d+:\d+/.test(mine) ? { syncedLyrics: mine } : { plainLyrics: mine }) : await getLyrics(t).catch(() => null);
  if (l?.syncedLyrics) return { lines: parseLRC(l.syncedLyrics), approx: false, from: l.from };
  if (l?.plainLyrics) return { lines: approxLRC(l.plainLyrics, t.duration || l.duration || 0), approx: true, from: l.from };
  return { lines: [], approx: false };
}
// Vídeos libres guardados o de Internet Archive: la letra va debajo, al compás del vídeo
let videoLyr = { lines: [], timer: 0 };
async function startVideoLyrics(t) {
  const box = $('#videoLyr'), note = $('#videoLyrNote'), v = $('#videoEl');
  box.hidden = true; box.dataset.i = ''; note.textContent = tr('Buscando la letra...');
  clearInterval(videoLyr.timer);
  const r = await lyricsLinesFor(t);
  videoLyr.lines = r.lines;
  if (!r.lines.length) { note.textContent = tr('No encontré la letra de este vídeo.'); return; }
  box.hidden = false; note.textContent = r.approx ? tr('Letra sin tiempos: va repartida por el vídeo (aproximada).') : tr('Letra sincronizada con el vídeo') + (r.from ? ` · ${r.from}` : '');
  videoLyr.timer = setInterval(() => paintVidLyr(box, videoLyr.lines, v.currentTime || 0), 200);
  paintVidLyr(box, videoLyr.lines, v.currentTime || 0);
}
$('#videoDlg').addEventListener('close', () => clearInterval(videoLyr.timer));
// Vídeo de YouTube en grande con la letra debajo (reproductor oficial de YouTube)
let ytBig = { on: false, timer: 0, forId: null };
async function setYtBig(on) {
  ytBig.on = on; $('#ytBox').classList.toggle('big', on); document.body.classList.toggle('yt-big', on); $('#ytLyr').hidden = !on;
  $('#ytBigBtn').textContent = on ? tr('Cerrar vídeo grande') : tr('Vídeo con letra');
  clearInterval(ytBig.timer);
  if (!on || !current) return;
  if (ytBig.forId !== current.id) {
    ytBig.forId = current.id; ytBig.lines = []; $('#ytLyr').dataset.i = '';
    $('#ytLyr .vl-now').textContent = tr('Buscando la letra...'); $('#ytLyr .vl-next').textContent = '';
    const r = await lyricsLinesFor(current);
    if (!ytBig.on || ytBig.forId !== current.id) return;
    ytBig.lines = r.lines;
    if (!r.lines.length) { $('#ytLyr .vl-now').textContent = tr('No encontré la letra de esta canción'); return; }
  }
  ytBig.timer = setInterval(() => { if (ytBig.forId !== current?.id) { setYtBig(true); return; } paintVidLyr($('#ytLyr'), ytBig.lines || [], player.currentTime || 0); }, 200);
}
$('#ytBigBtn').onclick = e => { e.stopPropagation(); setYtBig(!ytBig.on); };
window.__cmVid = { setYtBig, startVideoLyrics, get ytBig() { return ytBig; }, get videoLyr() { return videoLyr; } };

// ---------- 3.4: nieve cayendo ----------
const snowCfg = () => ls.get('cm_snow', !matchMedia('(prefers-reduced-motion: reduce)').matches);
const snowPileCfg = () => ls.get('cm_snowpile', true);
let snowRaf = 0, snowFlakes = [];
// 3.5: la nieve se acumula desde abajo (un montón por columnas de 4 px) hasta cubrir la pantalla
const SNOW_COL = 4, SNOW_COVER_SECS = 420;   // unos 7 minutos para cubrirla entera
let snowPile = null, snowCleared = 0;
function snowPileReset(W) { snowPile = new Float32Array(Math.ceil(W / SNOW_COL) + 1); }
function snowFrame() {
  const c = $('#snowFx'), g = c.getContext('2d'), W = c.width, H = c.height, dpr = window.devicePixelRatio || 1;
  g.clearRect(0, 0, W, H);
  const tt = performance.now() / 1000, pile = snowPileCfg() && snowPile;
  g.fillStyle = '#fff';
  for (const f of snowFlakes) {
    f.y += f.v * dpr; f.x += Math.sin(tt * f.w + f.p) * 0.35 * dpr;
    if (f.x > W + 10) f.x = -10; else if (f.x < -10) f.x = W + 10;
    const col = Math.max(0, Math.min(snowPile ? snowPile.length - 1 : 0, Math.floor(f.x / SNOW_COL)));
    if (pile && f.y >= H - snowPile[col]) {
      // El copo se posa: el montón crece ahí y un poco a los lados
      const add = f.r * dpr * 2.2;
      for (let k = -3; k <= 3; k++) { const j = col + k; if (j >= 0 && j < snowPile.length) snowPile[j] = Math.min(H, snowPile[j] + add * (1 - Math.abs(k) / 4)); }
      f.y = -10; f.x = Math.random() * W; continue;
    }
    if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W; }
    g.globalAlpha = f.a; g.beginPath(); g.arc(f.x, f.y, f.r * dpr, 0, 6.283); g.fill();
  }
  if (pile) {
    // Además sube despacio en toda la pantalla, para que acabe cubriéndolo todo
    const grow = H / (SNOW_COVER_SECS * 60);
    for (let j = 0; j < snowPile.length; j++) snowPile[j] = Math.min(H, snowPile[j] + grow * (0.6 + 0.8 * Math.abs(Math.sin(j * 0.37 + tt * 0.05))));
    for (let j = 1; j < snowPile.length - 1; j++) snowPile[j] = (snowPile[j - 1] + snowPile[j] * 2 + snowPile[j + 1]) / 4;   // bordes suaves
    g.globalAlpha = 0.94; g.beginPath(); g.moveTo(0, H);
    for (let j = 0; j < snowPile.length; j++) g.lineTo(j * SNOW_COL, H - snowPile[j]);
    g.lineTo(W, H); g.closePath();
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#dfe9ff');
    g.fillStyle = gr; g.fill();
    g.globalAlpha = 0.5; g.strokeStyle = '#b9c8f0'; g.lineWidth = 2 * dpr; g.stroke();
  }
  g.globalAlpha = 1;
  snowRaf = requestAnimationFrame(snowFrame);
}
// Borrar la nieve con el dedo (por donde pasa) o toda con tres dedos. No bloquea los toques de la app.
function snowErase(x, y) {
  if (!snowPile || !snowPileCfg()) return;
  const c = $('#snowFx'), dpr = window.devicePixelRatio || 1, H = c.height, R = 34 * dpr;
  const px = x * dpr, py = y * dpr;
  const from = Math.max(0, Math.floor((px - R) / SNOW_COL)), to = Math.min(snowPile.length - 1, Math.ceil((px + R) / SNOW_COL));
  for (let j = from; j <= to; j++) {
    const dx = j * SNOW_COL - px; if (Math.abs(dx) > R) continue;
    const dy = Math.sqrt(R * R - dx * dx), top = H - snowPile[j];
    if (py + dy >= top) { const nh = Math.max(0, H - (py + dy)); if (nh < snowPile[j]) { snowCleared += snowPile[j] - nh; snowPile[j] = nh; } }
  }
}
function snowClearAll(why) { if (!snowPile) return; snowPile.fill(0); window.__snowClearedAll = (window.__snowClearedAll || 0) + 1; if (why) toast(tr('¡Fuera nieve!')); }
document.addEventListener('touchstart', e => { if (e.touches.length >= 3) snowClearAll(true); else for (const t of e.touches) snowErase(t.clientX, t.clientY); }, { passive: true });
document.addEventListener('touchmove', e => { for (const t of e.touches) snowErase(t.clientX, t.clientY); }, { passive: true });
document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.buttons) snowErase(e.clientX, e.clientY); }, { passive: true });
function startSnow() {
  const c = $('#snowFx'); if (!c) return;
  const on = snowCfg() && !document.hidden;
  c.hidden = !snowCfg();
  cancelAnimationFrame(snowRaf); snowRaf = 0;
  if (!on) return;
  const dpr = window.devicePixelRatio || 1;
  const nw = Math.round(innerWidth * dpr), nh = Math.round(innerHeight * dpr);
  if (c.width !== nw || c.height !== nh || !snowPile) { c.width = nw; c.height = nh; snowPileReset(nw); }
  const n = Math.round(Math.min(90, innerWidth * innerHeight / 9000));
  if (snowFlakes.length !== n) snowFlakes = Array.from({ length: n }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 2.6, v: 0.35 + Math.random() * 1.1, w: 0.5 + Math.random(), p: Math.random() * 6.28, a: 0.45 + Math.random() * 0.5 }));
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  snowRaf = requestAnimationFrame(snowFrame);
}
$('#snowOn').checked = snowCfg();
$('#snowPile').checked = snowPileCfg();
$('#snowPile').onchange = e => { ls.set('cm_snowpile', e.target.checked); if (!e.target.checked) snowClearAll(); toast(e.target.checked ? tr('La nieve se irá acumulando: bórrala con el dedo') : tr('La nieve ya no se acumula')); };
$('#snowOn').onchange = e => { ls.set('cm_snow', e.target.checked); startSnow(); toast(e.target.checked ? tr('Nieve activada') : tr('Nieve quitada')); };
addEventListener('resize', () => { if (snowCfg()) startSnow(); });
document.addEventListener('visibilitychange', startSnow);
startSnow();
window.__cmSnow = { startSnow, snowErase, snowClearAll, get pile() { return snowPile; }, get cleared() { return snowCleared; }, get flakes() { return snowFlakes.length; }, get running() { return !!snowRaf; } };

// ---------- Listas de pistas ----------
function trackRow(t, i, ctx) {
  const saved = downloads.some(d => d.id === t.id);
  const tags = t.missing ? '<span class="tag">sin fuente legal</span>'
    : `<span class="tag ${t.full ? 'full' : ''}">${esc(t.source)}</span>${t.full && !t.local ? '<span class="tag full">completa</span>' : ''}${t.videoId && !saved ? '<span class="tag">solo escuchar</span>' : ''}${saved ? '<span class="tag full">en el móvil</span>' : ''}${t.video ? '<span class="tag video-tag">vídeo</span>' : ''}${isProtected(t) ? '<span class="tag cr-tag" title="Se puede escuchar, pero no descargar">Derechos de autor</span>' : t.license ? '<span class="tag full">libre</span>' : ''}`;
  const canSave = !t.missing && !saved && (t.downloadable || t.local);
  const editing = (editMode && ctx === 'pl') || ctx === 'queue' || (dlEditMode && ctx === 'dl');
  const moveBtns = editing && ctx !== 'queue' ? `<div class="move-btns"><button data-a="up" aria-label="Subir ${esc(t.title)}" ${i === 0 ? 'disabled' : ''}>&#9650;</button><button data-a="down" aria-label="Bajar ${esc(t.title)}">&#9660;</button></div>` : '';
  const fav = isFav(t);
  if (t.live) return `<li class="track live ${current && current.id === t.id ? 'playing' : ''}" data-i="${i}">
    <button class="cover" data-a="play" aria-label="Escuchar ${esc(t.title)}"><img src="${esc(t.artwork || 'icons/icon-192.png')}" alt="" loading="lazy" onerror="this.src='icons/icon-192.png'"></button>
    <div class="meta"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span><div class="tags"><span class="tag live-tag">En directo</span></div></div>
    <div class="acts"><button data-a="play" aria-label="Escuchar ${esc(t.title)}">Escuchar</button><button data-a="fav" class="heart ${fav ? 'on' : ''}" aria-label="Favorita" aria-pressed="${fav}">&#9829;</button></div></li>`;
  return `<li class="track ${t.missing ? 'missing' : ''} ${current && current.id === t.id ? 'playing' : ''}" data-i="${i}">
    <button class="cover" data-a="art" aria-label="Cambiar carátula de ${esc(t.title)}"><img src="${esc(artOf(t))}" alt="" loading="lazy"></button>
    <div class="meta"><strong>${esc(t.title)}</strong><span>${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''} ${t.duration ? '<span class="m-dur">· ' + fmt(t.duration) + '</span>' : ''}${t.fileInfo ? ' · ' + esc(t.fileInfo) : ''} ${tags}</span></div>
    <span class="c-dur">${t.duration ? fmt(t.duration) : ''}</span>${t.missing ? '' : `<button data-a="rplay" class="round-play" aria-label="Reproducir ${esc(t.title)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button>`}<button data-a="more" class="more-btn" aria-label="Más opciones de ${esc(t.title)}" aria-expanded="false"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg></button>
    ${moveBtns}<div class="acts">
      ${editing ? `<button data-a="up" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>&#9650;</button><button data-a="down" aria-label="Bajar">&#9660;</button>${ctx === 'queue' ? `<button data-a="play" aria-label="Reproducir ${esc(t.title)}">Play</button>` : '<button data-a="top">Al principio</button>'}<button data-a="edit" class="pen" aria-label="Editar ${esc(t.title)}">${PEN_SVG}</button><button data-a="del">Quitar</button>` : `
      ${t.missing ? '' : `<button data-a="play" aria-label="Reproducir ${esc(t.title)}">Play</button><button data-a="next" class="next-btn" aria-label="Reproducir ${esc(t.title)} a continuación">Siguiente</button><button data-a="radio" class="radio-btn" aria-label="Radio de ${esc(t.title)}">Radio</button>`}
      ${t.missing ? `<button data-a="sing" aria-label="Karaoke con ${esc(t.title)}">Cantar</button>` : `<button data-a="sing" class="kara-btn" aria-label="Karaoke con ${esc(t.title)}" ${lyricState(t) === true ? '' : 'hidden'}>${MIC_SVG}Karaoke</button>`}
      ${!t.full && !t.local ? '<button data-a="open">Abrir en...</button>' : ''}
      ${t.albumId && ctx === 'search' ? '<button data-a="album">Álbum</button>' : ''}
      <button data-a="fav" class="heart ${fav ? 'on' : ''}" aria-label="Favorita" aria-pressed="${fav}">&#9829;</button>
      ${ctx === 'search' ? '<button data-a="add">+ Lista</button>' : ''}
      <button data-a="edit" class="pen" aria-label="Editar ${esc(t.title)}" title="Editar">${PEN_SVG}</button>
      ${t.missing ? '' : `<button data-a="share" class="share-btn" aria-label="Compartir ${esc(t.title)}" title="Compartir">${SHARE_SVG}<span>Compartir</span></button><button data-a="qr" class="qr-btn" aria-label="QR de ${esc(t.title)}">QR</button>`}
      ${t.videoId && !saved ? `<button data-a="ext" class="ext-btn" aria-label="Descargar ${esc(t.title)} con otra app">Otra app</button>` : ''}
      ${canSave ? '<button data-a="save" class="dl-btn">Descargar MP3</button>' : ''}
      ${t.videoUrl && !t.videoOf && !downloads.some(d => d.id === 'vid:' + t.id) ? '<button data-a="vdl" class="dl-btn">Descargar vídeo</button>' : ''}
      ${t.videoOf ? '<button data-a="watch" class="dl-btn">Ver vídeo</button>' : ''}
      ${isProtected(t) && ctx !== 'dl' ? '<button data-a="crdl" class="cr-btn">Descargar MP3</button><button data-a="crvid" class="cr-btn">Descargar vídeo</button>' : ''}
      ${ctx === 'dl' && t.fileExport !== false ? `<button data-a="export" class="dl-btn">${nativeSaver() ? 'Guardar MP3 en el móvil' : 'Guardar MP3'}</button>${nativeSaver() ? '<button data-a="exportsd">Tarjeta SD u otra carpeta</button>' : ''}` : ''}
      ${ctx === 'dl' ? '<button data-a="del" aria-label="Quitar">Quitar</button>' : ''}`}
    </div></li>`;
}

// Vídeos completos con licencia libre (Internet Archive)
$('#resVideos').onclick = async () => {
  const q = $('#q').value.trim(); if (!q) return toast('Escribe primero qué buscas');
  const b = $('#resVideos'); b.disabled = true; toast('Buscando vídeos libres...');
  try {
    const v = await searchArchiveVideos(q);
    if (!v.length) toast('No hay vídeos libres de eso. Los vídeos con derechos de autor no se pueden descargar.');
    else { lastResults = [...v, ...lastResults.filter(t => !t.video)]; bindList($('#results'), lastResults, 'search'); toast(`${v.length} vídeos libres: se pueden ver y descargar`); }
  } catch { toast('Internet Archive no responde ahora'); }
  b.disabled = false;
};
function bindList(ul, list, ctx) {
  ul.innerHTML = list.map((t, i) => trackRow(t, i, ctx)).join('') || '<p class="hint">No hay canciones.</p>';
  if (ul.id === 'results') $('#resTools').hidden = !list.some(t => !t.missing);
  const rerender = () => { if (ctx === 'queue') fixQi(); bindList(ul, list, ctx); };
  ul.onclick = async e => {
    const btn = e.target.closest('button'); if (!btn || !btn.closest('li[data-i]')) return;
    const i = +btn.closest('li').dataset.i; const t = list[i];
    const a = btn.dataset.a;
    if (a === 'play' || a === 'rplay') { if (ctx === 'queue') { $('#queueDlg').close(); } playQueue(list, i); }
    if (a === 'more') { const li = btn.closest('li'); const o = li.classList.toggle('open'); btn.setAttribute('aria-expanded', o); }
    if (a === 'next') playNext(t);
    if (a === 'radio') startRadio(t);
    if (a === 'ext') openExternal(t);
    if (a === 'crdl') openCopyright(t, 'mp3');
    if (a === 'crvid') openCopyright(t, 'video');
    if (a === 'vdl') { btn.disabled = true; await saveVideo(t); rerender(); }
    if (a === 'watch') watchVideo(t);
    if (a === 'share') shareSong(t, ctx === 'dl');
    if (a === 'qr') openSongQr(t);
    if (a === 'sing') { if (t.missing) { setCurrentInfo(t); show('karaoke'); } else openKaraChooser(t, () => playQueue(list, i)); }
    if (a === 'add') openAddDialog(t, 'normal');
    if (a === 'fav') toggleFav(t).then(rerender);
    if (a === 'art') { if (await changeArt(t.id)) { rerender(); if (current?.id === t.id) setCurrentInfo(t); } }
    if (a === 'save') saveOffline(t).then(rerender);
    if (a === 'export') exportFile(t);
    if (a === 'exportsd') exportFile(t, 'elegir');
    if (a === 'edit') openEdit(t, rerender);
    if (a === 'open') openIn(t);
    if (a === 'album') openAlbum(t);
    if ((a === 'up' || a === 'down') && ctx === 'dl') {   // 3.10: cambiar de sitio las descargas
      const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return;
      const x = downloads.indexOf(list[i]), y = downloads.indexOf(list[j]); if (x < 0 || y < 0) return;
      [downloads[x], downloads[y]] = [downloads[y], downloads[x]]; ls.set('cm_downloads', downloads); renderDownloads(); return;
    }
    if (a === 'up' && i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; if (ctx !== 'queue') store.save(playlists); rerender(); }
    if (a === 'down' && i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; if (ctx !== 'queue') store.save(playlists); rerender(); }
    if (a === 'top') { list.unshift(list.splice(i, 1)[0]); store.save(playlists); rerender(); }
    if (a === 'del') {
      if (ctx === 'queue') { const wasCur = i === qi; list.splice(i, 1); if (wasCur) qi = i - 1; else fixQi(); bindList(ul, list, ctx); renderNowPlaying(); return; }
      if (ctx === 'pl') { openPl.tracks.splice(i, 1); store.save(playlists); openPlaylist(openPl.id); }
      if (ctx === 'dl') { await audioDB.del(t.id); downloads = downloads.filter(d => d.id !== t.id); ls.set('cm_downloads', downloads); renderDownloads(); }
    }
  };
  enableDrag(ul, list, ctx);
  annotateLyrics(ul, list);
}

// ---------- Karaoke: el botón sale cuando la canción tiene letra ----------
const normalizeText = x => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PEN_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const SHARE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M18 16.1c-.8 0-1.5.3-2 .8l-7.1-4.2c.1-.2.1-.5.1-.7s0-.5-.1-.7L16 7.2c.5.5 1.2.8 2 .8a3 3 0 1 0-3-3c0 .2 0 .5.1.7L8 9.8A3 3 0 1 0 8 14.2l7.1 4.2c-.1.2-.1.4-.1.6a2.9 2.9 0 1 0 3-2.9z"/></svg>';
const MIC_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
const lyrCache = ls.get('cm_lyr', {});
const lyrKey = t => normalizeText(`${t.artist || ''}|${t.title || ''}`);
const lyricState = t => lyrCache[lyrKey(t)];
// 3.6: las letras que ya has visto se guardan en el móvil y se pueden cantar sin conexión
async function getLyrics(t) {
  const c = ls.get('cm_lyrtxt', {}), k = lyrKey(t);
  if (c[k]) { c[k].at = Date.now(); ls.set('cm_lyrtxt', c); return { ...c[k], from: c[k].from ? `${c[k].from}, ${tr('guardada en el móvil')}` : tr('guardada en el móvil') }; }
  const l = await fetchLyrics(t);
  if (l && (l.syncedLyrics || l.plainLyrics)) {
    c[k] = { syncedLyrics: l.syncedLyrics || '', plainLyrics: l.syncedLyrics ? '' : (l.plainLyrics || ''), duration: l.duration || 0, from: l.from || '', at: Date.now() };
    const ks = Object.keys(c); if (ks.length > 150) ks.sort((a, b) => c[a].at - c[b].at).slice(0, ks.length - 150).forEach(x => delete c[x]);
    try { ls.set('cm_lyrtxt', c); } catch {}
  }
  return l;
}   // true, false o sin comprobar
const lyrPending = new Map();
function checkLyrics(t) {
  const k = lyrKey(t);
  if (k in lyrCache) return Promise.resolve(lyrCache[k]);
  if (!lyrPending.has(k)) lyrPending.set(k, hasLyrics(t).then(v => {
    lyrCache[k] = v; lyrPending.delete(k);
    const keys = Object.keys(lyrCache); if (keys.length > 600) keys.slice(0, 100).forEach(x => delete lyrCache[x]);
    ls.set('cm_lyr', lyrCache); return v;
  }).catch(() => { lyrPending.delete(k); return null; }));
  return lyrPending.get(k);
}
// Comprueba en segundo plano qué canciones de la lista tienen letra y les enseña el botón Karaoke
function annotateLyrics(ul, list) {
  const rows = [...ul.querySelectorAll('li.track')].slice(0, 25);
  let next = 0;
  const work = async () => {
    while (next < rows.length) {
      const li = rows[next++]; const t = list[+li.dataset.i]; if (!t || t.missing) continue;
      const btn = li.querySelector('.kara-btn'); if (!btn || !btn.hidden) continue;
      if (await checkLyrics(t) && li.isConnected) btn.hidden = false;
    }
  };
  work(); work(); work();
}
function openKaraChooser(t, start) {
  $('#karaSong').textContent = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  const go = async group => {
    $('#karaDlg').close();
    if (start && (!current || current.id !== t.id)) await start();
    if (group) { show('karaoke'); openBattleDlg(); } else show('karaoke');
  };
  $('#karaSolo').onclick = () => go(false);
  $('#karaGroup').onclick = () => go(true);
  $('#karaDlg').showModal();
}
// Botón Karaoke del reproductor y de la pantalla grande: solo si la canción que suena tiene letra
async function refreshKaraokeButtons() {
  const t = current;
  const set = v => { $('#karaokeBtn').hidden = !v; $('#npKaraoke').hidden = !v; };
  if (!t || t.missing) return set(false);
  set(lyricState(t) === true);
  const v = await checkLyrics(t);
  if (current === t) set(!!v);
}

// Arrastrar para reordenar en modo edición (ratón y pantalla táctil)
function enableDrag(ul, list, ctx) {
  if (!((editMode && ctx === 'pl') || ctx === 'queue')) return;
  ul.querySelectorAll('li.track').forEach(li => {
    const handle = document.createElement('span'); handle.className = 'grip'; handle.textContent = '☰'; handle.setAttribute('aria-hidden', 'true');
    li.prepend(handle);
    handle.addEventListener('pointerdown', e => {
      e.preventDefault(); handle.setPointerCapture(e.pointerId);
      const from = +li.dataset.i; li.classList.add('dragging');
      const move = ev => {
        const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('li.track');
        ul.querySelectorAll('li.track').forEach(x => x.classList.toggle('drop', x === over && x !== li));
      };
      const up = ev => {
        handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up);
        const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('li.track');
        if (over && over !== li) { const to = +over.dataset.i; list.splice(to, 0, list.splice(from, 1)[0]); if (ctx === 'queue') fixQi(); else store.save(playlists); }
        bindList(ul, list, ctx);
      };
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
    });
  });
}

async function toggleFav(t) {
  const secs = favSections();
  const inSecs = secs.filter(p => p.tracks.some(x => x.id === t.id));
  if (inSecs.length && secs.length === 1) {
    inSecs.forEach(p => { p.tracks = p.tracks.filter(x => x.id !== t.id); });
    store.save(playlists); toast('Quitada de Corazones'); return;
  }
  if (secs.length === 1) { secs[0].tracks.push({ ...t }); store.save(playlists); toast(`Añadida a ${secs[0].name}`); return; }
  openAddDialog(t, 'fav');
}

// ---------- Búsqueda ----------
$('#searchForm').onsubmit = async e => {
  e.preventDefault();
  const q = $('#q').value.trim(); if (!q) return;
  $('#results').innerHTML = '<p class="hint">Buscando...</p>';
  try {
    lastResults = await searchAll(q, fetch, srcOpts()); $('#albumBar').hidden = true;
    if ($('#onlyDl').checked) lastResults = lastResults.filter(t => t.downloadable);
    bindList($('#results'), lastResults, 'search');
    if (!lastResults.length) $('#results').innerHTML = $('#onlyDl').checked
      ? '<p class="hint">No hay ninguna versión de descarga libre de esta canción en Audius, Internet Archive, Free Music Archive ni ccMixter.</p><button class="btn yt-btn" data-ytsearch>Buscarla en YouTube</button>'
      : '<p class="hint">Sin resultados. Prueba con otro nombre.</p>';
  } catch (err) { $('#results').innerHTML = `<p class="hint">${esc(err.message)}</p>`; }
};

$('#results').addEventListener('click', e => { if (e.target.closest('[data-ytsearch]')) searchOnlyYouTube(); });
$('#ytSearchBtn').onclick = () => searchOnlyYouTube();
// Si la canción no está en las fuentes de descarga, se busca en YouTube para escucharla entera y añadirla a las listas
async function searchOnlyYouTube() {
  const q = $('#q').value.trim(); if (!q) { $('#q').focus(); return toast('Escribe primero el nombre de la canción'); }
  $('#results').innerHTML = '<p class="hint">Buscando en YouTube...</p>'; $('#albumBar').hidden = true;
  try {
    lastResults = await searchYouTubeFree(q, fetch);
    bindList($('#results'), lastResults, 'search');
    if (lastResults.length) $('#results').insertAdjacentHTML('afterbegin', '<p class="hint yt-head">Resultados de YouTube: se escuchan enteras, "+ Lista" las añade a tus listas y "Otra app" pasa el enlace a un programa externo.</p>');
    else $('#results').innerHTML = '<p class="hint">YouTube no devuelve resultados ahora mismo. Prueba otra vez en un momento.</p>';
  } catch (err) { $('#results').innerHTML = `<p class="hint">No se pudo buscar en YouTube: ${esc(err.message)}</p>`; }
}

// Descargar con otra app: se envía el enlace del vídeo a una app instalada (RITMO no descarga de YouTube)
const ytUrl = t => `https://www.youtube.com/watch?v=${encodeURIComponent(t.videoId)}`;
let extTrack = null;
function openExternal(t) {
  if (!t || !t.videoId) return toast('Esta canción no tiene enlace de YouTube');
  extTrack = t;
  $('#extSong').textContent = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  $('#extDlg').showModal();
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok; }
}
$('#extShare').onclick = async () => {
  const t = extTrack; if (!t) return; const url = ytUrl(t), title = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  const share = window.Capacitor?.Plugins?.Share;
  try {
    if (share && isNative()) { await share.share({ title, text: title, url, dialogTitle: 'Enviar el enlace a...' }); $('#extDlg').close(); return; }
    if (navigator.share) { await navigator.share({ title, text: title, url }); $('#extDlg').close(); return; }
  } catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; }
  if (await copyText(url)) toast('Enlace copiado: pégalo en la app o programa que uses'); else prompt('Copia este enlace', url);
  $('#extDlg').close();
};
$('#extCopy').onclick = async () => {
  if (!extTrack) return; const url = ytUrl(extTrack);
  if (await copyText(url)) toast('Enlace copiado'); else prompt('Copia este enlace', url);
  $('#extDlg').close();
};

// Orden de reproducción con lápiz
function fixQi() { if (current) { const j = queue.findIndex(x => x.id === current.id); if (j >= 0) qi = j; } }
function openQueue() {
  if (!queue.length) return toast('No hay nada en reproducción');
  queue = [...queue];   // la cola se edita sin cambiar la lista original
  bindList($('#queueList'), queue, 'queue');
  $('#queueDlg').showModal();
}
$('#queueDlg').addEventListener('close', () => { if (!$('#nowPlaying').hidden) renderNowPlaying(); });

// ---------- Playlists ----------
function plCard(p) {
  return `<li data-id="${p.id}" class="${p.kind === 'fav' ? 'fav' : ''}"><img src="${esc(plArt(p))}" alt=""><strong>${p.kind === 'fav' ? '&#9829; ' : ''}${esc(p.name)}</strong><span>${p.tracks.length} ${p.tracks.length === 1 ? "canción" : "canciones"}</span></li>`;
}
function renderPlaylists() {
  editMode = false;
  $('#plDetail').hidden = true; $('#plLists').hidden = false;
  $('#favLists').innerHTML = favSections().map(plCard).join('');
  const normal = playlists.filter(p => p.kind !== 'fav');
  $('#playlists').innerHTML = normal.map(plCard).join('') || '<p class="hint">Todavía no tienes playlists. Crea una o impórtala.</p>';
  const open = e => { const li = e.target.closest('li[data-id]'); if (li) openPlaylist(li.dataset.id); };
  $('#playlists').onclick = open; $('#favLists').onclick = open;
}
function openPlaylist(id) {
  openPl = playlists.find(p => p.id === id); if (!openPl) return renderPlaylists();
  $('#plLists').hidden = true; $('#plDetail').hidden = false;
  $('#plTitle').textContent = openPl.name;
  $('#plCover').src = plArt(openPl);
  $('#plEdit').textContent = editMode ? 'Listo' : 'Editar';
  $('#plEdit').classList.toggle('primary', editMode);
  $('#plEditBar').hidden = !editMode;
  $('#plRename').value = openPl.name;
  bindList($('#plTracks'), openPl.tracks, 'pl');
}
function createPlaylist(name, tracks = [], kind = 'normal') {
  const p = { id: uid(), name: name || 'Mi playlist', tracks, kind, created: Date.now() };
  playlists.push(p); store.save(playlists); return p;
}
$('#plEdit').onclick = () => { editMode = !editMode; openPlaylist(openPl.id); };
$('#plRename').onchange = e => { const n = e.target.value.trim(); if (n) { openPl.name = n; store.save(playlists); $('#plTitle').textContent = n; } };
$('#plCoverBtn').onclick = async () => { if (await changeArt('pl:' + openPl.id)) openPlaylist(openPl.id); };
$('#plSort').onchange = e => {
  const k = e.target.value; if (!k) return;
  const cmp = { title: (a, b) => a.title.localeCompare(b.title, 'es'), artist: (a, b) => (a.artist || '').localeCompare(b.artist || '', 'es'), reverse: null }[k];
  if (k === 'reverse') openPl.tracks.reverse(); else openPl.tracks.sort(cmp);
  store.save(playlists); e.target.value = ''; openPlaylist(openPl.id);
};
$('#newPlBtn').onclick = () => { const n = $('#newPlName').value.trim(); if (!n) return toast('Escribe un nombre'); createPlaylist(n); $('#newPlName').value = ''; renderPlaylists(); toast('Playlist creada'); };
$('#plBack').onclick = renderPlaylists;
$('#plPlay').onclick = () => { const i = openPl.tracks.findIndex(t => !t.missing); if (i >= 0) playQueue(openPl.tracks, i); else toast('Ninguna canción tiene fuente para sonar'); };
$('#plDelete').onclick = () => {
  if (openPl.kind === 'fav' && favSections().length === 1) return toast('Necesitas al menos un apartado de Corazones');
  if (!confirm(`¿Borrar "${openPl.name}"?`)) return; playlists = playlists.filter(p => p !== openPl); store.save(playlists); renderPlaylists();
};
$('#plExport').onclick = () => {
  const can = openPl.tracks.filter(t => (t.downloadable || t.local) && !t.missing).length;
  $('#exName').textContent = openPl.name;
  $('#exDownloadAll').textContent = `Descargar al móvil las canciones permitidas (${can} de ${openPl.tracks.length})`;
  $('#exDownloadAll').disabled = !can;
  $('#exportDlg').showModal();
};
const safeName = n => (n || 'RITMO').replace(/[\\/:*?"<>|]/g, '').trim() || 'RITMO';
$('#exportDlg').onclick = async e => {
  const b = e.target.closest('button[data-ex]'); if (!b) return;
  const p = openPl, kind = b.dataset.ex;
  if (kind === 'csv') await saveBlob(new Blob([playlistToCSV(p)], { type: 'text/csv' }), safeName(p.name) + '.csv');
  if (kind === 'm3u') await saveBlob(new Blob([playlistToM3U(p)], { type: 'audio/x-mpegurl' }), safeName(p.name) + '.m3u');
  if (kind === 'txt') await saveBlob(new Blob([playlistToTXT(p)], { type: 'text/plain' }), safeName(p.name) + '.txt');
  if (kind === 'xspf') await saveBlob(new Blob([playlistToXSPF(p)], { type: 'application/xspf+xml' }), safeName(p.name) + '.xspf');
  if (kind === 'yt') openInYouTube(p);
  if (kind === 'transfer') await transferToApps([p]);
  if (kind === 'backup') await exportBackup([p], true);
  if (kind === 'dl') await downloadPlaylist(p);
  if (kind === 'share') $('#devSharePl').click();
};
// 3.3: llevar listas a otras apps de música
function openInYouTube(p) {
  const urls = youTubeListUrls(p);
  if (!urls.length) { $('#exStatus').textContent = tr('Ninguna canción de esta lista viene de YouTube. Usa "Pasar a Spotify, Apple Music, Amazon..." y elige YouTube Music.'); return; }
  window.__ytExport = urls;
  window.open(urls[0], '_blank');
  $('#exStatus').textContent = (urls.length > 1 ? `${tr('YouTube abre hasta 50 canciones cada vez: esta lista va en')} ${urls.length} ${tr('partes')}. ` : '') + tr('En YouTube toca "Guardar" o "Guardar lista" para tenerla en tu cuenta.');
}
async function transferToApps(pls) {
  const many = pls.length > 1;
  const csv = many ? playlistsToCSV(pls) : playlistToCSV(pls[0]);
  await saveBlob(new Blob([csv], { type: 'text/csv' }), many ? `Mis listas RITMO ${new Date().toISOString().slice(0, 10)}.csv` : safeName(pls[0].name) + '.csv');
  window.__transferCsv = csv;
  const msg = tr('Ya tienes el CSV en Descargas. Ahora se abre TuneMyMusic (gratis, sin instalar nada): elige "Subir archivo", sube ese CSV y elige la app de destino (Spotify, Apple Music, Amazon Music, YouTube Music, Deezer o Tidal). Esas apps no dejan meter listas desde otra app sin su permiso, por eso hace falta este paso.');
  if ($('#exStatus')) $('#exStatus').textContent = msg;
  toast(tr('CSV guardado. Súbelo en TuneMyMusic'));
  setTimeout(() => window.open('https://www.tunemymusic.com/es/transfer', '_blank'), 700);
  return msg;
}
$('#plExportAll')?.addEventListener('click', async () => {
  const pls = playlists.filter(p => p.tracks.length);
  if (!pls.length) return toast('Todavía no tienes listas con canciones');
  $('#exportAllDlg').showModal(); $('#exAllCount').textContent = `${pls.length} ${tr('listas')}, ${pls.reduce((n, p) => n + p.tracks.length, 0)} ${tr('canciones')}`;
});
$('#exportAllDlg')?.addEventListener('click', async e => {
  const b = e.target.closest('button[data-exall]'); if (!b) return;
  const pls = playlists.filter(p => p.tracks.length), k = b.dataset.exall;
  if (k === 'transfer') { $('#exAllStatus').textContent = await transferToApps(pls); }
  if (k === 'csv') { await saveBlob(new Blob([playlistsToCSV(pls)], { type: 'text/csv' }), `Mis listas RITMO ${new Date().toISOString().slice(0, 10)}.csv`); $('#exAllStatus').textContent = tr('CSV con todas tus listas guardado en Descargas.'); }
  if (k === 'backup') await exportBackup(pls, false);
});
window.__cmExport = { openInYouTube, transferToApps }; window.__cmOpenPl = id => openPlaylist(id);
$('#plImportGo')?.addEventListener('click', () => show('import'));
async function downloadPlaylist(p) {
  const todo = p.tracks.filter(t => (t.downloadable || t.local) && !t.missing && !downloads.some(d => d.id === t.id));
  let ok = 0;
  for (const [i, t] of todo.entries()) { $('#exStatus').textContent = `Descargando ${i + 1} de ${todo.length}: ${t.title}`; if (await saveOffline(t, true)) ok++; }
  const skipped = p.tracks.length - p.tracks.filter(t => downloads.some(d => d.id === t.id)).length;
  $('#exStatus').textContent = `${ok} canciones nuevas guardadas en el móvil.` + (skipped ? ` ${skipped} no se pueden descargar porque el artista o la plataforma no lo permiten; puedes escucharlas con conexión.` : '');
  if (!$('#plDetail').hidden) openPlaylist(p.id);
}

let pendingAdd = null;
let openAddDialog = function (t, kind) {
  pendingAdd = t;
  let opts = playlists.filter(p => (kind === 'fav') === (p.kind === 'fav'));
  if (!opts.length) { createPlaylist('Mi playlist'); opts = playlists.filter(p => p.kind !== 'fav'); }
  $('#addTitle').textContent = kind === 'fav' ? 'Añadir a Corazones' : 'Añadir a una lista';
  $('#addSel').innerHTML = opts.map(p => `<option value="${p.id}">${esc(p.name)}${p.tracks.some(x => x.id === t.id) ? ' (ya está)' : ''}</option>`).join('');
  $('#addDlg').showModal();
}
$('#addDlg').onclose = () => {
  if ($('#addDlg').returnValue !== 'ok' || !pendingAdd || $('#addSel').value === '__new') return;
  const p = playlists.find(x => x.id === $('#addSel').value);
  if (p.tracks.some(x => x.id === pendingAdd.id)) { p.tracks = p.tracks.filter(x => x.id !== pendingAdd.id); toast(`Quitada de ${p.name}`); }
  else { p.tracks.push({ ...pendingAdd }); toast(`Añadida a ${p.name}`); }
  store.save(playlists);
  if (!$('#plDetail').hidden && openPl) openPlaylist(openPl.id);
  else if (lastResults.length) bindList($('#results'), lastResults, 'search');
};

// ---------- Importación ----------
async function runImport(name, items, quiet = false) {
  if (!items.length) { if (!quiet) toast('No encontré canciones en lo que has pegado'); return null; }
  $('#impProgress').hidden = false;
  const out = new Array(items.length); let done = 0, found = 0, next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++; const want = items[i];
      // 3.3: listas de YouTube por archivo (Google Takeout) traen el vídeo exacto: se usa tal cual
      if (want.videoId) {
        let info = null; if (!want.title) { try { info = await linkIO.json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + want.videoId)); } catch { } }
        out[i] = ytItem(want.videoId, want.title || info?.title || 'Vídeo de YouTube', want.artist || info?.author_name || '');
        found++; done++; $('#impBar').value = (done / items.length) * 100; $('#impMsg').textContent = `${done} de ${items.length} revisadas, ${found} encontradas`;
        continue;
      }
      const m = await matchTrack(want, fetch, srcOpts());
      out[i] = m ? { ...m } : { id: 'missing:' + uid(), title: want.title, artist: want.artist, missing: true };
      if (!out[i].artwork) { const c = await findCover(want); if (c) Object.assign(out[i], c); }
      if (m) found++;
      done++; $('#impBar').value = (done / items.length) * 100;
      $('#impMsg').textContent = `${done} de ${items.length} revisadas, ${found} encontradas`;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const p = createPlaylist(name, out);
  $('#impMsg').textContent = `Listo: ${found} de ${items.length} canciones con fuente legal. Las demás quedan en la lista para cantarlas con letra.`;
  if (quiet) return { p, found, total: items.length };
  toast('Playlist importada'); show('playlists'); openPlaylist(p.id);
  setTimeout(() => { $('#impProgress').hidden = true; }, 4000);
  return { p, found, total: items.length };
}
// 3.3: un archivo puede traer varias listas (Spotify "Descargar tus datos", iTunes/Apple Music XML)
async function importFileText(fileName, txt, forcedName = '') {
  const ext = fileName.toLowerCase().split('.').pop();
  if (ext === 'cantamusica' || (ext === 'json' && /cantamusica-backup|"playlists"\s*:\s*\[\s*\{\s*"id"/.test(txt))) { try { await importBackup(txt); show('playlists'); } catch { toast('Ese archivo no es una copia de RITMO'); } return; }
  let lists = (ext === 'm3u' || ext === 'm3u8' || /^#EXTM3U/.test(txt)) ? [{ name: fileName.replace(/\.\w+$/, ''), items: parseM3U(txt) }] : parsePlaylistFile(fileName, txt);
  if (!lists || !lists.length || !lists.some(l => l.items.length)) return toast('No encontré canciones en ese archivo');
  lists = lists.filter(l => l.items.length);
  if (lists.length === 1) return runImport(forcedName || lists[0].name || 'Importada', lists[0].items);
  if (!confirm(`${tr('Este archivo trae')} ${lists.length} ${tr('listas')}: ${lists.slice(0, 6).map(l => l.name).join(', ')}${lists.length > 6 ? '...' : ''}. ${tr('¿Las importo todas?')}`)) return;
  let made = 0;
  for (const [k, l] of lists.entries()) { $('#impMsg').textContent = `${tr('Lista')} ${k + 1} ${tr('de')} ${lists.length}: ${l.name}`; if (await runImport(l.name, l.items, true)) made++; }
  toast(`${made} ${tr('listas importadas')}`); show('playlists'); renderPlaylists();
  setTimeout(() => { $('#impProgress').hidden = true; }, 4000);
}
window.__cmImportFile = importFileText;
$('#impTextBtn').onclick = () => {
  const txt = $('#impText').value;
  const items = /[,;\t]/.test(txt.split('\n')[0]) && /title|track|titulo|título|name|nombre/i.test(txt.split('\n')[0]) ? parseCSV(txt) : parseTextList(txt);
  runImport($('#impName').value.trim() || 'Importada', items);
};
$('#impFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const txt = await f.text(); e.target.value = '';
  importFileText(f.name, txt, $('#impName').value.trim());
};
// Guía por app: cómo sacar la lista de cada una
$('#impGuide')?.addEventListener('click', e => {
  const b = e.target.closest('[data-app]'); if (!b) return;
  document.querySelectorAll('#impGuide [data-app]').forEach(x => x.classList.toggle('on', x === b));
  $('#impGuideTxt').textContent = IMPORT_HOWTO[b.dataset.app] || '';
});
const IMPORT_HOWTO = {
  spotify: 'Con enlace: en Spotify abre la lista, toca los tres puntos > Compartir > Copiar enlace y pégalo arriba. Con archivo: en spotify.com > Cuenta > Privacidad > "Descargar tus datos" te mandan Playlist1.json con todas tus listas; súbelo abajo y se importan todas a la vez.',
  youtube: 'Con enlace: en YouTube o YouTube Music abre la lista > Compartir > Copiar enlace y pégalo arriba (la lista tiene que ser pública u oculta, no privada). Con archivo: en takeout.google.com elige "YouTube y YouTube Music" > listas de reproducción; cada lista viene en un CSV que puedes subir abajo.',
  apple: 'Con enlace: en Apple Music abre la lista > Compartir > Copiar enlace y pégalo arriba. Con archivo: en iTunes o Música del ordenador, Archivo > Biblioteca > Exportar lista (formato XML) y súbelo abajo.',
  amazon: 'Amazon Music no deja leer sus listas desde fuera. Pásala primero a un CSV con tunemymusic.com (gratis, sin instalar nada) y súbelo abajo.',
  deezer: 'En Deezer abre la lista > Compartir > Copiar enlace y pégalo arriba.',
  otras: 'Tidal, SoundCloud y otras: copia el enlace de la lista y pégalo arriba. Si no la lee, expórtala con tunemymusic.com o soundiiz.com a CSV. También valen M3U, PLS y XSPF de VLC, Winamp o cualquier reproductor, y texto con una canción por línea: "Artista - Título".',
};
// ----- 3.1: pegar el enlace de una playlist de cualquier app (Spotify, YouTube, Deezer, Apple Music...) -----
const linkIO = {
  async text(url) {
    const http = isNative() && window.Capacitor.Plugins?.CapacitorHttp;
    if (http) {
      const r = await http.get({ url, responseType: 'text', connectTimeout: 12000, readTimeout: 12000, headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 'Accept-Language': 'es-ES,es;q=0.9' } });
      if (r.status >= 400) throw new Error('HTTP ' + r.status);
      return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
    }
    try { const r = await fetch(url); if (!r.ok) throw new Error(); return await r.text(); }
    catch { throw Object.assign(new Error('En la versión web el navegador no deja leer esa página. Abre el enlace en la app de Android o usa el CSV.'), { cors: true }); }
  },
  async json(url) { const t = await linkIO.text(url); return JSON.parse(t); },
  get jsonp() { return isNative() ? null : url => jsonpGet(url); },
  async resolve(url) {
    const http = isNative() && window.Capacitor.Plugins?.CapacitorHttp;
    if (!http) return null;
    const r = await http.get({ url, responseType: 'text', connectTimeout: 10000, readTimeout: 10000 });
    return r.url || (String(r.data).match(/https:\/\/(open\.spotify\.com|www\.deezer\.com)[^"'\s<]+/) || [])[0] || null;
  },
  ytPlaylist: id => ytPlaylistFree(id),
};
async function importLink(raw) {
  const url = String(raw || '').match(/https?:\/\/\S+|spotify:\S+/)?.[0] || String(raw || '').trim();
  if (!url) return toast('Pega el enlace de la playlist');
  const d = detectMusicLink(url);
  $('#linkMsg').textContent = d ? `Leyendo la lista de ${d.service}...` : '';
  $('#linkBtn').disabled = true;
  try {
    const r = await importFromLink(url, linkIO);
    $('#linkMsg').textContent = `${r.service}: "${r.name}", ${r.items.length} canciones. Buscándolas en fuentes legales...`;
    await runImport($('#linkName').value.trim() || r.name, r.items);
    $('#linkUrl').value = ''; $('#linkName').value = '';
  } catch (err) { $('#linkMsg').textContent = err.message; toast(err.message); }
  finally { $('#linkBtn').disabled = false; }
}
$('#linkBtn').onclick = () => importLink($('#linkUrl').value);
$('#linkPaste').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (t) { $('#linkUrl').value = t.trim(); importLink(t); } else toast('No hay nada copiado'); } catch { toast('Mantén pulsado el cuadro y elige Pegar'); $('#linkUrl').focus(); } };
window.__cmLink = { importLink, linkIO };
$('#ytBtn').onclick = async () => {
  try { runImport('YouTube', await importYouTube($('#ytUrl').value, ls.get('cm_settings', {}).yt)); }
  catch (err) { toast(err.message); }
};
$('#spLogin').onclick = () => spotifyLogin(ls.get('cm_settings', {}).sp).catch(err => toast(err.message));
$('#spBtn').onclick = async () => {
  try { runImport('Spotify', await importSpotify($('#spUrl').value)); } catch (err) { toast(err.message); }
};
function spState() {
  const ok = localStorage.getItem('sp_token') && Date.now() < +localStorage.getItem('sp_expires');
  $('#spState').textContent = ok ? 'Sesión iniciada' : 'Sin sesión';
}

// ---------- Ajustes ----------
function loadSettings() {
  const s = ls.get('cm_settings', {});
  $('#setYt').value = s.yt || ''; $('#setSp').value = s.sp || ''; $('#setAudd').value = s.audd || '';
  $('#redirUri').textContent = location.origin + location.pathname;
}
$('#saveSettings').onclick = () => { ls.set('cm_settings', { yt: $('#setYt').value.trim(), sp: $('#setSp').value.trim(), audd: $('#setAudd').value.trim() }); toast('Ajustes guardados'); };

// ---------- Descargas y música propia ----------
async function saveOffline(t, quiet = false) {
  try {
    if (!quiet) toast('Descargando...');
    // En calidad máxima se baja el archivo original del artista si lo ofrece
    let r = null;
    if (quality() === 'max' && t.download && !isNative()) { try { r = await fetch(t.download); if (!r.ok) r = null; } catch { r = null; } }
    let blob = r ? await r.blob() : null;
    if (!blob) blob = await fetchBlob(t.stream);
    // Todo se guarda en MP3: si el archivo viene en otro formato se convierte en el móvil
    try {
      if (!(await isMp3Blob(blob))) {
        if (!quiet) toast('Convirtiendo a MP3...');
        blob = await toMp3(blob, { max: 320, high: 192, saver: 128 }[quality()] || 192);
      } else if (blob.type !== 'audio/mpeg') blob = new Blob([blob], { type: 'audio/mpeg' });
    } catch { /* si el móvil no sabe leer el formato se guarda tal cual */ }
    await audioDB.put(t.id, blob);
    t.fileInfo = `${(blob.type.split('/')[1] || 'audio').replace('mpeg', 'mp3').split(';')[0].toUpperCase()} · ${(blob.size / 1048576).toFixed(1)} MB`;
    if (!t.artwork) { const c = await findCover(t); if (c) Object.assign(t, c); }
    downloads.push({ ...t, savedAt: Date.now() }); ls.set('cm_downloads', downloads);
    navigator.storage?.persist?.();   // pide al sistema que no borre las descargas
    if (!quiet) toast('Guardada en Descargadas para escuchar sin conexión');
    // Y además como archivo MP3 en el móvil (carpeta Música, Descargas o la que elijas, también la tarjeta SD)
    if (!quiet && t.fileExport !== false && saveWhere() !== 'app') await saveToDevice(t, blob);
    return true;
  } catch { if (!quiet) toast('No se pudo descargar esta canción'); return false; }
}
// Copia la canción guardada a la app Archivos del iPhone (o a Descargas en otros sistemas)
// Descarga un archivo: en la app nativa con la conexión del móvil (sin las limitaciones del navegador)
const isNative = () => !!window.Capacitor?.isNativePlatform?.();
async function fetchBlob(url) {
  const http = isNative() && window.Capacitor.Plugins?.CapacitorHttp;
  if (http) {
    const r = await http.get({ url, responseType: 'blob', connectTimeout: 20000, readTimeout: 120000 });
    if (r.status >= 400) throw new Error('HTTP ' + r.status);
    const bin = atob(String(r.data).replace(/^data:[^,]*,/, '')); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: r.headers?.['Content-Type'] || r.headers?.['content-type'] || 'audio/mpeg' });
  }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob();
}
const saveWhere = () => ls.get('cm_savewhere', 'musica');   // musica | descargas | elegir | app
const mp3Name = t => `${t.artist ? t.artist + ' - ' : ''}${t.title}.mp3`.replace(/[\\/:*?"<>|]/g, '');
let guardarMp3 = null;
function nativeSaver() {
  if (!isNative() || window.Capacitor.getPlatform() !== 'android') return null;
  return guardarMp3 ||= (window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('GuardarMp3') : window.Capacitor.Plugins.GuardarMp3);
}
// Guarda el MP3 como archivo fuera de la app: Música/CantaMusica, Descargas/CantaMusica o la carpeta que elijas (tarjeta SD)
async function saveToDevice(t, blob, where = saveWhere()) {
  const name = mp3Name(t);
  const saver = nativeSaver();
  if (saver) {
    try {
      const datos = (await blobToDataURL(blob)).split(',')[1];
      if (where === 'elegir') { await saver.guardarComo({ nombre: name, datos }); toast('MP3 guardado en la carpeta que elegiste'); }
      else { const r = await saver.guardarEnMusica({ nombre: name, datos, carpeta: where === 'descargas' ? 'descargas' : 'musica' }); toast('MP3 guardado en ' + (r.ruta || 'Música/CantaMusica').replace('Music/', 'Música/').replace('Download/', 'Descargas/')); }
      t.savedTo = where; return true;
    } catch (e) { if (!/cancel/i.test(e.message)) toast(e.message); return false; }
  }
  await saveBlob(blob, name); t.savedTo = 'archivos'; return true;
}
async function exportFile(t, where) {
  if (t.fileExport === false) return toast('Esta canción se escucha sin conexión dentro de la app, pero el artista no permite sacar el archivo');
  const blob = await audioDB.get(t.id); if (!blob) return toast('No encuentro el archivo');
  if (/mpeg|mp3/.test(blob.type) || nativeSaver()) return saveToDevice(t, blob, where || (saveWhere() === 'app' ? 'musica' : saveWhere()));
  const ext = (blob.type.split('/')[1] || 'mp3').replace('mpeg', 'mp3').split(';')[0];
  const name = `${t.artist ? t.artist + ' - ' : ''}${t.title}.${ext}`.replace(/[\\/:*?"<>|]/g, '');
  await saveBlob(blob, name);
}
// Guarda un archivo: en el iPhone abre "Guardar en Archivos"; en el resto, lo descarga
async function saveBlob(blob, name) {
  // Dentro de la app de Android o iPhone se guarda con el sistema de archivos nativo y se abre el menú Compartir
  const cap = window.Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem) {
    try {
      const data = (await blobToDataURL(blob)).split(',')[1];
      const { uri } = await cap.Plugins.Filesystem.writeFile({ path: name, data, directory: 'DOCUMENTS', recursive: true });
      toast('Guardado en Documentos: ' + name);
      if (cap.Plugins.Share) await cap.Plugins.Share.share({ title: name, files: [uri] }).catch(() => {});
      return;
    } catch (e) { toast('No se pudo guardar el archivo: ' + e.message); return; }
  }
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
  window.__lastSaved = { name, size: blob.size };
}
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const dataURLToBlob = async u => (await fetch(u)).blob();

// Copia completa: listas, favoritas, carátulas, descargas, grabaciones y (si se quiere) tu música
async function exportBackup(onlyPlaylists = null, includeAudio = $('#bkAudio')?.checked) {
  const pls = onlyPlaylists || playlists;
  const ids = new Set(pls.flatMap(p => p.tracks.map(t => t.id)));
  const dls = onlyPlaylists ? downloads.filter(d => ids.has(d.id)) : downloads;
  const recs = onlyPlaylists ? [] : recordings;
  const audio = {};
  if (includeAudio) {
    const want = [...dls.map(d => d.id), ...recs.map(r => r.id)];
    for (const [i, id] of want.entries()) {
      $('#bkStatus').textContent = `Preparando ${i + 1} de ${want.length} archivos...`;
      const b = await audioDB.get(id); if (b) audio[id] = await blobToDataURL(b);
    }
  }
  const art = {}; for (const k of Object.keys(customArt)) if (!onlyPlaylists || ids.has(k) || pls.some(p => 'pl:' + p.id === k)) art[k] = customArt[k];
  const data = buildBackup({ playlists: pls, downloads: dls, recordings: recs, customArt: art, settings: { shuffle, repeat } }, audio);
  const date = new Date().toISOString().slice(0, 10);
  const name = onlyPlaylists ? `${safeName(pls[0].name)}.cantamusica` : `Mi biblioteca RITMO ${date}.cantamusica`;
  await saveBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), name);
  $('#bkStatus').textContent = `Copia lista: ${pls.length} listas, ${dls.length} canciones guardadas${includeAudio ? ' (con sus archivos)' : ''}.`;
}
async function importBackup(text) {
  const backup = JSON.parse(text);
  const r = mergeBackup({ playlists, downloads, recordings, customArt }, backup);
  for (const [id, url] of Object.entries(backup.audio || {})) await audioDB.put(id, await dataURLToBlob(url));
  playlists = r.playlists; downloads = r.downloads; recordings = r.recordings; customArt = r.customArt;
  store.save(playlists); ls.set('cm_downloads', downloads); ls.set('cm_recordings', recordings);
  try { ls.set('cm_art', customArt); } catch {}
  navigator.storage?.persist?.();
  toast(`Importado: ${r.stats.playlists} listas nuevas, ${r.stats.songs} canciones, ${r.stats.files} archivos de música`);
  return r.stats;
}
$('#bkExport').onclick = () => exportBackup();
$('#bkImport').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const st = await importBackup(await f.text()); $('#bkStatus').textContent = `Copia importada: ${st.playlists} listas nuevas, ${st.songs} canciones y ${st.files} archivos.`; renderDownloads(); }
  catch (err) { toast(err.message.includes('JSON') ? 'Ese archivo no es una copia de RITMO' : err.message); }
  e.target.value = '';
};
// Reduce una imagen (por ejemplo la carátula que viene dentro del MP3) a 300 px
function shrinkImage(blob) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => { const S = 300, c = document.createElement('canvas'); c.width = c.height = S;
      const k = Math.max(S / img.width, S / img.height); c.getContext('2d').drawImage(img, (S - img.width * k) / 2, (S - img.height * k) / 2, img.width * k, img.height * k);
      res(c.toDataURL('image/jpeg', 0.82)); };
    img.onerror = () => res(null); img.src = URL.createObjectURL(blob);
  });
}
async function addLocalFiles(files) {
  const added = [];
  const list = [...files].filter(f => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i.test(f.name));
  for (const [i, f] of list.entries()) {
    $('#dlStatus').textContent = `Añadiendo ${i + 1} de ${list.length}: ${f.name}`;
    const id = 'local:' + uid();
    await audioDB.put(id, f);
    const tags = readID3(await f.slice(0, 2 * 1024 * 1024).arrayBuffer()) || {};
    const fromName = splitArtistTitle(f.name.replace(/\.\w+$/, '').replace(/_/g, ' ').replace(/^\d+\s*[-.]\s*/, ''));
    const meta = { title: tags.title || fromName.title, artist: tags.artist || fromName.artist, album: tags.album || '' };
    const dur = await new Promise(res => { const a = new Audio(URL.createObjectURL(f)); a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(0); setTimeout(() => res(0), 4000); });
    const t = { id, ...meta, duration: Math.round(dur || 0), source: 'Mi música', full: true, local: true, artwork: '', savedAt: Date.now() };
    if (tags.picture) { const img = await shrinkImage(new Blob([tags.picture.data], { type: tags.picture.mime })); if (img) { customArt[id] = img; } }
    if (!customArt[id]) { const cover = await findCover(meta); if (cover) { t.artwork = cover.artwork; t.album ||= cover.album; } }
    downloads.push(t); added.push(t);
  }
  try { ls.set('cm_art', customArt); } catch {}
  ls.set('cm_downloads', downloads); navigator.storage?.persist?.();
  if (added.length && $('#dlMakeList').checked) {
    const p = createPlaylist(`Mi música ${new Date().toLocaleDateString('es-ES')}`, added.map(t => ({ ...t })));
    $('#dlStatus').textContent = `${added.length} canciones añadidas y lista "${p.name}" creada.`;
  } else $('#dlStatus').textContent = `${added.length} canciones añadidas.`;
  renderDownloads(); toast('Música añadida');
}
$('#localFiles').onchange = async e => { await addLocalFiles(e.target.files); e.target.value = ''; };
$('#localFolder').onchange = async e => { await addLocalFiles(e.target.files); e.target.value = ''; };
// También se pueden arrastrar archivos encima de la sección en el ordenador
$('#view-downloads').addEventListener('dragover', e => e.preventDefault());
$('#view-downloads').addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) addLocalFiles(e.dataTransfer.files); });
// Apartado "Descargadas": todas las canciones guardadas en el móvil, con buscador, filtros y orden
let dlFilter = 'todas';
$('#dlEdit').onclick = () => { dlEditMode = !dlEditMode; if (dlEditMode) { $('#dlSort').value = 'orden'; $('#dlSearch').value = ''; toast(tr('Toca las flechas para cambiar de sitio las canciones')); } renderDownloads(); };
function dlVisible() {
  const q = normalizeText($('#dlSearch').value);
  let list = downloads.filter(t => dlFilter === 'todas' || (dlFilter === 'propias' ? t.local : !t.local));
  if (q) list = list.filter(t => normalizeText(`${t.title} ${t.artist} ${t.album || ''}`).includes(q));
  const sort = $('#dlSort').value;
  if (sort === 'recientes') list = list.map((t, i) => [t, t.savedAt || i]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  if (sort === 'titulo') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'es'));
  if (sort === 'artista') list = [...list].sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'es') || a.title.localeCompare(b.title, 'es'));
  return list;
}
function renderDownloads() {
  const list = dlVisible();
  const mb = downloads.reduce((n, t) => n + (parseFloat(String(t.fileInfo || '').match(/([\d.]+) MB/)?.[1]) || 0), 0);
  $('#dlCount').textContent = `${downloads.length} ${downloads.length === 1 ? 'canción' : 'canciones'}`;
  $('#dlSize').textContent = downloads.length ? ` · ${mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb.toFixed(1) + ' MB'} en el móvil` : '';
  $('#dlPlayAll').disabled = $('#dlShuffleAll').disabled = !list.length;
  $('#dlEdit').classList.toggle('primary', dlEditMode); $('#dlEdit').querySelector('span').textContent = dlEditMode ? tr('Listo') : tr('Ordenar');
  bindList($('#downloads'), list, 'dl');
  if (!downloads.length) $('#downloads').innerHTML = '<p class="hint">Todavía no has descargado ninguna canción. Busca una y pulsa "Descargar MP3", o añade tus propios archivos aquí abajo.</p>';
  else if (!list.length) $('#downloads').innerHTML = '<p class="hint">Ninguna descarga coincide con la búsqueda.</p>';
  $('#recordings').innerHTML = recordings.map((r, i) => `<li class="track" data-i="${i}"><div class="meta"><strong>${esc(r.title)}</strong><span>${new Date(r.date).toLocaleString('es-ES')} · puntuación ${r.score} %</span></div>
    <div class="acts"><button data-a="play">Escuchar</button><button data-a="get">Guardar archivo</button><button data-a="del">Borrar</button></div></li>`).join('')
    || '<p class="hint">Aún no has grabado ninguna actuación.</p>';
  $('#recordings').onclick = async e => {
    const btn = e.target.closest('button'); if (!btn) return;
    const r = recordings[+btn.closest('li').dataset.i];
    const blob = await audioDB.get(r.id);
    if (btn.dataset.a === 'play' && blob) { const a = new Audio(URL.createObjectURL(blob)); a.play(); }
    if (btn.dataset.a === 'get' && blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${r.title}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`; a.click(); }
    if (btn.dataset.a === 'del') { await audioDB.del(r.id); recordings = recordings.filter(x => x !== r); ls.set('cm_recordings', recordings); renderDownloads(); }
  };
}

// ---------- Reproductor ----------
async function sourceFor(t) {
  if (downloads.some(d => d.id === t.id)) {
    if (!objectUrls.has(t.id)) { const b = await audioDB.get(t.id); if (b) objectUrls.set(t.id, URL.createObjectURL(b)); }
    if (objectUrls.has(t.id)) return objectUrls.get(t.id);
  }
  return t.stream;
}
function setCurrentInfo(t) {
  current = t;
  try { copyrightNotice(t); } catch {}
  $('#npTitle').textContent = t.title; $('#npArtist').textContent = t.artist;
  $('#npArt').src = artOf(t); $('#kArt').src = artOf(t);
  $('#kSong').textContent = t.title; $('#kArtist').textContent = t.artist;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: [{ src: lockArtFor(t) }] });
  lockLine = ''; npLyIdx = -2;
  if ($('#view-karaoke').classList.contains('active') || lockLyr() || npStyle === 'letras') loadLyrics();
  if ($('#view-dj').classList.contains('active')) renderDj();
  setTimeout(syncMedia, 0);
  refreshKaraokeButtons();
  applyBackground();
  try { if (thumbCfg.kind === 'caratula' || thumbCfg.fill === 'cover') applyThumb(); } catch {}
  try { if (pbCfg.auto !== 'fijo') songButtons(t); } catch {}
  if (!$('#nowPlaying').hidden) renderNowPlaying();
}
// ---------- Aviso al empezar cada canción ----------
const songNotify = () => ls.get('cm_songnotify', true);
let lastNotified = '';
function notifySong(t) {
  if (!t || !songNotify() || lastNotified === t.id) return;
  lastNotified = t.id;
  const titulo = t.title, texto = `${t.artist ? t.artist + ' · ' : ''}${tr('Reproduciendo')}`;
  window.__lastNotice = { titulo, texto };
  const bg = nativeBg();
  if (bg && typeof bg.avisarCancion === 'function') { bg.avisarCancion({ titulo, texto, canal: tr('Aviso al empezar cada canción') }).catch(() => {}); return; }
  // Web y ordenador: notificación del navegador si se dio permiso y la app no está a la vista
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try { const n = new Notification(titulo, { body: texto, icon: artOf(t), tag: 'cancion', silent: true }); setTimeout(() => n.close(), 6000); } catch {}
  }
}
let lockRecursion = false;
let qFromNav = false;
async function playQueue(list, i) {
  if (!qFromNav && typeof chorusStarting !== 'undefined' && !chorusStarting) chorusQ = null;   // "Solo estribillos" solo sigue al pasar de canción
  qFromNav = false;
  queue = list; qi = i;
  let t = list[i]; if (!t || t.missing) return next();
  setCurrentInfo(t);
  // Canciones de Spotify o reconocidas: se busca dónde escucharlas enteras
  // Canciones del catálogo (o vistas previas de listas antiguas): se busca la versión entera
  const preview = !t.full && !t.local && !t.videoId;
  if ((t.needsMatch || (preview && fullOnly())) && !downloads.some(d => d.id === t.id)) {
    toast('Buscando la canción completa...');
    const m = await matchTrack(t, fetch, srcOpts());
    if (m) { t = { ...m, title: t.title, artist: t.artist, album: t.album || m.album, artwork: t.artwork || m.artwork, id: m.id }; list[i] = t; setCurrentInfo(t); store.save(playlists); if (lastResults === list) bindList($('#results'), lastResults, 'search'); }
    else if (fullOnly()) { toast('No encuentro esta canción completa ahora mismo. Prueba otra vez o pulsa "Abrir en..." para oírla en tu app'); return; }
    else if (t.stream || t.previewStream) { t.stream = t.stream || t.previewStream; toast('Aquí solo hay 30 s. Con "Abrir en..." la escuchas entera en tu app'); }
    else { toast('No encuentro una fuente para esta canción'); return; }
  }
  scorer.reset();
  if (t.videoId && !downloads.some(d => d.id === t.id) && isLocked() && !lockRecursion) {
    // Con el móvil bloqueado YouTube no suena: misma canción de fuente libre o la siguiente que pueda sonar
    lockRecursion = true;
    try {
      const alt = await prepareScreenOffAlt(t).catch(() => null);
      if (alt) { list[i] = { ...alt, title: t.title, artist: t.artist, artwork: t.artwork || alt.artwork, fromYouTube: t.videoId }; ytSwitchedInBg = alt.source || 'otra fuente'; lockRecursion = false; return playQueue(list, i); }
      lockRecursion = false;
      if (await playNextLockable(i + 1)) return;
    } finally { lockRecursion = false; }
  }
  if (t.videoId && !downloads.some(d => d.id === t.id)) {
    mode = 'yt'; audio.pause(); audio.removeAttribute('src');
    try { await yt.open(t.videoId); } catch (e) { toast(e.message); }
    prepareScreenOffAlt(t);
    return;
  }
  mode = 'audio'; yt.stop(); if (ytBig.on) setYtBig(false);
  audio.crossOrigin = 'anonymous';   // necesario para mezclar la canción con el micrófono
  audio.src = await sourceFor(t);
  if (eqActive() && engineReady()) engine.attachSong();
  // Si llega por fundido, empieza en silencio y sube poco a poco
  if (fadeInNext) { fadeInNext = false; if (engine.fade) { engine.fade.gain.value = 0; engine.fadeTo(1, xfade.secs); } else audio.volume = 0; }
  try { await audio.play(); }
  catch (err) {
    if (err.name === 'NotAllowedError') return toast('Pulsa Play para empezar');
    toast('No se pudo reproducir esta canción');
  }
}
onAudio('error', () => {
  // Si el servidor no permite CORS se reproduce sin efectos de karaoke
  if (audio.crossOrigin && !engine.songNode) { const src = audio.src; audio.removeAttribute('crossorigin'); audio.src = src; audio.play().catch(() => {}); }
  else if (audio.getAttribute('src')) toast('Esta canción no se puede reproducir ahora');
});

// Aleatorio y repetición
let shuffle = ls.get('cm_shuffle', false);
let repeat = ls.get('cm_repeat', 'off');      // off | all | one
const REPEAT_LABEL = { off: 'Repetir: no', all: 'Repetir: todas', one: 'Repetir: esta' };
function renderModes() {
  // Aleatorio vive ahora en cada lista de canciones (búsqueda, playlists, Descargadas)
  document.querySelectorAll('.shuf-btn').forEach(b => { b.classList.toggle('on', shuffle); b.setAttribute('aria-pressed', shuffle); b.textContent = shuffle ? 'Aleatorio: sí' : 'Aleatorio'; });
  $('#repeatBtn').classList.toggle('on', repeat !== 'off'); $('#repeatBtn').dataset.mode = repeat;
  $('#repeatBtn').setAttribute('aria-label', REPEAT_LABEL[repeat]); $('#repeatBtn').title = REPEAT_LABEL[repeat];
  $('#repeatOne').hidden = repeat !== 'one';
}
function setShuffle(on, quiet = false) { shuffle = !!on; ls.set('cm_shuffle', shuffle); renderModes(); if (!quiet) toast(shuffle ? 'Modo aleatorio activado' : 'Modo aleatorio desactivado'); if (!$('#nowPlaying').hidden) renderNowPlaying(); }
// Botón Aleatorio de una lista: si está apagado, la pone al azar desde ya; si está encendido, lo apaga
function shuffleList(list) {
  if (shuffle) return setShuffle(false);
  const idx = (list || []).map((t, j) => j).filter(j => !list[j].missing);
  if (!idx.length) return toast('Ninguna canción tiene fuente para sonar');
  setShuffle(true); playQueue(list, idx[Math.floor(Math.random() * idx.length)]);
}
$('#resShuffle').onclick = () => shuffleList(lastResults);
$('#resPlay').onclick = () => { const i = lastResults.findIndex(t => !t.missing); if (i < 0) return; if (shuffle) setShuffle(false, true); playQueue(lastResults, i); };
$('#plShuffle').onclick = () => openPl && shuffleList(openPl.tracks);
$('#repeatBtn').onclick = () => { repeat = { off: 'all', all: 'one', one: 'off' }[repeat]; ls.set('cm_repeat', repeat); renderModes(); toast(REPEAT_LABEL[repeat]); };
const playable = () => queue.map((t, j) => j).filter(j => !queue[j].missing);
function next(auto = false) {
  qFromNav = true;
  const idx = playable(); if (!idx.length) { qFromNav = false; return; }
  if (shuffle && idx.length > 1) { let j; do { j = idx[Math.floor(Math.random() * idx.length)]; } while (j === qi); return playQueue(queue, j); }
  const after = idx.find(j => j > qi);
  if (after !== undefined) return playQueue(queue, after);
  if (radioOn && auto && !radioBusy) return extendRadio().then(added => { if (added) next(auto); });
  if (repeat === 'all' || !auto) return playQueue(queue, idx[0]);
}
function prev() { if (player.currentTime > 3) { player.currentTime = 0; return; } qFromNav = true; const idx = playable(); const before = idx.filter(j => j < qi).pop(); playQueue(queue, before !== undefined ? before : idx[idx.length - 1]); }
async function onEnded() {
  await finishRecording();
  if (battle && !battle.finished) return endTurn();
  if (sleep.endOfSong) return sleepNow();
  if (repeat === 'one') { player.currentTime = 0; return player.play(); }
  next(true);
}
$('#playBtn').onclick = () => { if (!player.hasSource) return toast('Elige una canción'); player.paused ? player.play() : player.pause(); };
$('#nextBtn').onclick = () => next(); $('#prevBtn').onclick = prev;
for (const ev of ['playing', 'pause', 'waiting', 'stalled', 'ended', 'error', 'emptied']) onAudio(ev, () => diag(`audio ${ev} t=${(audio.currentTime || 0).toFixed(1)}${document.hidden ? ' (oculta)' : ''}${audio.muted ? ' silenciado' : ''} vol=${audio.volume.toFixed(2)}${engine.songNode ? ' motor=' + (engine.ctx?.state || '?') : ''}`));
// Si el móvil para la canción al bloquear (sin que tú la pares), se vuelve a poner sola hasta 3 veces
let autoResumes = 0;
onAudio('pause', () => {
  if (!document.hidden || audio.ended || mode !== 'audio' || closedByUser || Date.now() - lastWantedPause < 2000 || sleep.until && Date.now() >= sleep.until) return;
  if (autoResumes >= 3) { diag('el móvil sigue parando la música: no reintento más'); return; }
  autoResumes++;
  setTimeout(() => { if (audio.paused && document.hidden && !closedByUser && Date.now() - lastWantedPause > 2000) { diag('vuelvo a poner la música (intento ' + autoResumes + ')'); audio.play().catch(e => diag('no deja volver a ponerla: ' + (e?.name || e))); } }, 900);
});
onAudio('playing', () => { if (!document.hidden) autoResumes = 0; });
onAudio('play', e => handlers.onPlay(e)); onAudio('pause', e => handlers.onPause(e)); onAudio('ended', e => handlers.onEnded(e));
onAudio('play', () => syncMedia()); onAudio('pause', () => syncMedia());
onAudio('seeked', () => syncMedia()); onAudio('loadedmetadata', () => syncMedia());
// La barra de tiempo solo deja de moverse mientras tienes el dedo encima. Antes se quedaba quieta
// para siempre después de tocarla, porque seguía con el foco.
const seekDrag = { mini: false, np: false };
for (const [id, k] of [['#seek', 'mini'], ['#npSeek', 'np']]) {
  const el = $(id);
  el.addEventListener('pointerdown', () => { seekDrag[k] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'change', 'touchend', 'blur']) el.addEventListener(ev, () => { seekDrag[k] = false; if (ev !== 'blur') setTimeout(() => el.blur(), 0); });
}
$('#seek').oninput = e => { if (player.duration) player.currentTime = (e.target.value / 100) * player.duration; };
// ---------- Segundo plano, pantalla de bloqueo y ventana flotante ----------
const pipAuto = () => ls.get('cm_pipauto', true);
let bgPlugin = null, pipActive = false;
function nativeBg() {
  if (!isNative() || window.Capacitor.getPlatform() !== 'android') return null;
  return bgPlugin ||= (window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('SegundoPlano') : window.Capacitor.Plugins.SegundoPlano);
}
// 3.2.1: la X de la notificación (o de la isla de arriba): para la música y quita todo hasta que vuelvas a darle a Play
let closedByUser = false;
function closeEverything() {
  closedByUser = true; diag('cerrar desde la notificación');
  try { player.pause(); } catch { }
  try { if ('mediaSession' in navigator) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } } catch { }
  nativeBg()?.detener?.().catch(() => { });
  if (pipActive) setPip(false);
}
function mediaAction(a, pos) {
  diag('acción ' + a);
  if (a === 'cerrar') return closeEverything();
  if (a === 'pause') lastWantedPause = Date.now();
  // Con el móvil bloqueado, "Reproducir" en una de YouTube pasa a una versión que sí suene
  if (a === 'play' && player.paused && player.hasSource) { if (mode === 'yt' && isLocked()) { ytLastPlayingAt = Date.now(); keepPlayingLocked(); } else player.play(); }
  if (a === 'pause' && !player.paused) player.pause();
  if (a === 'next') next();
  if (a === 'prev') prev();
  if (a === 'seek' && player.duration) player.currentTime = pos;
  syncMedia();
}
// Cuenta a Android (notificación y pantalla de bloqueo) y al navegador qué está sonando
let lastSync = 0;
// 3.10: con el móvil apagado o bloqueado, en la pantalla de bloqueo sale un tocadiscos con la carátula en el centro
const lockArts = new Map();
const lockVinyl = () => ls.get('cm_lockvinyl', true);
function lockArtFor(t) {
  if (!t || !lockVinyl()) return artOf(t);
  const key = t.id + '|' + artOf(t);
  if (lockArts.has(key)) return lockArts.get(key) || artOf(t);
  lockArts.set(key, null);
  drawTurntable(t).then(d => { lockArts.set(key, d); if (current === t) { try { if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: [{ src: d, sizes: '512x512', type: 'image/png' }] }); } catch {} syncMedia(); } }).catch(() => lockArts.set(key, ''));
  if (lockArts.size > 40) lockArts.delete(lockArts.keys().next().value);
  return artOf(t);
}
function drawTurntable(t) {
  return new Promise((ok, ko) => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    const paint = img => {
      const grd = g.createLinearGradient(0, 0, 512, 512); grd.addColorStop(0, '#3b1d6e'); grd.addColorStop(1, '#120826');
      g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#1b1030'; g.beginPath(); g.arc(240, 270, 222, 0, 7); g.fill();   // plato
      g.fillStyle = '#0b0b0f'; g.beginPath(); g.arc(240, 270, 206, 0, 7); g.fill();   // disco
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1.2;
      for (let r = 92; r < 202; r += 6) { g.beginPath(); g.arc(240, 270, r, 0, 7); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 6; g.beginPath(); g.arc(240, 270, 160, -2.4, -1.9); g.stroke();
      g.save(); g.beginPath(); g.arc(240, 270, 84, 0, 7); g.clip();
      if (img) g.drawImage(img, 156, 186, 168, 168); else { g.fillStyle = '#9b5cff'; g.fillRect(156, 186, 168, 168); }
      g.restore();
      g.fillStyle = '#0b0b0f'; g.beginPath(); g.arc(240, 270, 8, 0, 7); g.fill();
      g.strokeStyle = '#d9d9e3'; g.lineWidth = 10; g.lineCap = 'round';   // brazo
      g.beginPath(); g.moveTo(455, 60); g.lineTo(440, 250); g.lineTo(350, 330); g.stroke();
      g.fillStyle = '#d9d9e3'; g.beginPath(); g.arc(455, 60, 22, 0, 7); g.fill();
      g.fillStyle = '#ff4f9a'; g.fillRect(332, 318, 34, 22);
      try { ok(c.toDataURL('image/png')); } catch (e) { ko(e); }
    };
    const src = offlineArt[t.id] || customArt[t.id] || t.artwork;
    if (!src) return paint(null);
    const img = new Image(); if (!/^(data|blob):/.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => paint(img);
    img.onerror = () => paint(null);
    img.src = src;
  });
}
window.__cmLockArt = { lockArtFor, drawTurntable };
function syncMedia() {
  const t = current; if (!t) return;
  lastSync = Date.now();
  const playing = player.hasSource && !player.paused;
  const dur = player.duration || t.duration || 0, pos = Math.min(player.currentTime || 0, dur || Infinity);
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    try { if (dur && isFinite(dur)) navigator.mediaSession.setPositionState({ duration: dur, position: pos, playbackRate: 1 }); } catch {}
  }
  if (playing) { notifySong(t); trackListen(t); }
  document.documentElement.classList.toggle('is-playing', playing);
  if (npStyle === 'vinilo') tdCrackle(tdCfg.crackle && playing);
  if (playing && !ls.get('cm_bar_hint', false)) { ls.set('cm_bar_hint', true); const hb = $('#barStyleBtn'); hb.classList.add('hint-pulse'); setTimeout(() => hb.classList.remove('hint-pulse'), 8000); }
  const bg = nativeBg();
  const artistLine = (lockLyr() && lockLine) ? lockLine : (t.artist || '');
  if (lockLine && 'mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: artistLine, artwork: [{ src: lockArtFor(t) }] }); } catch {} }
  if (playing) closedByUser = false;
  if (closedByUser) return;
  if (bg && typeof bg.actualizar === 'function') bg.actualizar({ titulo: t.title, artista: artistLine, caratula: lockArtFor(t), sonando: playing, posicion: pos, duracion: dur, pipAuto: pipAuto() }).catch(() => {});
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const h = (n, f) => { try { ms.setActionHandler(n, f); } catch {} };
  h('nexttrack', () => mediaAction('next')); h('previoustrack', () => mediaAction('prev'));
  h('play', () => mediaAction('play')); h('pause', () => mediaAction('pause')); h('stop', () => mediaAction('pause'));
  h('seekto', d => mediaAction('seek', d.seekTime));
  h('seekbackward', d => mediaAction('seek', Math.max(0, player.currentTime - (d.seekOffset || 10))));
  h('seekforward', d => mediaAction('seek', player.currentTime + (d.seekOffset || 10)));
}
try {
  const bg = nativeBg();
  if (bg && typeof bg.addListener === 'function') {
    bg.addListener('accion', d => mediaAction(d.accion, d.posicion));
    bg.addListener('pip', d => setPip(d.activo));
  } else bgPlugin = null;
} catch { bgPlugin = null; }
function setPip(on) {
  pipActive = on;
  document.body.classList.toggle('pip', on);
  if (on && $('#nowPlaying').hidden) { openNowPlaying(); document.body.dataset.pipOpened = '1'; }
  if (!on && document.body.dataset.pipOpened) { delete document.body.dataset.pipOpened; closeNowPlaying(); }
}
// YouTube no permite oír sus vídeos con la app escondida: se paran, salvo en la ventana flotante (el vídeo se ve)
// En iPhone y en el navegador, al bloquear se puede dormir el sonido de la app (ecualizador, fundido, karaoke):
// se despierta en cuanto se oculta y si el sistema lo interrumpe
document.addEventListener('visibilitychange', () => { try { if (engine.ctx && engine.ctx.state !== 'running' && !player.paused) engine.ctx.resume(); } catch {} });
// 3.1.4: causa de fondo del silencio con el móvil bloqueado. Con la pantalla de reproducción abierta (espectro),
// el ecualizador o el karaoke, la canción pasa por el motor de sonido de la página. Al bloquear, Android duerme
// ese motor: el reproductor sigue avanzando, pero en silencio, y al desbloquear (con o sin contraseña) no se
// despierta solo. Ahora, al ocultarse la app, la canción se pasa a un reproductor normal en el mismo segundo,
// que el móvil sí deja sonar con la pantalla apagada. Al volver, el espectro se reconecta solo si el motor funciona.
function engineReady() {
  if (document.hidden) return false;
  const ctx = engine.ensureCtx();
  if (ctx.state === 'running') return true;
  try { ctx.resume(); } catch { }
  return false;
}
function freeSongFromEngine(why = '') {
  if (!engine.songNode || mode !== 'audio' || crossing || engine.recorder?.state === 'recording') return false;
  const old = audio, src = old.currentSrc || old.getAttribute('src'); if (!src) return false;
  const at = old.currentTime || 0, wasPlaying = !old.paused, rate = old.playbackRate;
  const el = document.createElement('audio');
  el.id = 'audio'; el.preload = 'auto'; el.setAttribute('playsinline', ''); el.setAttribute('x-webkit-airplay', 'allow');
  for (const [type, fn] of audioHooks) old.removeEventListener(type, fn);
  try { old.pause(); } catch { }
  old.replaceWith(el); audio = el; engine.detachSong(el);
  for (const [type, fn] of audioHooks) el.addEventListener(type, fn);
  el.src = src; el.playbackRate = rate;
  const seek = () => { try { el.currentTime = at; } catch { } };
  if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
  try { old.removeAttribute('src'); old.load(); } catch { }
  applyVol();
  if (wasPlaying) el.play().catch(() => { });
  window.__cmFreed = (window.__cmFreed || 0) + 1; window.__cmFreedWhy = why; diag('canción pasada a reproductor normal: ' + why);
  return true;
}
document.addEventListener('visibilitychange', () => {
  diag(`${document.hidden ? 'app oculta / móvil bloqueado' : 'app visible'} modo=${mode} ${player.paused ? 'en pausa' : 'sonando'} t=${(player.currentTime || 0).toFixed(1)}${engine.songNode ? ' motor=' + (engine.ctx?.state || '?') : ''} patrick=${typeof wake !== 'undefined' && wake.on ? (wake.paused ? 'pausado' : 'oyendo') : 'no'}`);
  if (!document.hidden) autoResumes = 0;
  if (document.hidden) { freeSongFromEngine('oculta'); return; }
  // Al volver: si el motor sigue dormido, la canción no puede seguir conectada a él
  if (engine.songNode && engine.ctx && engine.ctx.state !== 'running') freeSongFromEngine('motor dormido');
});
// Por si el aviso de "oculta" no llega (algunos móviles al apagar la pantalla): el motor parado con música sonando
setInterval(() => { if (engine.songNode && mode === 'audio' && !audio.paused && engine.ctx && engine.ctx.state !== 'running') freeSongFromEngine('motor parado'); }, 1500);
window.__cmAudio = () => audio;
setInterval(() => { try { if (document.hidden && engine.ctx && engine.ctx.state !== 'running' && mode === 'audio' && !audio.paused) engine.ctx.resume(); } catch {} }, 2000);
document.addEventListener('visibilitychange', () => {
  // 3.1.2: con el móvil bloqueado (también desde la ventana flotante) el móvil para los vídeos de YouTube.
  // Para que la música no se corte, se pasa a la misma canción completa de una fuente libre o a la siguiente que pueda sonar.
  if (document.hidden && mode === 'yt' && ytWasPlaying()) { keepPlayingLocked(); return; }
  if (!document.hidden && ytPausedInBg) { ytPausedInBg = false; toast('Con el móvil bloqueado YouTube no deja sonar esa canción y no encontré otra versión ni otra canción que pudiera sonar'); }
});
// "¿Estaba sonando?" justo al bloquear: el reproductor de YouTube puede haberse parado ya
let ytLastPlayingAt = 0;
setInterval(() => { if (mode === 'yt' && !player.paused) ytLastPlayingAt = Date.now(); }, 500);
const ytWasPlaying = () => !player.paused || Date.now() - ytLastPlayingAt < 2500;
const isLocked = () => document.hidden;
async function keepPlayingLocked() {
  if (switchToScreenOffAlt()) return true;
  const t = current;
  if (t && screenOffAlt.forId === t.id && screenOffAlt.pending) { await screenOffAlt.pending; if (current === t && isLocked() && switchToScreenOffAlt()) return true; }
  if (current !== t || !isLocked()) return false;
  // Esta no tiene versión libre: se salta a la siguiente que sí pueda sonar con el móvil bloqueado
  const ok = await playNextLockable(qi + 1);
  if (!ok) { try { player.pause(); } catch {} ytPausedInBg = true; }
  return ok;
}
// Busca desde la posición "from" una canción que suene con el móvil bloqueado (no de YouTube, o de YouTube con versión libre)
async function playNextLockable(from, tries = 0) {
  if (!queue.length || tries >= Math.min(queue.length, 12)) return false;
  const i = ((from % queue.length) + queue.length) % queue.length; const t = queue[i];
  if (!t || t.missing) return playNextLockable(i + 1, tries + 1);
  if (!t.videoId || downloads.some(d => d.id === t.id)) { await playQueue(queue, i); return true; }
  const alt = await prepareScreenOffAlt(t).catch(() => null);
  if (alt) { queue[i] = { ...alt, title: t.title, artist: t.artist, artwork: t.artwork || alt.artwork, fromYouTube: t.videoId }; await playQueue(queue, i); ytSwitchedInBg = alt.source || 'otra fuente'; return true; }
  return playNextLockable(i + 1, tries + 1);
}
window.__cmLock = { keepPlayingLocked, playNextLockable };
let ytPausedInBg = false;

// ---------- Pantalla apagada con canciones de YouTube ----------
// Mientras suena una de YouTube se busca la misma canción completa en tus descargas o en una fuente legal
// (Audius, Internet Archive, Free Music Archive, ccMixter). Al apagar la pantalla, la app pasa a esa versión.
let screenOffAlt = { forId: null, track: null, pending: null };
const sameSong = (a, b) => normalizeText(a.title).replace(/\(.*?\)|\[.*?\]/g, '').trim() === normalizeText(b.title).replace(/\(.*?\)|\[.*?\]/g, '').trim()
  && (!a.artist || !b.artist || normalizeText(a.artist).includes(normalizeText(b.artist)) || normalizeText(b.artist).includes(normalizeText(a.artist)));
function prepareScreenOffAlt(t) {
  if (screenOffAlt.forId === t.id) return screenOffAlt.pending || Promise.resolve(screenOffAlt.track);
  screenOffAlt = { forId: t.id, track: null, pending: null };
  const local = downloads.find(d => !d.videoId && sameSong(d, t));
  if (local) { screenOffAlt.track = local; renderScreenOffNote(); return Promise.resolve(local); }
  screenOffAlt.pending = matchTrack(t, fetch, { ...srcOpts(), ytFree: false, ytKey: '', fullOnly: true })
    .then(m => { if (screenOffAlt.forId === t.id && m && !m.videoId && (m.stream || m.downloadable || m.full)) screenOffAlt.track = m; renderScreenOffNote(); return screenOffAlt.track; })
    .catch(() => null);
  return screenOffAlt.pending;
}
function renderScreenOffNote() {
  const t = current; const el = $('#npScreenOff'); if (!el) return;
  if (!t || !t.videoId || mode !== 'yt') { el.textContent = ''; return; }
  el.textContent = screenOffAlt.forId === t.id && screenOffAlt.track
    ? `Con la pantalla apagada seguirá sonando entera desde ${screenOffAlt.track.source || 'tus descargas'}.`
    : 'YouTube se para con la pantalla apagada. Usa la ventana flotante o busca la canción en las fuentes de descarga.';
}
function switchToScreenOffAlt() {
  const t = current; const alt = screenOffAlt.forId === t?.id && screenOffAlt.track; if (!alt) return false;
  const pos = player.currentTime || 0, ytDur = player.duration || 0;
  const swapped = { ...alt, title: t.title, artist: t.artist, artwork: t.artwork || alt.artwork, fromYouTube: t.videoId };
  queue[qi] = swapped;
  playQueue(queue, qi).then(() => {
    const go = () => { if (alt.duration && ytDur && Math.abs(alt.duration - ytDur) < 6 && pos < (audio.duration || 0) - 2) audio.currentTime = pos; };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  });
  ytSwitchedInBg = swapped.source || 'otra fuente';
  return true;
}
let ytSwitchedInBg = null;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && ytSwitchedInBg) { toast(`Para seguir con la pantalla apagada pasó a la versión completa de ${ytSwitchedInBg}`); ytSwitchedInBg = null; }
});

// Ventana flotante en el navegador (iPhone, Chrome): un vídeo pequeño con la carátula y el título
const webPip = { active: false, video: null, canvas: null, timer: 0 };
async function openWebPip() {
  if (!document.pictureInPictureEnabled) return toast('Este navegador no tiene ventana flotante');
  const c = webPip.canvas ||= Object.assign(document.createElement('canvas'), { width: 480, height: 480 });
  const g = c.getContext('2d');
  const img = new Image(); img.crossOrigin = 'anonymous';
  const draw = () => {
    const t = current;
    const grad = g.createLinearGradient(0, 0, 480, 480); grad.addColorStop(0, '#ff4f9a'); grad.addColorStop(1, '#4b2a9e');
    g.fillStyle = grad; g.fillRect(0, 0, 480, 480);
    try { if (img.complete && img.naturalWidth) g.drawImage(img, 0, 0, 480, 480); } catch {}
    g.fillStyle = '#000a'; g.fillRect(0, 360, 480, 120);
    g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.fillText((t?.title || 'RITMO').slice(0, 26), 20, 408);
    g.font = '24px system-ui, sans-serif'; g.fillStyle = '#ddd'; g.fillText((t?.artist || '').slice(0, 32), 20, 446);
    const d = player.duration || 0; g.fillStyle = '#ff4f9a'; g.fillRect(0, 474, d ? 480 * (player.currentTime / d) : 0, 6);
  };
  img.onload = draw; img.onerror = () => { img.removeAttribute('src'); draw(); };
  if (current) img.src = artOf(current);
  draw();
  if (!webPip.video) {
    webPip.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    webPip.video.srcObject = c.captureStream(4);
    webPip.video.addEventListener('leavepictureinpicture', () => { webPip.active = false; clearInterval(webPip.timer); });
  }
  clearInterval(webPip.timer); webPip.timer = setInterval(() => { if (current && !img.src.endsWith(artOf(current))) img.src = artOf(current); draw(); }, 500);
  try { await webPip.video.play(); await webPip.video.requestPictureInPicture(); webPip.active = true; }
  catch (e) { toast('No se pudo abrir la ventana flotante'); clearInterval(webPip.timer); }
}
async function openPip() {
  if (!player.hasSource) return toast('Pon una canción primero');
  const bg = nativeBg();
  if (bg) {
    try { const st = await bg.estadoPip?.(); if (st && st.disponible && !st.permitido) return openBgCheck(true); } catch {}
    try { await bg.ventanaFlotante(); } catch (e) { if (/permiso/.test(e.message || '')) openBgCheck(true); else toast(e.message); }
    return;
  }
  openWebPip();
}

// Temporizador de apagado: baja el volumen poco a poco y para la música
const sleep = { until: 0, endOfSong: false, timer: null };
function sleepNow() {
  clearInterval(sleep.timer);
  let v = 1;
  const fade = setInterval(() => {
    v -= 0.05; player.volume = Math.max(0, v);
    if (v <= 0) { clearInterval(fade); player.pause(); applyVol(); toast('Temporizador: música apagada'); }
  }, 250);
  sleep.until = 0; sleep.endOfSong = false; renderSleep();
}
function setSleep(min) {
  clearInterval(sleep.timer); sleep.endOfSong = false; sleep.until = 0;
  if (min === 'end') { sleep.endOfSong = true; toast('Se apagará al acabar esta canción'); }
  else if (min > 0) {
    sleep.until = Date.now() + min * 60000;
    sleep.timer = setInterval(() => { if (Date.now() >= sleep.until) sleepNow(); else renderSleep(); }, 1000);
    toast(`La música se apagará en ${min} min`);
  } else toast('Temporizador cancelado');
  renderSleep();
}
function renderSleep() {
  const on = sleep.until || sleep.endOfSong;
  $('#sleepBtn').classList.toggle('on', !!on);
  $('#sleepLeft').textContent = sleep.endOfSong ? 'fin' : sleep.until ? fmt((sleep.until - Date.now()) / 1000) : '';
}
$('#sleepBtn').onclick = () => $('#sleepDlg').showModal();
$('#sleepDlg').onclick = e => { const b = e.target.closest('button[data-min]'); if (!b) return; setSleep(b.dataset.min === 'end' ? 'end' : +b.dataset.min); $('#sleepDlg').close(); };

// Conectar con otros dispositivos
function renderDevices() {
  const airplay = !!window.WebKitPlaybackTargetAvailabilityEvent;
  const remote = 'remote' in HTMLMediaElement.prototype;
  const sink = !!navigator.mediaDevices?.selectAudioOutput || 'setSinkId' in HTMLMediaElement.prototype;
  $('#devAirplay').hidden = !airplay; $('#devCast').hidden = !remote; $('#devSink').hidden = !sink;
  $('#devNone').hidden = airplay || remote || sink;
}
$('#devicesBtn').onclick = () => { renderDevices(); $('#devDlg').showModal(); };
$('#devAirplay').onclick = () => { if (mode === 'yt') return toast('Para AirPlay con YouTube usa el botón del propio vídeo'); audio.webkitShowPlaybackTargetPicker?.(); };
$('#devCast').onclick = async () => {
  if (mode === 'yt') return toast('Para enviar YouTube usa el botón del propio vídeo');
  if (!player.hasSource) return toast('Pon primero una canción');
  try { await audio.remote.prompt(); } catch (e) { toast(e.name === 'NotFoundError' ? 'No encuentro dispositivos cerca' : 'No se pudo conectar'); }
};
audio.remote?.addEventListener?.('connect', () => toast('Conectado al dispositivo'));
audio.remote?.addEventListener?.('disconnect', () => toast('Dispositivo desconectado'));
$('#devSink').onclick = async () => {
  try {
    if (navigator.mediaDevices.selectAudioOutput) { const d = await navigator.mediaDevices.selectAudioOutput(); await audio.setSinkId(d.deviceId); toast('Sonando por ' + (d.label || 'el dispositivo elegido')); }
    else {
      const outs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
      if (outs.length < 2) return toast('Solo hay una salida de audio. Empareja antes el altavoz Bluetooth en el sistema.');
      const n = prompt('Elige salida:\n' + outs.map((d, i) => `${i + 1}. ${d.label || 'Salida ' + (i + 1)}`).join('\n'), '1');
      const d = outs[+n - 1]; if (d) { await audio.setSinkId(d.deviceId); toast('Sonando por ' + (d.label || 'la salida elegida')); }
    }
  } catch { toast('No se pudo cambiar la salida de audio'); }
};
$('#devSharePl').onclick = async () => {
  const pls = playlists.filter(p => p.tracks.length);
  if (!pls.length) return toast('No tienes playlists con canciones');
  const p = openPl && openPl.tracks.length ? openPl : pls[0];
  const data = { v: 1, name: p.name, t: p.tracks.filter(t => !t.local).slice(0, 60).map(t => [t.title, t.artist]) };
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(data)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = `${location.origin}${location.pathname}#pl=${code}`;
  if (navigator.share) { try { await navigator.share({ title: p.name, text: `Playlist "${p.name}" para RITMO`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(`Enlace de "${p.name}" copiado`); } catch { prompt('Copia este enlace y ábrelo en el otro dispositivo', url); }
};
function checkSharedPlaylist() {
  const m = location.hash.match(/#pl=([\w-]+)/); if (!m) return;
  history.replaceState(null, '', location.pathname);
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
    const items = (d.t || []).slice(0, 200).map(([title, artist]) => ({ title: String(title).slice(0, 200), artist: String(artist || '').slice(0, 200) }));
    if (items.length && confirm(`¿Importar la playlist "${d.name}" con ${items.length} canciones?`)) { show('import'); runImport(String(d.name || 'Compartida').slice(0, 80), items); }
  } catch { toast('El enlace de la playlist no es válido'); }
}

// Álbum completo: lo pone en cola y, con "Repetir todas", se repite el álbum entero
async function openAlbum(t) {
  toast('Cargando el álbum...');
  try {
    let list = await albumTracks(t.albumId, { artist: t.artist, album: t.album, artwork: t.artwork });
    if (fullOnly()) list = list.map(toFullOnly);
    if (!list.length) return toast('No encuentro las canciones de este álbum');
    lastResults = list; bindList($('#results'), lastResults, 'search');
    $('#albumBar').hidden = false;
    $('#albumName').textContent = `${t.album} · ${t.artist} · ${list.length} canciones`;
    $('#albumPlay').onclick = () => playQueue(lastResults, 0);
    $('#albumSave').onclick = () => { const p = createPlaylist(`${t.album} (${t.artist})`, lastResults.map(x => ({ ...x }))); toast(`Álbum guardado como lista "${p.name}"`); };
    window.scrollTo(0, 0);
  } catch { toast('No se pudo cargar el álbum'); }
}

// Sonido: calidad y ecualizador
const QUALITY_TEXT = {
  max: 'Máxima: al descargar se baja el archivo original del artista cuando lo ofrece (a veces sin pérdida, ocupa más). Carátulas en alta resolución.',
  high: 'Alta: la mejor calidad de reproducción de cada fuente (hasta 320 kbps en Audius). Recomendada.',
  saver: 'Ahorro de datos: carátulas pequeñas y vídeo de YouTube en baja calidad para gastar menos datos.',
};
// Ecualizador de 5 bandas con preajustes y botón de encendido
let eqState = ls.get('cm_eq2', { on: false, preset: 'plano', gains: [0, 0, 0, 0, 0] });
const eqGains = () => eqState.on ? eqState.gains : [0, 0, 0, 0, 0];
const eqActive = () => eqState.on && eqState.gains.some(Boolean);
const PRESET_NAMES = { plano: 'Plano', graves: 'Más graves', voz: 'Voz (karaoke)', pop: 'Pop', rock: 'Rock', electronica: 'Electrónica', acustica: 'Acústica', noche: 'Noche', agudos: 'Más agudos', propio: 'Mío' };
const BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3,6 kHz', '14 kHz'];
function buildEQ() {
  $('#eqBands').innerHTML = BAND_LABELS.map((l, i) => `<div class="band"><span class="db" id="eqv-${i}"></span><div class="vwrap"><input id="eq-${i}" type="range" min="-12" max="12" step="1" aria-label="Banda ${l}"></div><span class="hz">${l}</span></div>`).join('');
  $('#eqPresets').innerHTML = Object.keys(EQ_PRESETS).map(k => `<button type="button" class="chip" data-preset="${k}">${PRESET_NAMES[k]}</button>`).join('');
}
function renderSound() {
  const q = quality();
  document.querySelectorAll('#soundDlg input[name=quality]').forEach(r => { r.checked = r.value === q; });
  $('#qualityText').textContent = QUALITY_TEXT[q];
  $('#eqOn').checked = eqState.on;
  $('#eqBands').classList.toggle('off', !eqState.on);
  eqState.gains.forEach((g, i) => { $('#eq-' + i).value = g; $('#eqv-' + i).textContent = (g > 0 ? '+' : '') + g; });
  document.querySelectorAll('#eqPresets .chip').forEach(c => c.classList.toggle('on', c.dataset.preset === eqState.preset));
  $('#xfOn').checked = xfade.on; $('#xfSecs').value = xfade.secs; $('#xfLabel').textContent = `${xfade.secs} s`;
  const on = q !== 'high' || eqActive() || xfade.on;
  $('#soundBtn').classList.toggle('on', on); $('#npEq').classList.toggle('on', eqActive());
}
function applyEQ() {
  ls.set('cm_eq2', eqState);
  if (eqActive()) attachForEQ();
  const ok = engine.setEQ(eqGains());
  $('#eqNote').textContent = (!ok && mode === 'yt' && eqActive()) ? 'El ecualizador no funciona con YouTube; sí con Audius, Deezer, tu música y las descargas.' : '';
  renderSound();
}
function openSound(section) {
  renderSound(); $('#soundDlg').showModal(); startSpectrum();
  if (section) $('#' + section)?.scrollIntoView({ block: 'start' });
}
$('#soundBtn').onclick = () => openSound();
$('#soundDlg').addEventListener('change', e => {
  if (e.target.name === 'quality') {
    ls.set('cm_quality', e.target.value);
    if (mode === 'yt') try { yt.p?.setPlaybackQuality?.(e.target.value === 'saver' ? 'small' : 'highres'); } catch {}
    if (lastResults.length) bindList($('#results'), lastResults, 'search');
    if (current) setCurrentInfo(current);
    toast('Calidad: ' + { max: 'máxima', high: 'alta', saver: 'ahorro de datos' }[e.target.value]);
  }
  if (e.target.id === 'eqOn') { eqState.on = e.target.checked; applyEQ(); toast(eqState.on ? 'Ecualizador activado' : 'Ecualizador desactivado'); }
  if (e.target.id === 'xfOn') { xfade.on = e.target.checked; ls.set('cm_xfade', xfade); toast(xfade.on ? `Fundido activado: ${xfade.secs} s` : 'Fundido desactivado'); }
  renderSound();
});
$('#soundDlg').addEventListener('input', e => {
  const m = e.target.id.match(/^eq-(\d)$/);
  if (m) { eqState.gains[+m[1]] = +e.target.value; eqState.preset = 'propio'; eqState.on = true; applyEQ(); }
  if (e.target.id === 'xfSecs') { xfade.secs = +e.target.value; ls.set('cm_xfade', xfade); renderSound(); }
});
$('#soundDlg').addEventListener('click', e => {
  const c = e.target.closest('[data-preset]'); if (!c) return;
  eqState.preset = c.dataset.preset; eqState.gains = [...EQ_PRESETS[c.dataset.preset]]; eqState.on = true; applyEQ();
});
// El ecualizador necesita pasar el audio por el motor; solo se activa si se usa
function attachForEQ() {
  if (!audio.getAttribute('src')) audio.crossOrigin = 'anonymous';
  if (engineReady()) engine.attachSong(); applyVol();
}

// Fundido: la siguiente canción empieza a sonar antes de que acabe la actual
const xfade = ls.get('cm_xfade', { on: false, secs: 6 });
let crossing = false, fadeInNext = false;
function shouldCrossfade() {
  return xfade.on && !crossing && mode === 'audio' && !audio.paused && audio.duration > xfade.secs * 2 + 4 &&
    audio.duration - audio.currentTime <= xfade.secs && repeat !== 'one' && !battle && !sleep.endOfSong && !engine.recorder?.state?.startsWith('rec');
}
async function startCrossfade() {
  crossing = true;
  const secs = xfade.secs;
  // La cola de la canción actual sigue sonando en otro reproductor mientras baja el volumen
  const tail = new Audio();
  tail.crossOrigin = audio.crossOrigin; tail.src = audio.currentSrc; tail.currentTime = audio.currentTime; tail.volume = engine.songNode ? 1 : audio.volume;
  let tailGain = null;
  if (engine.ctx && audio.crossOrigin && !document.hidden && engine.ctx.state === 'running') { try { const src = engine.ctx.createMediaElementSource(tail); tailGain = engine.ctx.createGain(); src.connect(tailGain); tailGain.connect(engine.ctx.destination); } catch { tailGain = null; } }
  tail.play().catch(() => {});
  const t0 = performance.now();
  if (tailGain) { const t = engine.ctx.currentTime; tailGain.gain.setValueAtTime(1, t); tailGain.gain.linearRampToValueAtTime(0, t + secs); }
  const timer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
    if (!tailGain) tail.volume = Math.max(0, 1 - k);
    if (!engine.fade) audio.volume = Math.min(1, k) * elVol();
    if (k >= 1) { clearInterval(timer); tail.pause(); tail.removeAttribute('src'); tail.load(); crossing = false; applyVol(); }
  }, 100);
  fadeInNext = true;
  await next(true);
}
$('#xfDemo').onclick = () => {
  if (!player.hasSource || mode !== 'audio') return toast('Pon una canción para probar el fundido');
  if (!xfade.on) { xfade.on = true; ls.set('cm_xfade', xfade); renderSound(); }
  audio.currentTime = Math.max(0, audio.duration - xfade.secs - 1.5); audio.play();
  toast(`Escucha: en ${Math.round(1.5)} s empieza el fundido de ${xfade.secs} s`);
};

buildEQ(); engine.setEQ(eqGains());

// Pantalla "Reproduciendo" a pantalla completa
const PLAY_PATH = 'M8 5v14l11-7z', PAUSE_PATH = 'M6 19h4V5H6v14zm8-14v14h4V5h-4z';
function openNowPlaying() { renderNowPlaying(); $("#nowPlaying").hidden = false; document.body.classList.add("np-open"); startSpectrum(); updateKeepOn(); }

// ---------- Espectro de bandas (como un ecualizador) ----------
const SPEC_BARS = 28, SPEC_MIN = 40, SPEC_MAX = 16000;
const specLevels = new Array(SPEC_BARS).fill(0);
let specRaf = 0, specBuf = null, specT = 0;
const specX = f => Math.log(f / SPEC_MIN) / Math.log(SPEC_MAX / SPEC_MIN);   // posición 0..1 en escala logarítmica
function specTargets() {
  const playing = !player.paused;
  if (mode !== 'yt' && engine.spec && engine.ctx?.state === 'running') {
    const a = engine.spec; if (!specBuf || specBuf.length !== a.frequencyBinCount) specBuf = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(specBuf);
    const hz = engine.ctx.sampleRate / a.fftSize;
    return { real: true, v: specLevels.map((_, i) => {
      const f0 = SPEC_MIN * Math.pow(SPEC_MAX / SPEC_MIN, i / SPEC_BARS), f1 = SPEC_MIN * Math.pow(SPEC_MAX / SPEC_MIN, (i + 1) / SPEC_BARS);
      let m = 0; for (let b = Math.floor(f0 / hz); b <= Math.ceil(f1 / hz) && b < specBuf.length; b++) m = Math.max(m, specBuf[b]);
      return m / 255;
    }) };
  }
  // YouTube no deja leer su sonido: se dibuja un espectro aproximado que sigue la reproducción
  specT += 0.06;
  return { real: false, v: specLevels.map((_, i) => {
    if (!playing) return 0;
    const shape = 0.85 - 0.45 * (i / SPEC_BARS);
    const beat = 0.55 + 0.45 * Math.abs(Math.sin(specT * 2.1 + (i < 6 ? 0 : i * 0.37)));
    return Math.min(1, shape * beat * (0.6 + Math.random() * 0.4));
  }) };
}
function drawSpectrum(cv, levels) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, lab = 18, h = H - lab;
  ctx.clearRect(0, 0, W, H);
  const gw = W / SPEC_BARS, grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, '#7c5cff'); grad.addColorStop(0.6, '#ff4f8b'); grad.addColorStop(1, '#ffd166');
  ctx.fillStyle = grad;
  levels.forEach((v, i) => { const bh = Math.max(3, v * (h - 4)); const x = i * gw + 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, h - bh, gw - 4, bh, 3) : ctx.rect(x, h - bh, gw - 4, bh); ctx.fill(); });
  // Bandas del ecualizador y su ajuste actual
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  const g = eqGains(), on = eqState.on;
  EQ_BANDS.forEach((f, i) => {
    const x = specX(f) * W;
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(x - 0.5, 0, 1, h);
    ctx.fillStyle = '#ffffffaa'; ctx.fillText(BAND_LABELS[i].replace(' ', ''), Math.min(W - 24, Math.max(24, x)), H - 4);
    if (on && g[i]) { const y = h / 2 - (g[i] / 12) * (h / 2 - 6); ctx.fillStyle = g[i] > 0 ? '#2ed3a0' : '#ff5a5a'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
  });
}
function specFrame() {
  specRaf = 0;
  const cans = [!$('#nowPlaying').hidden && $('#npSpec'), $('#soundDlg').open && $('#eqSpec')].filter(Boolean);
  if (!cans.length) return;
  const { real, v } = specTargets();
  v.forEach((x, i) => { specLevels[i] = x > specLevels[i] ? x : specLevels[i] * 0.86 + x * 0.14; });
  cans.forEach(cv => drawSpectrum(cv, specLevels));
  const note = mode === 'yt' ? 'Espectro aproximado: YouTube no deja leer su sonido' : (!real && !player.paused ? 'Espectro aproximado' : '');
  if ($('#npSpecNote').textContent !== note) $('#npSpecNote').textContent = note;
  specRaf = requestAnimationFrame(specFrame);
}
function startSpectrum() {
  // Conecta la canción al analizador (solo con canciones que lo permiten; YouTube no)
  if (mode !== 'yt' && audio.crossOrigin === 'anonymous' && audio.getAttribute('src') && !engine.songNode) { if (engineReady()) { engine.attachSong(); if (eqActive()) applyEQ(); } }
  else if (engine.ctx?.state === 'suspended') engine.ctx.resume();
  if (!specRaf) specRaf = requestAnimationFrame(specFrame);
}
onAudio('playing', () => { if (!$('#nowPlaying').hidden || $('#soundDlg').open) startSpectrum(); });
function closeNowPlaying() { $("#nowPlaying").hidden = true; document.body.classList.remove("np-open"); updateKeepOn(); }
function renderNowPlaying() {
  renderScreenOffNote();
  const t = current;
  $('#npBigTitle').textContent = t ? t.title : 'Nada sonando';
  $('#npBigArtist').textContent = t ? [t.artist, t.album].filter(Boolean).join(' · ') : 'Busca una canción para empezar';
  const art = t ? artOf(t) : 'icons/icon-512.png';
  $('#npBigArt').src = art; $('#tdLabel').src = art; if (!bgUrl) $('#npBg').style.backgroundImage = `url("${art.replace(/"/g, '%22')}")`;
  $('#npFav').classList.toggle('on', !!(t && isFav(t)));
  $('#npFrom').textContent = openPl && queue === openPl.tracks ? `Lista: ${openPl.name}` : (t ? t.source || 'Reproduciendo' : 'Reproduciendo');
  const idx = playable(); const nx = shuffle ? null : queue[idx.find(j => j > qi) ?? (repeat === 'all' ? idx[0] : -1)];
  $('#npUpNext').textContent = shuffle ? 'Siguiente: al azar' : nx ? `Siguiente: ${nx.title}${nx.artist ? ' · ' + nx.artist : ''}` : '';
  $('#npTd').classList.toggle('on', npStyle === 'vinilo'); $('#npRepeat').classList.toggle('on', repeat !== 'off'); $('#npRepeatOne').hidden = repeat !== 'one';
  renderNpDownload(t);
  renderSides();
  $('#npXf').classList.toggle('on', xfade.on); $('#npEq').classList.toggle('on', eqActive()); $('#npSleep').classList.toggle('on', !!(sleep.until || sleep.endOfSong));
}
$('#openNp').onclick = e => { if (!e.target.closest('button')) openNowPlaying(); };
$('#openNp').onkeydown = e => { if (e.key === 'Enter') openNowPlaying(); };
$('#npClose').onclick = closeNowPlaying;
$('#npPlay').onclick = () => $('#playBtn').click();
$('#npPrev').onclick = () => prev();
$('#npNext').onclick = () => next();
$('#npRepeat').onclick = () => { $('#repeatBtn').click(); renderNowPlaying(); };
$('#npFav').onclick = () => { if (current) toggleFav(current).then(renderNowPlaying); };
$('#npEq').onclick = () => openSound('secEq');
$('#npXf').onclick = () => openSound('secXf');
// Botón de descarga en la pantalla de reproducción
function renderNpDownload(t) {
  const saved = t && downloads.some(d => d.id === t.id);
  const can = t && !t.missing && (t.downloadable || t.local);
  const btn = $('#npDl'), note = $('#npDlNote');
  const ext = t && t.videoId && !can && !saved;
  btn.hidden = !ext && (!can || (saved && (t.fileExport === false || t.local))); btn.disabled = false;
  btn.classList.toggle('ext-btn', !!ext);
  btn.hidden = btn.hidden && !isProtected(t);
  $('#npDlText').textContent = isProtected(t) && !saved ? 'Descargar MP3' : ext ? 'Descargar con otra app' : saved ? (nativeSaver() ? 'Guardar MP3 en el móvil' : 'Guardar MP3') : 'Descargar MP3';
  note.textContent = !t ? '' : can ? (saved ? 'Ya está en Descargadas para oírla sin conexión.' : '')
    : isProtected(t) ? 'Con derechos de autor: se escucha entera, pero no se puede descargar. Toca para ver el enlace.'
    : t.videoId ? 'Envía el enlace de YouTube a una app o programa que tengas instalado.'
    : 'Esta canción no se puede descargar.';
}
$('#npDl').onclick = async () => {
  const t = current; if (!t) return;
  if (isProtected(t) && !downloads.some(d => d.id === t.id)) return openCopyright(t, 'mp3');
  $('#npDl').disabled = true;
  if (downloads.some(d => d.id === t.id)) await exportFile(t);
  else { await saveOffline(t); if (lastResults.length) bindList($('#results'), lastResults, 'search'); }
  renderNowPlaying();
};
$('#npKaraoke').onclick = () => { closeNowPlaying(); if (current) openKaraChooser(current); };
$('#npSleep').onclick = () => $('#sleepDlg').showModal();
$('#npDevices').onclick = () => $('#devicesBtn').click();
$('#npPip').onclick = () => openPip();
$('#miniPip').onclick = () => { if (!current) return toast('Pon una canción y luego toca Flotante'); openPip(); };
// Con la app escondida o el móvil bloqueado el navegador para las animaciones; este reloj sigue
// encargándose del fundido entre canciones y de los botones de la notificación
setInterval(() => {
  if (!document.hidden || !current) return;
  try { if (shouldCrossfade()) startCrossfade(); } catch {}
  if (Date.now() - lastSync > 15000 && !player.paused) syncMedia();
}, 1000);
$('#npMore').onclick = () => { if (current) openIn(current); };
$('#npQueue').onclick = () => openQueue();
$('#npSeek').oninput = e => { if (player.duration) player.currentTime = (e.target.value / 100) * player.duration; };
// Deslizar hacia abajo para cerrar
let npY = null;
$('#nowPlaying').addEventListener('touchstart', e => { npY = e.touches[0].clientY; }, { passive: true });
$('#nowPlaying').addEventListener('touchend', e => { if (npY !== null && e.changedTouches[0].clientY - npY > 120 && !e.target.closest('input')) closeNowPlaying(); npY = null; });
function tickNowPlaying() {
  if ($('#nowPlaying').hidden) return;
  const d = player.duration || 0, c = player.currentTime || 0;
  if (!seekDrag.np) $('#npSeek').value = d ? (c / d) * 100 : 0;
  $('#npCur').textContent = fmt(c); $('#npDur').textContent = '−' + fmt(d ? d - c : 0);
  $('#npTotal').textContent = d ? `Dura ${fmt(d)}` : '';
  $('#npSeek').style.setProperty('--pct', (d ? (c / d) * 100 : 0) + '%');
  const playing = !player.paused;
  $('#npPlayIcon').setAttribute('d', playing ? PAUSE_PATH : PLAY_PATH);
  $('#npViz').classList.toggle('on', playing); $('#npBigArt').classList.toggle('playing', playing);
  tdArm();
}

// Icono de la app
const ICONS = [
  { id: 'clasico', name: 'Ritmo' }, { id: 'neon', name: 'Neón' }, { id: 'dorado', name: 'Noche dorada' }, { id: 'atardecer', name: 'Atardecer' },
];
const iconSrc = (id, size = 192) => id === 'propio' && ls.get('cm_icon_own', null) ? ls.get('cm_icon_own') : `icons/variantes/${id === 'propio' ? 'clasico' : id}-${size}.png`;
function applyIcon(id, save = true) {
  if (save) ls.set('cm_icon', id);
  $('#appLogo').src = iconSrc(id);
  document.querySelector('link[rel=icon]')?.setAttribute('href', iconSrc(id));
  document.querySelector('link[rel=apple-touch-icon]')?.setAttribute('href', iconSrc(id, 512));
  // Manifiesto con el icono elegido (lo usa Android/Chrome al instalar la web)
  const man = { name: 'RITMO - música y karaoke', short_name: 'RITMO', start_url: location.pathname, scope: './', display: 'standalone', background_color: '#0e0c17', theme_color: '#0e0c17', lang: 'es',
    icons: [{ src: new URL(iconSrc(id), location.href).href, sizes: '192x192', type: 'image/png' }, { src: new URL(iconSrc(id, 512), location.href).href, sizes: '512x512', type: 'image/png' }] };
  if (location.protocol !== 'file:') document.querySelector('link[rel=manifest]')?.setAttribute('href', URL.createObjectURL(new Blob([JSON.stringify(man)], { type: 'application/manifest+json' })));
  document.querySelectorAll('#iconPicker button').forEach(b => b.classList.toggle('on', b.dataset.icon === id));
}
async function changeAppIcon(id) {
  applyIcon(id);
  const AppIcon = window.Capacitor?.Plugins?.AppIcon;
  if (window.Capacitor?.isNativePlatform?.() && AppIcon) {
    try {
      const others = ICONS.map(i => i.id).filter(x => x !== id);
      if (id === 'clasico' && window.Capacitor.getPlatform() === 'ios') await AppIcon.reset({ suppressNotification: true, disable: others });
      else await AppIcon.change({ name: id, suppressNotification: true, disable: others });
      toast('Icono del escritorio cambiado');
    } catch (e) { toast('No se pudo cambiar el icono: ' + e.message); }
  } else toast(`Icono "${ICONS.find(i => i.id === id).name}" elegido`);
}
$('#iconPicker').innerHTML = ICONS.map(i => `<button data-icon="${i.id}" aria-label="Icono ${i.name}"><img src="${iconSrc(i.id)}" alt=""><span>${i.name}</span></button>`).join('');
$('#iconPicker').onclick = e => { const b = e.target.closest('[data-icon]'); if (b) changeAppIcon(b.dataset.icon); };
applyIcon(ls.get('cm_icon', 'clasico'), false);

// Icono propio: dentro de la app y, en Android, como acceso directo en la pantalla de inicio
function renderOwnIcon() {
  const own = ls.get('cm_icon_own', null);
  $('#iconPicker [data-icon=propio]')?.remove();
  if (own) $('#iconPicker').insertAdjacentHTML('beforeend', `<button data-icon="propio" aria-label="Mi icono"><img src="${own}" alt=""><span>Mi icono</span></button>`);
  document.querySelectorAll('#iconPicker button').forEach(b => b.classList.toggle('on', b.dataset.icon === ls.get('cm_icon', 'clasico')));
}
async function squareImage(file, S = 512) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const c = document.createElement('canvas'); c.width = c.height = S; const k = Math.max(S / img.naturalWidth, S / img.naturalHeight);
    c.getContext('2d').drawImage(img, (S - img.naturalWidth * k) / 2, (S - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
$('#ownIconFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const data = await squareImage(f, 512);
  ls.set('cm_icon_own', data); applyIcon('propio'); renderOwnIcon();
  const sp = isNative() && window.Capacitor.registerPlugin?.('SegundoPlano');
  if (sp?.accesoDirecto) {
    try { await sp.accesoDirecto({ nombre: 'RITMO', imagen: data }); toast('Acepta el aviso de Android y tendrás RITMO con tu icono en la pantalla de inicio'); }
    catch (err) { toast(err.message || 'No se pudo crear el acceso directo'); }
  } else toast('Tu icono ya se ve en la app. En la app de Android se crea además un acceso directo con él');
};
renderOwnIcon();

// ---------- Botón de la barra de progreso ----------
const svgUrl = svg => `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}')`;
const disc = (bg, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="23" fill="${bg}"/>${inner}</svg>`;
const THUMBS = {
  circulo: { name: 'Círculo', bg: () => '#fff' },
  nota: { name: 'Nota', bg: () => svgUrl(disc('#ff4f8b', '<path fill="#fff" d="M28 10v17.2a6 6 0 1 0 3 5.2V17h6v-7z"/>')) },
  corazon: { name: 'Corazón', bg: () => svgUrl(disc('#fff', '<path fill="#ff4f8b" d="M24 37s-12-7.4-12-15.2A6.8 6.8 0 0 1 24 17a6.8 6.8 0 0 1 12 4.8C36 29.6 24 37 24 37z"/>')) },
  estrella: { name: 'Estrella', bg: () => svgUrl(disc('#ffd166', '<path fill="#7c3a00" d="m24 9 4.4 9.6 10.4 1.2-7.7 7.1 2.1 10.3L24 32l-9.2 5.2 2.1-10.3-7.7-7.1 10.4-1.2z"/>')) },
  micro: { name: 'Micrófono', bg: () => svgUrl(disc('#7c5cff', '<path fill="#fff" d="M24 28a5 5 0 0 0 5-5V14a5 5 0 0 0-10 0v9a5 5 0 0 0 5 5zm8-5a8 8 0 0 1-16 0h-3a11 11 0 0 0 9.5 10.9V38h3v-4.1A11 11 0 0 0 35 23z"/>')) },
  vinilo: { name: 'Disco', bg: () => svgUrl(disc('#111', '<circle cx="24" cy="24" r="17" fill="none" stroke="#444" stroke-width="2"/><circle cx="24" cy="24" r="11" fill="none" stroke="#444" stroke-width="2"/><circle cx="24" cy="24" r="7" fill="#ff4f8b"/><circle cx="24" cy="24" r="2" fill="#111"/>')) },
  caratula: { name: 'Carátula', bg: () => current ? `url('${artOf(current).replace(/'/g, '%27').replace(/"/g, '%22')}')` : '#fff' },
  propia: { name: 'Mi imagen', bg: () => ls.get('cm_thumb_img', null) ? `url('${ls.get('cm_thumb_img')}')` : '#fff' },
};
function applyThumb() {
  const t = THUMBS[thumbCfg.kind] || THUMBS.circulo; const bg = t.bg();
  const root = document.documentElement.style;
  root.setProperty('--thumb-size', thumbCfg.size + 'px');
  root.setProperty('--thumb-bg', bg.startsWith('url(') ? `${bg} center/cover no-repeat, #fff` : bg);
  root.setProperty('--thumb-radius', thumbCfg.kind === 'propia' ? '22%' : '50%');
  document.querySelectorAll('#thumbKinds button').forEach(b => b.classList.toggle('on', b.dataset.k === thumbCfg.kind));
  // Imagen dentro de la barra de progreso
  const fill = thumbCfg.fill || 'color';
  const img = fill === 'cover' ? (current ? artOf(current) : null) : fill === 'photo' ? ls.get('cm_fill_img', null) : null;
  document.documentElement.classList.toggle('fill-img', !!img);
  if (img) root.setProperty('--fill-img', `url("${String(img).replace(/"/g, '%22')}")`);
  root.setProperty('--fill-h', (img ? (thumbCfg.fillSize || 10) : (thumbCfg.fillSize || 6)) + 'px');
  // Color y forma de la barra
  if (thumbCfg.fillColor) root.setProperty('--bar-fill', thumbCfg.fillColor); else root.removeProperty('--bar-fill');
  const shape = thumbCfg.shape || 'onda';
  document.documentElement.classList.toggle('bar-onda', shape === 'onda' && fill !== 'photo' && fill !== 'cover');
  root.setProperty('--fill-r', shape === 'recta' ? '0px' : '999px');
  root.setProperty('--fill-glow', shape === 'brillo' ? `0 0 10px ${thumbCfg.fillColor || 'var(--acc)'}` : 'none');
  document.documentElement.classList.toggle('bar-arcoiris', shape === 'arcoiris');
  document.querySelectorAll('#fillShapes .chip').forEach(c => c.classList.toggle('on', c.dataset.shape === shape));
  document.querySelectorAll('#fillColors .sw').forEach(b => b.classList.toggle('on', (b.dataset.c || '') === (thumbCfg.fillColor || '')));
  document.querySelectorAll('#fillModes .chip').forEach(c => c.classList.toggle('on', c.dataset.fill === fill));
  if ($('#fillSize')) $('#fillSize').value = thumbCfg.fillSize || (img ? 10 : 6);
}
async function wideImage(file, W = 640, H = 64) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const c = document.createElement('canvas'); c.width = W; c.height = H; const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    c.getContext('2d').drawImage(img, (W - img.naturalWidth * k) / 2, (H - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}
$('#fillModes').onclick = e => {
  const c = e.target.closest('[data-fill]'); if (!c) return;
  if (c.dataset.fill === 'photo' && !ls.get('cm_fill_img', null)) return $('#fillFile').click();
  thumbCfg.fill = c.dataset.fill; ls.set('cm_thumb', thumbCfg); applyThumb();
  if (c.dataset.fill === 'cover' && !current) toast('Se verá la carátula cuando suene una canción');
};
$('#fillColors').innerHTML = '<button type="button" class="sw def" data-c="" aria-label="Color de siempre">A</button>' + ['#ff4f8b', '#7c5cff', '#2ed3a0', '#ffb02e', '#4fa3ff', '#ff5a5a', '#ffe066', '#ffffff'].map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('') + '<label class="sw pick" aria-label="Otro color"><input type="color" value="#ff4f8b"></label>';
$('#fillColors').addEventListener('click', e => { const b = e.target.closest('.sw[data-c]'); if (!b) return; thumbCfg.fillColor = b.dataset.c; if (thumbCfg.fill !== 'color' && b.dataset.c) thumbCfg.fill = 'color'; ls.set('cm_thumb', thumbCfg); applyThumb(); });
$('#fillColors').addEventListener('input', e => { if (e.target.type !== 'color') return; thumbCfg.fillColor = e.target.value; thumbCfg.fill = 'color'; ls.set('cm_thumb', thumbCfg); applyThumb(); });
$('#fillShapes').onclick = e => { const c = e.target.closest('[data-shape]'); if (!c) return; thumbCfg.shape = c.dataset.shape; ls.set('cm_thumb', thumbCfg); applyThumb(); };
$('#fillSize').oninput = e => { thumbCfg.fillSize = +e.target.value; ls.set('cm_thumb', thumbCfg); applyThumb(); };
$('#fillFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { ls.set('cm_fill_img', await wideImage(f)); } catch { return toast('No se pudo leer la imagen'); }
  thumbCfg.fill = 'photo'; thumbCfg.fillSize = Math.max(thumbCfg.fillSize || 10, 10); ls.set('cm_thumb', thumbCfg); applyThumb(); toast('Tu imagen ya está dentro de la barra de la canción');
};
$('#thumbToBg').onclick = () => { $('#thumbDlg').close(); openBgDialog(); setTimeout(() => document.querySelector('#bgDlg .bar-sec')?.scrollIntoView({ block: 'start' }), 80); };
$('#barStyleBtn').onclick = () => openThumbDlg();
$('#npBarBtn').onclick = () => openThumbDlg();
function openThumbDlg() {
  $('#thumbKinds').innerHTML = Object.entries(THUMBS).filter(([k]) => k !== 'propia' || ls.get('cm_thumb_img', null))
    .map(([k, t]) => { const bg = t.bg(); return `<button type="button" data-k="${k}"><i style="background:${bg.startsWith('url(') ? bg + ' center/cover no-repeat' : bg}"></i>${t.name}</button>`; }).join('');
  $('#thumbSize').value = thumbCfg.size; $('#thumbDemo').style.setProperty('--pct', '40%');
  applyThumb(); $('#thumbDlg').showModal();
}
$('#thumbKinds').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; thumbCfg.kind = b.dataset.k; ls.set('cm_thumb', thumbCfg); applyThumb(); };
$('#thumbSize').oninput = e => { thumbCfg.size = +e.target.value; ls.set('cm_thumb', thumbCfg); applyThumb(); };
$('#thumbFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  ls.set('cm_thumb_img', await squareImage(f, 96));
  thumbCfg.kind = 'propia'; thumbCfg.size = Math.max(thumbCfg.size, 28); ls.set('cm_thumb', thumbCfg); openThumbDlg(); toast('Tu imagen ya está en la barra de progreso');
};
$('#thumbDemo').oninput = e => e.target.style.setProperty('--pct', e.target.value + '%');
$('#setThumb').onclick = openThumbDlg;
applyThumb();

// ---------- Botones de reproducción: forma y colores ----------
const PB_STYLES = ['clasico', 'neon', 'cuadrado', 'degradado', 'minimal', 'vinilo'];
const SWATCHES = ['#ffffff', '#ff4f8b', '#7c5cff', '#2ed3a0', '#ffb02e', '#4fa3ff', '#ff5a5a', '#111111'];
let pbCfg = Object.assign({ style: 'clasico', play: '', acc: '', auto: 'fijo' }, ls.get('cm_buttons', {}));
let pbSongStyle = null, pbSongColor = null;
const hexToRgb = h => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h || ''); return m ? m.slice(1).map(x => parseInt(x, 16)) : null; };
const contrastText = h => { const c = hexToRgb(h); if (!c) return '#111'; const l = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; return l > 0.6 ? '#111' : '#fff'; };
function applyButtons() {
  const style = (pbCfg.auto === 'estilo' && pbSongStyle) || pbCfg.style;
  const play = (pbCfg.auto === 'color' && pbSongColor) || pbCfg.play;
  const html = document.documentElement;
  PB_STYLES.forEach(x => html.classList.toggle('pb-' + x, x === style));
  const r = html.style;
  if (play) { r.setProperty('--pb-bg', play); r.setProperty('--pb-fg', contrastText(play)); } else { r.removeProperty('--pb-bg'); r.removeProperty('--pb-fg'); }
  if (pbCfg.acc) { r.setProperty('--acc', pbCfg.acc); r.setProperty('--acc2', pbCfg.acc); } else { r.removeProperty('--acc'); r.removeProperty('--acc2'); }
  document.querySelectorAll('#pbStyles .chip').forEach(c => c.classList.toggle('on', c.dataset.pb === pbCfg.style));
  document.querySelectorAll('#pbAuto .chip').forEach(c => c.classList.toggle('on', c.dataset.auto === pbCfg.auto));
  for (const [id, key] of [['#pbColors', 'play'], ['#accColors', 'acc']]) document.querySelectorAll(id + ' .sw').forEach(b => b.classList.toggle('on', (b.dataset.c || '') === (pbCfg[key] || '')));
}
function renderSwatches() {
  for (const id of ['#pbColors', '#accColors']) {
    $(id).innerHTML = '<button type="button" class="sw def" data-c="" aria-label="Color de siempre">A</button>' + SWATCHES.map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('') + '<label class="sw pick" aria-label="Otro color"><input type="color" value="#ff4f8b"></label>';
  }
}
function saveButtons() { ls.set('cm_buttons', pbCfg); applyButtons(); }
for (const id of ['#pbColors', '#accColors']) {
  const box = $(id), key = box.dataset.target;
  box.addEventListener('click', e => { const b = e.target.closest('.sw[data-c]'); if (!b) return; pbCfg[key] = b.dataset.c; saveButtons(); });
  box.addEventListener('input', e => { if (e.target.type === 'color') { pbCfg[key] = e.target.value; saveButtons(); } });
}
$('#pbStyles').onclick = e => { const c = e.target.closest('[data-pb]'); if (!c) return; pbCfg.style = c.dataset.pb; pbSongStyle = null; saveButtons(); };
$('#pbAuto').onclick = e => {
  const c = e.target.closest('[data-auto]'); if (!c) return; pbCfg.auto = c.dataset.auto; saveButtons();
  if (current) songButtons(current, true);
  toast(pbCfg.auto === 'fijo' ? 'Los botones se quedan como los elijas' : pbCfg.auto === 'estilo' ? 'Cada canción tendrá otra forma de botones' : 'El botón de play tomará el color de cada carátula');
};
$('#pbReset').onclick = () => { pbCfg = { style: 'clasico', play: '', acc: '', auto: 'fijo' }; pbSongStyle = pbSongColor = null; saveButtons(); };
// Color principal de una carátula (si la imagen deja leerse; si no, uno sacado del título)
function hashColor(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 75% 60%)`; }
function hslToHex(hsl) { const m = /hsl\((\d+) (\d+)% (\d+)%\)/.exec(hsl); if (!m) return hsl; const [h, s, l] = [+m[1], m[2] / 100, m[3] / 100]; const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; }
function coverColor(src) {
  return new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx - mn < 25 || mx < 50) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
        if (!n) return res(null);
        res('#' + [r, gg, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join(''));
      } catch { res(null); }
    };
    img.onerror = () => res(null); img.src = src;
    setTimeout(() => res(null), 3000);
  });
}
async function songButtons(t, force) {
  if (!t || pbCfg.auto === 'fijo') { if (force) { pbSongStyle = pbSongColor = null; applyButtons(); } return; }
  if (pbCfg.auto === 'estilo') { const others = PB_STYLES.filter(x => x !== (pbSongStyle || pbCfg.style)); pbSongStyle = others[Math.floor(Math.random() * others.length)]; applyButtons(); return; }
  const id = t.id; const col = (await coverColor(artOf(t))) || hslToHex(hashColor(t.title + t.artist));
  if (current?.id === id || force) { pbSongColor = col; applyButtons(); }
}
renderSwatches(); applyButtons();

// ---------- Mezclador ----------
const mixer = new Mixer();
let mixTracks = [];
const mixUrls = new Map();
const mixable = t => t && !t.missing && !t.videoId && !t.needsMatch && (downloads.some(d => d.id === t.id) || t.stream);
async function mixUrl(t) {
  if (mixUrls.has(t.id)) return mixUrls.get(t.id);
  let url = null;
  if (downloads.some(d => d.id === t.id)) { const b = await audioDB.get(t.id).catch(() => null); if (b) url = URL.createObjectURL(b); }
  if (!url && t.stream && !t.videoId) url = t.stream;
  if (!url) throw new Error('Sin audio');
  mixUrls.set(t.id, url); return url;
}
function mixSources() {
  const src = [{ name: tr('Descargadas'), tracks: downloads }];
  if (queue.length) src.push({ name: tr('Orden de reproducción'), tracks: queue });
  for (const p of playlists) src.push({ name: p.name, tracks: p.tracks });
  return src.map(x => ({ ...x, tracks: x.tracks.filter(mixable) })).filter(x => x.tracks.length);
}
function openMixer() {
  if (!player.paused) player.pause();
  const seen = new Set(); mixTracks = [];
  for (const t of [...downloads, ...queue, ...lastResults, ...playlists.flatMap(p => p.tracks)]) if (mixable(t) && !seen.has(t.id)) { seen.add(t.id); mixTracks.push(t); }
  const opts = '<option value="">' + esc(tr('Elige una canción')) + '</option>' + mixTracks.map((t, i) => `<option value="${i}">${esc(t.artist ? t.artist + ' - ' : '')}${esc(t.title)}</option>`).join('');
  document.querySelectorAll('#mixDlg .deck-pick').forEach(sel => { const v = sel.value; sel.innerHTML = opts; if (v && mixTracks[v]) sel.value = v; });
  const srcs = mixSources();
  $('#mixSrc').innerHTML = srcs.map((x, i) => `<option value="${i}">${esc(x.name)} (${x.tracks.length})</option>`).join('') || `<option value="">${esc(tr('No hay canciones.'))}</option>`;
  $('#mixSrc')._srcs = srcs;
  $('#mixDlg').showModal();
  if (!mixTracks.length) toast('Descarga o busca canciones para poder mezclarlas');
  mixLoop();
}
const deckOf = el => mixer.init()[el.closest('.deck').dataset.deck];
$('#mixDlg').addEventListener('change', async e => {
  const sel = e.target.closest('.deck-pick'); if (!sel) return;
  const t = mixTracks[sel.value]; if (!t) return;
  const d = deckOf(sel); d.pause();
  try { await d.load(t, await mixUrl(t)); } catch { return toast('No se pudo cargar esa canción'); }
  renderDecks();
});
$('#mixDlg').addEventListener('click', e => {
  const b = e.target.closest('.deck-play'); if (!b) return;
  const d = deckOf(b); if (!d.track) return toast('Elige una canción en ese plato');
  if (d.playing) d.pause(); else { if (!player.paused) player.pause(); d.play(); }
  setTimeout(renderDecks, 50);
});
$('#mixDlg').addEventListener('input', e => {
  const el = e.target; if (!el.closest('.deck')) return;
  const d = deckOf(el), box = el.closest('.deck');
  if (el.classList.contains('d-vol')) d.setVolume(+el.value);
  if (el.classList.contains('d-tempo')) d.setTempo(+el.value);
  if (el.classList.contains('d-low') || el.classList.contains('d-high')) d.setEq(+box.querySelector('.d-low').value, +box.querySelector('.d-high').value);
});
$('#xfader').oninput = e => { mixer.init().setCrossfader(+e.target.value); };
mixer.onFader = x => { if (+$('#xfader').value !== x) $('#xfader').value = x; };
$('#mixOverlap').oninput = e => { $('#mixOverlapOut').textContent = e.target.value + ' s'; };
function renderDecks() {
  if (!mixer.ctx) return;
  for (const name of ['A', 'B']) {
    const d = mixer[name], box = document.querySelector(`#mixDlg .deck[data-deck=${name}]`);
    box.classList.toggle('on', d.playing);
    box.querySelector('.deck-play').textContent = tr(d.playing ? 'Pausa' : 'Play');
    box.querySelector('.deck-time').textContent = d.track ? `${fmt(d.audio.currentTime)} / ${fmt(d.duration)}` : '0:00';
    const i = mixTracks.indexOf(d.track); if (i >= 0 && box.querySelector('.deck-pick').value !== String(i)) box.querySelector('.deck-pick').value = String(i);
    box.querySelector('.deck-disc').style.setProperty('--art', d.track ? `url("${String(artOf(d.track)).replace(/"/g, '%22')}")` : 'none');
  }
  if (mixer.rec) $('#mixRecTime').textContent = fmt((Date.now() - mixer.rec.t0) / 1000);
}
function mixLoop() {
  if (!$('#mixDlg').open) return;
  renderDecks();
  const cv = $('#mixMeter'), g = cv.getContext('2d'), lvl = mixer.level();
  g.clearRect(0, 0, cv.width, cv.height);
  const grad = g.createLinearGradient(0, 0, cv.width, 0); grad.addColorStop(0, '#2ed3a0'); grad.addColorStop(0.7, '#ffb02e'); grad.addColorStop(1, '#ff5a5a');
  g.fillStyle = '#ffffff18'; g.fillRect(0, 8, cv.width, 12); g.fillStyle = grad; g.fillRect(0, 8, Math.min(1, lvl * 2.2) * cv.width, 12);
  requestAnimationFrame(mixLoop);
}
$('#mixAuto').onclick = () => {
  const src = ($('#mixSrc')._srcs || [])[+$('#mixSrc').value];
  if (!src || src.tracks.length < 2) return toast('Hacen falta al menos 2 canciones en la lista');
  if (!player.paused) player.pause();
  mixer.autoMix(src.tracks, +$('#mixOverlap').value, mixUrl, (i, d) => {
    $('#mixNow').textContent = i < 0 ? tr('Mix terminado') : `${i + 1}/${src.tracks.length} · ${d.name}: ${src.tracks[i].artist ? src.tracks[i].artist + ' - ' : ''}${src.tracks[i].title}`;
  });
  toast('Mix automático en marcha');
};
$('#mixStop').onclick = () => { mixer.stopAll(); $('#mixNow').textContent = ''; renderDecks(); };
async function saveMixRecording() {
  const raw = await mixer.stopRecording(); $('#mixRec').textContent = tr('Grabar'); $('#mixRec').classList.remove('on'); $('#mixRecTime').textContent = '';
  if (!raw || raw.size < 1000) return toast('La grabación está vacía');
  toast('Guardando el mix en MP3...');
  let mp3; try { mp3 = await toMp3(raw, 192); } catch { mp3 = raw; }
  const d = new Date(), name = `${tr('Mi mix')} ${d.toLocaleDateString()} ${d.toTimeString().slice(0, 5)}`;
  const t = { id: 'mix:' + Date.now().toString(36), title: name, artist: 'RITMO', album: tr('Mezclador'), source: 'Mi mix', local: true, full: true, downloadable: false, fileExport: true, artwork: '', duration: 0 };
  try { const a = new Audio(URL.createObjectURL(mp3)); await new Promise(r => { a.onloadedmetadata = r; a.onerror = r; setTimeout(r, 3000); }); if (isFinite(a.duration)) t.duration = Math.round(a.duration); } catch {}
  await audioDB.put(t.id, mp3);
  downloads.push({ ...t, savedAt: Date.now() }); ls.set('cm_downloads', downloads);
  window.__lastMix = { id: t.id, size: mp3.size, type: mp3.type };
  toast('Mix guardado en Descargadas');
  if ($('#view-downloads').classList.contains('active')) renderDownloads();
}
$('#mixRec').onclick = () => {
  if (mixer.rec) return saveMixRecording();
  try { mixer.startRecording(); } catch (e) { return toast(e.message); }
  $('#mixRec').textContent = tr('Parar y guardar'); $('#mixRec').classList.add('on');
};
$('#mixDlg').addEventListener('close', () => { if (mixer.rec) saveMixRecording(); mixer.stopAll(); });
$('#mixOpen').onclick = openMixer; $('#mixOpen2').onclick = openMixer;

// ---------- Aspecto de la app: tema, fondo, color y tamaño de las letras ----------
const THEMES = {
  morado: { name: 'Morado', bg: '#150926', g1: '#5a1a9c', g2: '#36106a', panel: '#1f1236', panel2: '#2a1848', line: '#3a2462', c1: '#241540ee', c2: '#1b0f3290', acc: '#b44dff', acc2: '#7b2ff7' },
  noche: { name: 'Noche', bg: '#0e0c17', g1: '#2a1640', g2: '#13244a', panel: '#18152a', panel2: '#231f3a', line: '#2e2950', c1: '#1b1830ee', c2: '#15122590' },
  oceano: { name: 'Océano', bg: '#06131c', g1: '#0b3a55', g2: '#0a4a4a', panel: '#0f2230', panel2: '#163142', line: '#1f4258', c1: '#10283aee', c2: '#0b1d2a90' },
  bosque: { name: 'Bosque', bg: '#08130d', g1: '#163d24', g2: '#2b3a12', panel: '#112218', panel2: '#183022', line: '#24432f', c1: '#132a1cee', c2: '#0d1f1490' },
  atardecer: { name: 'Atardecer', bg: '#170b0e', g1: '#4a1d2a', g2: '#4a2e12', panel: '#24131a', panel2: '#331b24', line: '#4a2a35', c1: '#2a141cee', c2: '#1e0f1490' },
  vino: { name: 'Vino', bg: '#14060c', g1: '#4b0f2b', g2: '#2e0b3d', panel: '#22101a', panel2: '#311725', line: '#4a2238', c1: '#29111eee', c2: '#1c0b1590' },
  oro: { name: 'Oro premium', premium: true, bg: '#0d0a04', g1: '#5c4410', g2: '#2b1f06', panel: '#1a1408', panel2: '#251c0b', line: '#4a3a14', c1: '#1d1609ee', c2: '#14100690', acc: '#f5c542', acc2: '#c8901a' },
  aurora: { name: 'Aurora premium', premium: true, bg: '#051018', g1: '#0f5a5a', g2: '#4a1a7a', panel: '#0d1c26', panel2: '#132a36', line: '#1f4450', c1: '#0e2230ee', c2: '#0a182290', acc: '#3cf0c8', acc2: '#8a4dff' },
  grafito: { name: 'Grafito', bg: '#0d0d0f', g1: '#26262b', g2: '#1b1d22', panel: '#18181c', panel2: '#232328', line: '#33333a', c1: '#1c1c21ee', c2: '#14141890' },
};
const LOOK_BGS = ['#0e0c17', '#000000', '#10233a', '#0f2a1d', '#3a0f1f', '#2d1a4a', '#3d2a0a', '#1d1d1d',
  'linear-gradient(160deg,#3a1c71,#d76d77,#ffaf7b)', 'linear-gradient(160deg,#0f2027,#203a43,#2c5364)', 'linear-gradient(160deg,#1d4350,#a43931)',
  'linear-gradient(160deg,#141e30,#243b55)', 'linear-gradient(160deg,#42275a,#734b6d)', 'linear-gradient(160deg,#000428,#004e92)',
  'linear-gradient(160deg,#0b8793,#360033)', 'linear-gradient(160deg,#ff512f,#721a2f)'];
const TEXT_COLORS = ['#ffffff', '#fff3d6', '#ffe066', '#7fe7ff', '#ffb3d1', '#b8ffcf', '#d7c4ff', '#ffc078'];
let lookCfg = Object.assign({ theme: 'morado', bg: '', text: '', size: 100 }, ls.get('cm_look', {}));
const rgba = (hex, a) => { const c = hexToRgb(hex); return c ? `rgba(${c[0]},${c[1]},${c[2]},${a})` : hex; };
function applyLook() {
  const th = THEMES[lookCfg.theme] || THEMES.morado, r = document.documentElement.style, html = document.documentElement;
  Object.keys(THEMES).forEach(k => html.classList.toggle('theme-' + k, k === (THEMES[lookCfg.theme] ? lookCfg.theme : 'morado')));
  r.setProperty('--bg', th.bg); r.setProperty('--glow1', th.g1); r.setProperty('--glow2', th.g2);
  r.setProperty('--panel', th.panel); r.setProperty('--panel2', th.panel2); r.setProperty('--line', th.line);
  r.setProperty('--card1', th.c1); r.setProperty('--card2', th.c2);
  html.classList.toggle('custom-bg', !!lookCfg.bg);
  if (lookCfg.bg) r.setProperty('--app-bg', lookCfg.bg); else r.removeProperty('--app-bg');
  if (lookCfg.text) { r.setProperty('--txt', lookCfg.text); r.setProperty('--mut', rgba(lookCfg.text, 0.7)); } else { r.removeProperty('--txt'); r.removeProperty('--mut'); }
  document.body.style.fontSize = lookCfg.size && lookCfg.size !== 100 ? (16 * lookCfg.size / 100) + 'px' : '';
  document.querySelectorAll('#lookThemes button').forEach(b => b.classList.toggle('on', b.dataset.theme === lookCfg.theme));
  document.querySelectorAll('#lookBgs button').forEach(b => b.classList.toggle('on', (b.dataset.bg || '') === (lookCfg.bg || '')));
  document.querySelectorAll('#lookText .sw').forEach(b => b.classList.toggle('on', (b.dataset.c ?? 'x') === (lookCfg.text || '')));
  document.querySelectorAll('#lookSize .chip').forEach(c => c.classList.toggle('on', +c.dataset.size === (lookCfg.size || 100)));
}
function saveLook() { ls.set('cm_look', lookCfg); applyLook(); }
function renderLook() {
  $('#lookThemes').innerHTML = Object.entries(THEMES).map(([k, t]) => `<button type="button" data-theme="${k}"><i style="background:radial-gradient(60px 40px at 20% 0,${t.g1},transparent),radial-gradient(60px 40px at 100% 30%,${t.g2},transparent),${t.bg}"></i><span>${esc(tr(t.name))}</span>${t.premium ? '<em class="prem-badge">PRO</em>' : ''}</button>`).join('');
  $('#lookBgs').innerHTML = `<button type="button" class="def" data-bg="" aria-label="${esc(tr('Fondo del tema'))}">${esc(tr('Tema'))}</button>` + LOOK_BGS.map(b => `<button type="button" data-bg="${esc(b)}" style="background:${esc(b)}" aria-label="${esc(tr('Fondo de la app'))}"></button>`).join('');
  $('#lookText').innerHTML = `<button type="button" class="sw def" data-c="" aria-label="${esc(tr('Color de siempre'))}">A</button>` + TEXT_COLORS.map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('') + '<label class="sw pick" aria-label="Otro color"><input type="color" value="#ffffff"></label>';
  applyLook();
}
function openLook() { renderLook(); renderPresets(); $('#lookDlg').showModal(); }
$('#lookThemes').onclick = e => { const b = e.target.closest('[data-theme]'); if (!b) return; if (THEMES[b.dataset.theme]?.premium && !isPremium()) { toast('Ese tema es premium. Consíguelo gratis con tu racha o tus fichas'); return openPremium(); } lookCfg.theme = b.dataset.theme; saveLook(); };
$('#lookBgs').onclick = e => { const b = e.target.closest('[data-bg]'); if (!b) return; lookCfg.bg = b.dataset.bg; saveLook(); if (bgUrl && lookCfg.bg) toast('Tienes una foto de fondo: quítala en "Poner una foto de fondo" para ver este color'); };
$('#lookText').addEventListener('click', e => { const b = e.target.closest('.sw[data-c]'); if (!b) return; lookCfg.text = b.dataset.c; saveLook(); });
$('#lookText').addEventListener('input', e => {
  if (e.target.type !== 'color') return; lookCfg.text = e.target.value; saveLook();
  const c = hexToRgb(lookCfg.text); if (c && (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 < 0.45) toast('Ese color es muy oscuro y costará leerlo sobre el fondo');
});
$('#lookSize').onclick = e => { const c = e.target.closest('[data-size]'); if (!c) return; lookCfg.size = +c.dataset.size; saveLook(); };
$('#lookPhoto').onclick = () => { $('#lookDlg').close(); openBgDialog(); };
$('#lookIcon').onclick = () => { $('#lookDlg').close(); show('settings'); setTimeout(() => $('#iconCard').scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); };
$('#lookButtons').onclick = () => { $('#lookDlg').close(); show('settings'); setTimeout(() => $('#btnStyleCard').scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); };
$('#lookReset').onclick = () => { lookCfg = { theme: 'morado', bg: '', text: '', size: 100 }; saveLook(); toast('Aspecto de siempre'); };
$('#lookBtn').onclick = openLook; $('#setLook').onclick = openLook;
$('#newPlBig').onclick = () => $('#newPlBtn').click();
applyLook();

// ---------- Copia automática de las listas (sobrevive a desinstalar la app) ----------
const BK_FILE = 'copia-cantamusica.json';
const BK_PREFS = ['cm_premium', 'cm_mylyrics', 'cm_ui', 'cm_follow', 'cm_stats', 'cm_gifts', 'cm_vol', 'cm_covermove', 'cm_profile', 'cm_look', 'cm_buttons', 'cm_thumb', 'cm_lang', 'cm_bg', 'cm_quality', 'cm_eq', 'cm_xfade', 'cm_songnotify', 'cm_pipauto', 'cm_fullonly', 'cm_savewhere', 'cm_best', 'cm_icon', 'cm_history', 'cm_streak', 'cm_chips', 'cm_rank', 'cm_npstyle', 'cm_coveranim', 'cm_startview', 'cm_keepon', 'cm_locklyr', 'cm_preset'];
// 3.2: la copia lleva todo el progreso y los ajustes de la app (todas las claves cm_), no solo una lista fija.
// Se dejan fuera las que ya van aparte (listas, descargas, carátulas) y las que solo valen en este móvil.
const BK_SKIP = new Set(['cm_diag', 'cm_playlists_v1', 'cm_downloads', 'cm_recordings', 'cm_art', 'cm_autobk_copy', 'cm_autobk_at', 'cm_restore_seen', 'cm_bkwhere', 'cm_battery_asked']);
const bkPrefOk = k => typeof k === 'string' && k.startsWith('cm_') && !BK_SKIP.has(k);
function bkPrefKeys() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (bkPrefOk(k)) out.push(k); } return out.sort(); }
const autoBkOn = () => ls.get('cm_autobk', true);
let bkTimer = null;
function autoBackupData() {
  const art = {}; let size = 0;
  for (const [k, v] of Object.entries(customArt)) { if (size + String(v).length > 1500000) break; art[k] = v; size += String(v).length; }
  const data = buildBackup({ playlists, downloads, recordings: [], customArt: art, settings: { shuffle, repeat } });
  data.prefs = {}; for (const k of bkPrefKeys()) { const v = localStorage.getItem(k); if (v != null && v.length < 400000) data.prefs[k] = v; }
  data.auto = true;
  return data;
}
async function writeAutoBackup(manual) {
  const text = JSON.stringify(autoBackupData());
  window.__lastAutoBk = { size: text.length, at: Date.now(), text };
  await writeAccountCopy(text);
  const saver = nativeSaver();
  if (saver && typeof saver.guardarCopia === 'function') {
    let okDl = true, r = null;
    try { r = await saver.guardarCopia({ nombre: BK_FILE, texto: text }); } catch (e) { okDl = false; if (manual && bkWhere().kind === 'descargas') toast(e.message); }
    const extra = await writeChosenPlace(text, manual);
    if (okDl || extra) { ls.set('cm_autobk_at', Date.now()); renderAutoBk(r?.ruta); }
    if (manual && okDl && !extra) toast(bkWhere().kind === 'descargas' ? 'Copia guardada en Descargas/CantaMusica' : 'Copia guardada');
    return okDl || extra;
  }
  // Web o iPhone: se guarda dentro del navegador y, si lo pides, se descarga el archivo
  try { localStorage.setItem('cm_autobk_copy', text); } catch {}
  ls.set('cm_autobk_at', Date.now()); renderAutoBk();
  const extra = await writeChosenPlace(text, manual);
  if (manual && !extra) await saveBlob(new Blob([text], { type: 'application/json' }), BK_FILE);
  return true;
}

// ---------- 3.2: elegir dónde se guarda la copia .json ----------
const BK_PLACES = { carpeta: 'En el móvil o la tarjeta SD', drive: 'Google Drive', gmail: 'Gmail', otra: 'Otra app', descargas: 'Descargas del móvil' };
const bkWhere = () => ls.get('cm_bkwhere', { kind: 'descargas' });
let bkWebHandle = null;   // navegador: archivo elegido con "Guardar como" (se recuerda entre visitas)
audioDB.get('bk:handle').then(h => { if (h) bkWebHandle = h; }).catch(() => { });
const bkName = () => `copia-ritmo-${new Date().toISOString().slice(0, 10)}.json`;
// Escribe la copia en el sitio elegido. Carpeta: sin preguntar. Drive, Gmail u otra app: solo al tocar "Guardar copia ahora".
async function writeChosenPlace(text, manual) {
  const w = bkWhere(), saver = nativeSaver();
  try {
    if (w.kind === 'carpeta' && w.uri && saver?.escribirSitioCopia) { await saver.escribirSitioCopia({ uri: w.uri, texto: text }); if (manual) toast(`${tr('Copia guardada en')} ${w.label}`); return true; }
    if (w.kind === 'carpeta' && bkWebHandle?.createWritable) {
      if (bkWebHandle.queryPermission && (await bkWebHandle.queryPermission({ mode: 'readwrite' })) !== 'granted' && !(manual && (await bkWebHandle.requestPermission({ mode: 'readwrite' })) === 'granted')) return false;
      const ws = await bkWebHandle.createWritable(); await ws.write(text); await ws.close(); if (manual) toast(`${tr('Copia guardada en')} ${w.label}`); return true;
    }
    if (manual && ['drive', 'gmail', 'otra'].includes(w.kind)) { await sendBackupTo(w.kind, text); return true; }
  } catch (e) { if (manual) toast(e?.message || 'No se pudo guardar ahí. Elige el sitio otra vez.'); }
  return false;
}
const BK_APPS = { drive: 'com.google.android.apps.docs', gmail: 'com.google.android.gm' };
async function sendBackupTo(kind, text) {
  const saver = nativeSaver(), name = bkName();
  window.__lastBkSend = { kind, size: text.length };
  if (saver?.enviarCopia) { const r = await saver.enviarCopia({ texto: text, nombre: name, paquete: BK_APPS[kind] || null, asunto: 'Copia de RITMO ' + new Date().toLocaleDateString() }); return r?.app || 'menu'; }
  if (kind === 'drive') { await shareBackupToDrive(); return 'drive'; }
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Copia de RITMO' }); return 'menu'; } catch (e) { if (e.name === 'AbortError') return 'cancelado'; } }
  await saveBlob(new Blob([text], { type: 'application/json' }), name);
  if (kind === 'gmail') { window.open('https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent('Copia de RITMO') + '&body=' + encodeURIComponent('Adjunta el archivo ' + name + ' que se acaba de descargar.'), '_blank'); toast('Adjunta en el correo el archivo que se acaba de descargar'); }
  else toast('Copia descargada: súbela a la app que quieras');
  return 'descarga';
}
async function chooseBkPlace(kind) {
  const text = JSON.stringify(autoBackupData()), saver = nativeSaver();
  window.__lastAutoBk = { size: text.length, at: Date.now(), text };
  const msg = t => { $('#bkWhereMsg').textContent = t; };
  try {
    if (kind === 'carpeta') {
      if (saver?.elegirSitioCopia) {
        const r = await saver.elegirSitioCopia({ nombre: bkName(), texto: text });
        ls.set('cm_bkwhere', { kind, uri: r.uri, label: `${r.sitio || 'Móvil'} > ${r.nombre || bkName()}` });
      } else if (window.showSaveFilePicker) {
        const h = await window.showSaveFilePicker({ suggestedName: bkName(), types: [{ description: 'Copia de RITMO', accept: { 'application/json': ['.json'] } }] });
        const ws = await h.createWritable(); await ws.write(text); await ws.close();
        bkWebHandle = h; audioDB.put('bk:handle', h).catch(() => { });
        ls.set('cm_bkwhere', { kind, label: h.name });
      } else {
        await saveBlob(new Blob([text], { type: 'application/json' }), bkName());
        ls.set('cm_bkwhere', { kind: 'descargas', label: 'Descargas' });
        msg(tr('Este navegador no deja elegir carpeta: la copia se ha descargado en Descargas.'));
        renderBkWhere(); return;
      }
      ls.set('cm_autobk_at', Date.now());
      msg(`${tr('Guardada en')} ${bkWhere().label}. ${tr('Se actualizará sola cada vez que cambies algo.')}`);
    } else if (kind === 'descargas') {
      ls.set('cm_bkwhere', { kind });
      await writeAutoBackup(true);
      msg(tr('La copia se guarda en Descargas/CantaMusica.'));
    } else {
      const r = await sendBackupTo(kind, text);
      if (r === 'cancelado') return;
      ls.set('cm_bkwhere', { kind, label: BK_PLACES[kind] });
      ls.set('cm_autobk_at', Date.now());
      msg(kind === 'drive' ? tr('Elige la carpeta de Drive y toca Guardar. Para subir una copia nueva, toca "Guardar copia ahora".')
        : kind === 'gmail' ? tr('Se abre Gmail con la copia adjunta: mándatela a ti mismo. Para mandar otra más nueva, toca "Guardar copia ahora".')
        : tr('Elige la app donde guardarla. Para mandar otra más nueva, toca "Guardar copia ahora".'));
    }
  } catch (e) {
    if (/cancel/i.test(e?.message || '') || e?.name === 'AbortError') return;
    msg(e?.message || tr('No se pudo guardar ahí'));
    return;
  }
  renderBkWhere(); renderAutoBk();
}
function renderBkWhere() {
  const w = bkWhere(), at = ls.get('cm_autobk_at', 0);
  const where = w.kind === 'descargas' ? 'Descargas/CantaMusica/' + BK_FILE : (w.label || BK_PLACES[w.kind]);
  $('#bkWhereState').textContent = `${tr('Se guarda en')}: ${where}${at ? ' · ' + tr('Última copia') + ': ' + new Date(at).toLocaleString() : ''}`;
  document.querySelectorAll('#bkWhereDlg .bk-where').forEach(b => b.classList.toggle('on', b.dataset.where === w.kind));
}
function openBkWhere() { $('#bkWhereMsg').textContent = ''; renderBkWhere(); $('#bkWhereDlg').showModal(); }
$('#bkWhereBtn').onclick = openBkWhere;
$('#bkWhereClose').onclick = () => $('#bkWhereDlg').close();
$('#bkWhereDlg').addEventListener('click', e => { const b = e.target.closest('[data-where]'); if (b) chooseBkPlace(b.dataset.where); });
$('#bkWhereNow').onclick = async () => { await writeAutoBackup(true); renderBkWhere(); };
$('#restoreFile3').onchange = e => { restoreFrom(e.target.files[0]); e.target.value = ''; };
const goSettingsBk = () => { show('settings'); setTimeout(() => $('#bkWhereCard')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); };
$('#hdrSettings').onclick = goSettingsBk;
renderBkWhere();
window.__cmBk = { chooseBkPlace, bkWhere, autoBackupData, bkPrefKeys, restoreText, openBkWhere, renderBkWhere };
// Copia dentro de la app que Android sube solo a la cuenta de Google del móvil (y iPhone a iCloud).
// Si se borra el móvil entero o se cambia de móvil, al instalar la app con la misma cuenta vuelve sola.
const ACCOUNT_COPY = 'copia/' + BK_FILE;
async function writeAccountCopy(text) {
  const fs = window.Capacitor?.Plugins?.Filesystem;
  if (!isNative() || !fs) return false;
  try { await fs.writeFile({ path: ACCOUNT_COPY, data: text, directory: 'DATA', encoding: 'utf8', recursive: true }); return true; } catch { return false; }
}
async function readAccountCopy() {
  const fs = window.Capacitor?.Plugins?.Filesystem;
  if (!isNative() || !fs?.readFile) return null;
  try { const r = await fs.readFile({ path: ACCOUNT_COPY, directory: 'DATA', encoding: 'utf8' }); return typeof r?.data === 'string' ? r.data : null; } catch { return null; }
}
// Guardar la copia en Google Drive (o en el correo, WhatsApp...) con el menú de compartir del móvil
async function shareBackupToDrive() {
  const text = JSON.stringify(autoBackupData());
  window.__lastAutoBk = { size: text.length, at: Date.now(), text };
  const cap = window.Capacitor;
  try {
    if (isNative() && cap?.Plugins?.Filesystem && cap?.Plugins?.Share) {
      const { uri } = await cap.Plugins.Filesystem.writeFile({ path: 'compartir/' + BK_FILE, data: text, directory: 'CACHE', encoding: 'utf8', recursive: true });
      await cap.Plugins.Share.share({ title: 'Copia de RITMO', text: tr('Elige Google Drive para guardar tus listas en tu cuenta'), files: [uri], dialogTitle: tr('Guardar en Google Drive') });
      return;
    }
    const file = new File([text], BK_FILE, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Copia de RITMO' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    await saveBlob(new Blob([text], { type: 'application/json' }), BK_FILE);
    toast('Sube ese archivo a tu Google Drive para tenerlo siempre');
  } catch (e) { if (e?.name !== 'AbortError' && !/cancel/i.test(e?.message || '')) toast(e.message); }
}
function scheduleAutoBackup() {
  if (!autoBkOn()) return;
  clearTimeout(bkTimer); bkTimer = setTimeout(() => { if (autoBkOn()) writeAutoBackup(false); }, 2500);
}
function renderAutoBk(ruta) {
  const at = ls.get('cm_autobk_at', 0);
  if ($('#bkWhereState') && typeof renderBkWhere === 'function') try { renderBkWhere(); } catch { }
  $('#autoBk').checked = autoBkOn();
  $('#autoBkState').textContent = !autoBkOn() ? tr('Copia automática desactivada') : at ? `${tr('Última copia')}: ${new Date(at).toLocaleString()}${nativeSaver() ? ' · ' + (ruta || 'Descargas/CantaMusica/' + BK_FILE) : ''}` : tr('Todavía no hay copia');
}
// Cada cambio en listas, favoritas o descargas programa una copia
const _storeSave = store.save.bind(store);
store.save = pl => { _storeSave(pl); scheduleAutoBackup(); };
const _lsSet = ls.set;
ls.set = (k, v) => { _lsSet(k, v); if (k === 'cm_downloads' || k === 'cm_art') scheduleAutoBackup(); };
async function restoreFrom(file) {
  if (!file) return;
  return restoreText(await file.text());
}
async function restoreText(text, fromAccount) {
  try {
    const data = JSON.parse(text);
    const st = await importBackup(text);
    for (const [k, v] of Object.entries(data.prefs || {})) if (BK_PREFS.includes(k) || bkPrefOk(k)) localStorage.setItem(k, v);
    $('#restoreBanner').hidden = true;
    ls.set('cm_restore_seen', true);
    renderPlaylists(); renderDownloads?.();
    toast(`${fromAccount ? tr('Tus listas han vuelto desde tu cuenta') + '. ' : ''}${tr('Recuperadas')}: ${st.playlists} ${tr('listas')}, ${st.songs} ${tr('canciones')}`);
    setTimeout(() => location.reload(), 1500);   // para aplicar también el aspecto y los ajustes guardados
  } catch (e) { toast(/JSON/.test(e.message) ? 'Ese archivo no es una copia de RITMO' : e.message); }
}
$('#restoreFile').onchange = e => { restoreFrom(e.target.files[0]); e.target.value = ''; };
$('#restoreFile2').onchange = e => { restoreFrom(e.target.files[0]); e.target.value = ''; };
$('#autoBk').onchange = e => { ls.set('cm_autobk', e.target.checked); if (!e.target.checked) clearTimeout(bkTimer); renderAutoBk(); if (e.target.checked) writeAutoBackup(false); };
$('#autoBkNow').onclick = () => writeAutoBackup(true);
$('#bkDrive').onclick = shareBackupToDrive;
$('#restoreSkip').onclick = () => { ls.set('cm_restore_seen', true); $('#restoreBanner').hidden = true; };
renderAutoBk();
// App recién instalada (o reinstalada): ofrece recuperar las listas
{
  const fresh = !ls.get('cm_restore_seen', false) && !downloads.length && !playlists.some(p => p.tracks.length);
  $('#restoreBanner').hidden = !fresh;
  if (!fresh) ls.set('cm_restore_seen', true);
  // Móvil borrado o nuevo: si la cuenta de Google (o iCloud) ha devuelto la copia, se recupera sola
  if (fresh) readAccountCopy().then(text => {
    let ok = false; try { const d = JSON.parse(text || 'null'); ok = !!d && ((d.playlists || []).some(p => (p.tracks || []).length) || (d.downloads || []).length); } catch {}
    if (ok) restoreText(text, true);
  });
}

// ---------- Inicio: racha, fichas, feed, lanzamientos, artistas, top y en directo ----------
let listenHist = ls.get('cm_history', []);
let streak = ls.get('cm_streak', null);
let chipsSt = ls.get('cm_chips', { chips: 0, log: [] });
let rankCfg = ls.get('cm_rank', { name: '', friends: [] });
const homeData = { top: null, artists: null, releases: null, feedArtists: null, at: 0 };
let lastListened = '';
function giveChips(n, reason) {
  if (n > 0 && premiumOn(premium)) n *= 2;   // con premium las fichas valen el doble (3.10: ya no hay premium)
  chipsSt = award(chipsSt, n, reason); ls.set('cm_chips', chipsSt);
  if ($('#view-home').classList.contains('active')) renderStats();
}
function trackListen(t) {
  if (!t || lastListened === t.id) return;
  lastListened = t.id;
  if (t.live) return;
  listenHist = addHistory(listenHist, t); ls.set('cm_history', listenHist);
  if (v26Ready) countStat(t);
  const prevStreak = streakAlive(streak, dayKey());
  const st = touchStreak(streak);
  if (st.changed && v26Ready) { const g = giftReached(prevStreak, st.current); if (g) setTimeout(() => giveGift(g), 400); }
  if (st.changed) { streak = st; ls.set('cm_streak', { current: st.current, best: st.best, last: st.last, total: st.total }); giveChips(10, 'Racha'); if (st.current > 1) toast(`${tr('Racha')}: ${st.current} ${tr('días seguidos')}`); }
  giveChips(1, 'Canción');
}
let kChipFor = '';
$('#micBtn').addEventListener('click', () => setTimeout(() => { if (engine.micOn && current && kChipFor !== current.id) { kChipFor = current.id; giveChips(5, 'Karaoke'); } }, 900));
window.addEventListener('cm-game-end', () => giveChips(3, 'Juego'));
function renderStats() {
  const cur = streakAlive(streak, dayKey());
  $('#streakNum').textContent = cur;
  $('#streakBest').textContent = streak?.best ? `${tr('Récord')}: ${streak.best}` : tr('Escucha hoy para empezar');
  $('#chipsNum').textContent = chipsSt.chips;
  if (v26Ready) renderGiftLine();
  const lv = levelOf(chipsSt.chips);
  $('#chipsLevel').textContent = tr(lv.name) + (lv.next ? ` · ${lv.next - chipsSt.chips} ${tr('para subir')}` : '');
}
function hello() { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'; }
const homeCard = (img, title, sub, attrs) => `<button class="hcard" ${attrs}><img src="${esc(img || 'icons/icon-192.png')}" alt="" loading="lazy" onerror="this.src='icons/icon-192.png'"><b>${esc(title)}</b><span>${esc(sub || '')}</span></button>`;
function renderMonth() {
  const st = monthStats(listenHist);
  $('#monthSummary').textContent = st.plays
    ? `${st.plays} ${tr('reproducciones')}, ${st.songs} ${tr('canciones distintas')}${st.artists[0] ? '. ' + tr('Tu artista del mes') + ': ' + st.artists[0].name : ''}`
    : tr('Todavía no has escuchado nada este mes. Lo que escuches saldrá aquí.');
  monthList = st.top.slice(0, 30).map(e => ({ ...e.track }));
  bindList($('#homeMonth'), monthList, 'search');
  $('#monthPlay').hidden = !monthList.length;
}
let monthList = [];
$('#monthPlay').onclick = () => monthList.length && playQueue(monthList.slice(), 0);
async function renderHome(force) {
  renderProfile();
  renderStats(); renderMonth(); renderFeed(); renderForYou();
  if (v26Ready) { renderIrr(); renderGenres(); renderTops(); }
  if (!liveLoaded) loadLive('pais');
  if (!force && homeData.at && Date.now() - homeData.at < 30 * 60000) return;
  homeData.at = Date.now();
  const net = navigator.onLine !== false;
  const [rel, art, top] = await Promise.allSettled(net ? [featuredReleases(), popularArtists(), topTracks()] : [Promise.reject(), Promise.reject(), Promise.reject()]);
  homeData.releases = rel.value || homeData.releases; homeData.artists = art.value || homeData.artists; homeData.top = top.value || homeData.top;
  const off = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`;
  $('#homeReleases').innerHTML = homeData.releases?.length ? homeData.releases.map((r, i) => homeCard(r.artwork, r.title, r.artist, `data-rel="${i}"`)).join('') : off;
  $('#homeArtists').innerHTML = homeData.artists?.length ? homeData.artists.map((a, i) => homeCard(a.picture, a.name, '#' + a.rank, `data-art="${i}" class="hcard round"`)).join('') : off;
  if (homeData.top?.length) { topShort = homeData.top.slice(0, 10); bindList($('#homeTop'), topShort, 'search'); } else $('#homeTop').innerHTML = off;
  renderFeed(); renderForYou(); renderBell();
}
let topShort = [];
$('#homeReleases').onclick = e => { const b = e.target.closest('[data-rel]'); if (!b) return; const r = homeData.releases[+b.dataset.rel]; openAlbum({ albumId: r.id, album: r.title, artist: r.artist, artwork: r.artwork }).then(() => show('search')); };
$('#homeArtists').onclick = e => { const b = e.target.closest('[data-art]'); if (b) openArtist(homeData.artists[+b.dataset.art]); };
document.querySelector('[data-reload="releases"]').onclick = () => renderHome(true);
$('#topPlay').onclick = () => homeData.top?.length ? playQueue(homeData.top.slice(), 0) : toast('Sin conexión ahora mismo. Vuelve a intentarlo con internet.');
$('#topMore').onclick = () => { if (!homeData.top?.length) return; bindList($('#topAll'), homeData.top, 'search'); $('#topDlg').showModal(); };
let artistList = [], artistNow = null;
async function openArtist(a) {
  artistNow = a; $('#artistName').textContent = a.name; $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Cargando...'))}</p>`; $('#artistDlg').showModal();
  try { artistList = await artistTop(a.id); bindList($('#artistTracks'), artistList, 'search'); }
  catch { $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
}
$('#artistPlay').onclick = () => { if (artistList.length) { $('#artistDlg').close(); playQueue(artistList.slice(), 0); } };
$('#artistRadio').onclick = () => { if (artistNow) { $('#artistDlg').close(); startRadio({ title: '', artist: artistNow.name, artistId: artistNow.id, id: 'artist:' + artistNow.id }); } };
// Feed: novedades de tus artistas, tu racha, el número 1 y lo que escuchabas
async function renderFeed() {
  const items = [];
  const cur = streakAlive(streak, dayKey());
  items.push(cur ? { t: `${cur} ${tr('días seguidos escuchando música')}`, s: tr('No pierdas la racha: escucha algo cada día. No tiene límite.') } : { t: tr('Empieza tu racha hoy'), s: tr('Cada día que escuches música suma un día y 10 fichas.') });
  if (homeData.top?.[0]) items.push({ t: `${tr('Número 1 hoy')}: ${homeData.top[0].title}`, s: homeData.top[0].artist, img: homeData.top[0].artwork, play: 'top' });
  if (homeData.releases?.[0]) items.push({ t: `${tr('Lanzamiento destacado')}: ${homeData.releases[0].title}`, s: homeData.releases[0].artist, img: homeData.releases[0].artwork, rel: 0 });
  const st = monthStats(listenHist);
  if (st.top[0]) items.push({ t: `${tr('Tu canción del mes')}: ${st.top[0].track.title}`, s: `${st.top[0].track.artist} · ${st.top[0].plays} ${tr('veces')}`, img: artOf(st.top[0].track), month: 1 });
  for (const n of homeData.feedArtists || []) items.push({ t: `${tr('Novedad de')} ${n.artist}: ${n.title}`, s: n.date, img: n.artwork, album: n });
  $('#homeFeed').innerHTML = items.map((x, i) => `<div class="feed-item" data-f="${i}">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : '<span class="feed-dot"></span>'}<div><b>${esc(x.t)}</b><span>${esc(x.s || '')}</span></div>${x.play || x.rel !== undefined || x.album || x.month ? `<button class="btn small" data-f="${i}">${esc(tr('Escuchar'))}</button>` : ''}</div>`).join('');
  $('#homeFeed').onclick = e => {
    const b = e.target.closest('button[data-f]'); if (!b) return; const x = items[+b.dataset.f];
    if (x.play) playQueue(homeData.top.slice(), 0);
    else if (x.rel !== undefined) { const r = homeData.releases[x.rel]; openAlbum({ albumId: r.id, album: r.title, artist: r.artist, artwork: r.artwork }).then(() => show('search')); }
    else if (x.album) openAlbum({ albumId: x.album.id, album: x.album.title, artist: x.album.artist, artwork: x.album.artwork }).then(() => show('search'));
    else if (x.month) $('#monthPlay').click();
  };
  // Novedades de tus artistas más escuchados (una vez por sesión)
  const followed = ls.get('cm_follow', []);
  if (!homeData.feedArtists && (st.artists.length || followed.length) && navigator.onLine !== false) {
    homeData.feedArtists = [];
    const names = [...new Set([...followed.map(f => f.name), ...st.artists.slice(0, 3).map(a => a.name)])].slice(0, 6);
    for (const a of names.map(name => ({ name }))) {
      try { const ar = followed.find(f => f.name === a.name) || await findArtist(a.name); if (!ar) continue; const rel = await artistReleases(ar.id, fetch, 1); if (rel[0]) homeData.feedArtists.push({ ...rel[0], artist: ar.name }); } catch {}
    }
    if (homeData.feedArtists.length) renderFeed();
  }
}
// En directo: emisoras de radio de todo el mundo
let liveLoaded = false, liveList = [];
const myCountry = () => ((navigator.language || 'es-ES').split('-')[1] || 'ES').toUpperCase();
async function loadLive(kind, q) {
  liveLoaded = true;
  $('#liveList').innerHTML = `<p class="hint">${esc(tr('Buscando emisoras...'))}</p>`;
  try {
    liveList = await liveStations(q ? { q } : kind === 'pais' ? { country: myCountry() } : { tag: kind });
    if (!liveList.length) { $('#liveList').innerHTML = `<p class="hint">${esc(tr('No hay emisoras con ese nombre.'))}</p>`; return; }
    bindList($('#liveList'), liveList, 'live');
  } catch { liveLoaded = false; $('#liveList').innerHTML = `<p class="hint">${esc(tr('No se pudo cargar la lista de emisoras'))}</p>`; }
}
$('#liveChips').onclick = e => { const c = e.target.closest('[data-live]'); if (!c) return; document.querySelectorAll('#liveChips .chip').forEach(x => x.classList.toggle('on', x === c)); loadLive(c.dataset.live); };
$('#liveForm').onsubmit = e => { e.preventDefault(); const q = $('#liveQ').value.trim(); if (q) loadLive('', q); };
$('#tileLive').onclick = () => { $('#liveSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!liveLoaded) loadLive('pais'); };
$('#tileMonth').onclick = () => $('#monthSec').scrollIntoView({ behavior: 'smooth', block: 'start' });
$('#tileRadio').onclick = () => current && !current.live ? startRadio(current) : toast('Pon una canción y te hago una radio con canciones parecidas');
$('#tileDj').onclick = () => show('dj');
$('#tileRank').onclick = openRank; $('#chipsCard').onclick = openRank;
$('#streakCard').onclick = () => openStreaks();
const oldStreakToast = () => toast(streak?.best ? `${tr('Racha')}: ${streakAlive(streak, dayKey())} · ${tr('Récord')}: ${streak.best} · ${tr('Días con música')}: ${streak.total}` : 'Escucha hoy para empezar');
$('#tileCode').onclick = openCode; $('#bkCode').onclick = openCode;

// ---------- Reproducir a continuación y radio de una canción ----------
function playNext(t) {
  if (!current || !queue.length || qi < 0) { playQueue([t], 0); return; }
  queue = queue.slice();   // la cola es una copia: la lista original no cambia
  queue.splice(qi + 1, 0, { ...t });
  toast('Sonará a continuación');
  if (!$('#nowPlaying').hidden) renderNowPlaying();
}
async function startRadio(t) {
  toast('Preparando la radio...');
  try {
    const list = await songRadio(t);
    if (!list.length) return toast('No encuentro canciones parecidas');
    radioOn = true;
    if (current && current.id === t.id && player.hasSource) { queue = [current, ...list]; qi = 0; toast(`${tr('Radio')}: ${list.length} ${tr('canciones parecidas a continuación')}`); if (!$('#nowPlaying').hidden) renderNowPlaying(); }
    else playQueue(t.title ? [t, ...list] : list, 0);
  } catch (e) { toast(e.message || 'No encuentro canciones parecidas'); }
}
async function extendRadio() {
  radioBusy = true;
  try { const more = await songRadio(current || queue[queue.length - 1]); const have = new Set(queue.map(x => x.id)); const add = more.filter(x => !have.has(x.id)); queue = queue.concat(add); return add.length > 0; }
  catch { return false; } finally { radioBusy = false; }
}
$('#npRadio').onclick = () => current && !current.live ? startRadio(current) : toast('Pon una canción y te hago una radio con canciones parecidas');

// ---------- Pasar las listas a otro móvil con un código o un QR ----------
async function openCode() {
  $('#codeDlg').showModal();
  const code = await encodeLists(playlists);
  $('#codeOut').value = code;
  try {
    if (code.length > 2900 || typeof qrcode !== 'function') throw new Error('grande');
    const q = qrcode(0, 'L'); q.addData(code, 'Byte'); q.make();
    $('#codeQr').innerHTML = q.createSvgTag({ cellSize: 3, margin: 3, scalable: true });
  } catch { $('#codeQr').innerHTML = `<p class="hint">${esc(tr('Tienes tantas canciones que no caben en un QR: usa "Copiar código" o "Enviar código".'))}</p>`; }
}
$('#codeCopy').onclick = async () => { const c = $('#codeOut').value; window.__copiedCode = c; try { await navigator.clipboard.writeText(c); } catch { $('#codeOut').select(); document.execCommand?.('copy'); } toast('Código copiado: pégalo en el otro móvil'); };
$('#codeShare').onclick = async () => {
  const text = $('#codeOut').value, share = window.Capacitor?.Plugins?.Share;
  try {
    if (share && isNative()) await share.share({ title: 'RITMO', text, dialogTitle: tr('Enviar código') });
    else if (navigator.share) await navigator.share({ title: 'RITMO', text });
    else $('#codeCopy').click();
  } catch {}
};
async function applyCode(code) {
  if (!/CM[01][A-Za-z0-9_-]{4}/.test(code) && /https?:\/\//.test(code)) {
    const t = await songFromLink(code);
    if (!t) { toast('Ese enlace no es de una canción que la app conozca'); return null; }
    $('#codeDlg').close(); playQueue([t], 0); return { lists: 0, songs: 1 };
  }
  try {
    const inc = await decodeLists(code);
    const r = mergeLists(playlists, inc, () => 'pl-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    store.save(playlists); renderPlaylists();
    if (inc.length === 1 && inc[0].name === SONG_LIST && inc[0].tracks[0]) { const pl = playlists.find(p => p.name === SONG_LIST); $('#codeDlg').close(); playQueue(pl.tracks.slice(), pl.tracks.findIndex(x => x.title === inc[0].tracks[0].title)); toast(`${tr('Canción añadida a')} "${tr(SONG_LIST)}"`); $('#codeIn').value = ''; return r; }
    toast(`${tr('Listas añadidas')}: ${r.lists} ${tr('nuevas')}, ${r.songs} ${tr('canciones')}`);
    $('#codeIn').value = '';
    return r;
  } catch (e) { toast(/RITMO/.test(e.message) ? e.message : 'Ese código no es de RITMO'); return null; }
}
$('#codeApply').onclick = () => { const c = $('#codeIn').value.trim(); if (!c) return toast('Pega aquí el código CM1...'); applyCode(c); };
$('#codeScan').onclick = async () => {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return toast('Este móvil no lee QR desde la app: abre la cámara del móvil o Google Lens, copia el texto y pégalo aquí');
  const v = $('#codeCam');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    v.srcObject = stream; v.hidden = false; await v.play();
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    const stop = () => { stream.getTracks().forEach(x => x.stop()); v.hidden = true; };
    const t0 = Date.now();
    const loop = async () => {
      if (!$('#codeDlg').open || Date.now() - t0 > 30000) return stop();
      try { const r = await det.detect(v); if (r[0]?.rawValue) { stop(); $('#codeIn').value = r[0].rawValue; return applyCode(r[0].rawValue); } } catch {}
      setTimeout(loop, 400);
    };
    loop();
  } catch { toast('No se pudo abrir la cámara'); }
};

// ---------- Ranking con fichas (con amigos, sin servidor) ----------
function renderRank() {
  $('#rankName').value = rankCfg.name || '';
  const me = { name: rankCfg.name || tr('Yo'), chips: chipsSt.chips };
  $('#rankMyCode').textContent = playerCode(me.name, me.chips);
  $("#rankList").innerHTML = rankTable(me, rankCfg.friends).map(p => `<li class="${p.me ? 'me' : ''}"><span class="pos">${p.pos}</span><b>${esc(p.name)}</b><span>${p.chips} ${esc(tr('fichas'))} · ${esc(tr(levelOf(p.chips).name))}</span>${p.me ? '' : `<button class="btn small" data-del="${esc(p.name)}">${esc(tr('Quitar'))}</button>`}</li>`).join('');
}
function openRank() { renderRank(); $('#rankDlg').showModal(); }
$('#rankName').onchange = e => { rankCfg.name = e.target.value.trim().slice(0, 20); ls.set('cm_rank', rankCfg); renderRank(); };
$('#rankAdd').onclick = () => {
  const p = readPlayerCode($('#rankFriend').value); if (!p) return toast('Ese código de jugador no es válido');
  rankCfg.friends = rankCfg.friends.filter(f => f.name !== p.name).concat(p); ls.set('cm_rank', rankCfg);
  $('#rankFriend').value = ''; renderRank(); toast(`${p.name} ${tr('ya está en tu ranking')}`);
};
$('#rankList').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; rankCfg.friends = rankCfg.friends.filter(f => f.name !== b.dataset.del); ls.set('cm_rank', rankCfg); renderRank(); };
$('#rankShare').onclick = async () => {
  const text = `${tr('Mi código de jugador de RITMO')}: ${$('#rankMyCode').textContent}`; const share = window.Capacitor?.Plugins?.Share; window.__rankShared = text;
  try { if (share && isNative()) await share.share({ title: 'RITMO', text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Código copiado'); } } catch {}
};

// ---------- Sala DJ: pads, ritmo, efectos y luces ----------
let padCtx = null, taps = [];
function renderDj() {
  $('#djSong').textContent = current ? `${current.artist ? current.artist + ' - ' : ''}${current.title}` : tr('Nada sonando');
  $('#djArt').src = current ? artOf(current) : 'icons/icon-192.png';
}
function noiseBuf(ctx, secs) { const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function playPad(name) {
  padCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  const c = padCtx, t = c.currentTime, out = c.createGain(); out.gain.value = 0.8; out.connect(c.destination);
  const env = (g, a, d, peak = 1) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const osc = (type, f0, f1, dur, peak = 1) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, 0.005, dur, peak); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05); };
  const noise = (type, freq, dur, peak = 1, at = 0) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf(c, dur + 0.1); f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(peak, t + at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); s.connect(f).connect(g).connect(out); s.start(t + at); s.stop(t + at + dur + 0.1); return f; };
  if (name === 'bombo') osc('sine', 150, 40, 0.45);
  if (name === 'caja') { noise('highpass', 1200, 0.2, 0.7); osc('triangle', 220, 120, 0.12, 0.5); }
  if (name === 'palmas') { noise('bandpass', 1500, 0.08, 0.8); noise('bandpass', 1500, 0.08, 0.8, 0.02); noise('bandpass', 1500, 0.15, 0.8, 0.045); }
  if (name === 'platillo') noise('highpass', 7000, 0.7, 0.5);
  if (name === 'sirena') { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 900; l.frequency.value = 3; lg.gain.value = 350; l.connect(lg).connect(o.frequency); env(g, 0.02, 1.5, 0.3); o.connect(g).connect(out); o.start(t); l.start(t); o.stop(t + 1.6); l.stop(t + 1.6); }
  if (name === 'laser') osc('square', 1800, 90, 0.35, 0.35);
  if (name === 'subida') { osc('sawtooth', 200, 2000, 2, 0.25); const f = noise('bandpass', 400, 2, 0.4); f.frequency.exponentialRampToValueAtTime(6000, t + 2); }
  if (name === 'scratch') { const f = noise('bandpass', 800, 0.35, 0.9); f.Q.value = 6; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2500, t + 0.12); f.frequency.linearRampToValueAtTime(500, t + 0.25); f.frequency.linearRampToValueAtTime(1800, t + 0.35); }
  window.__lastPad = name;
  $('#djLights').classList.remove('flash'); void $('#djLights').offsetWidth; $('#djLights').classList.add('flash');
}
$('#djPads').onclick = e => { const b = e.target.closest('[data-pad]'); if (b) playPad(b.dataset.pad); };
$('#djTap').onclick = () => {
  const now = performance.now(); taps = taps.filter(x => now - x < 3000).concat(now);
  if (taps.length >= 2) { const gaps = taps.slice(1).map((x, i) => x - taps[i]); const bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)); $('#djBpm').textContent = bpm + ' BPM'; document.documentElement.style.setProperty('--dj-beat', (60 / bpm).toFixed(3) + 's'); }
};
const DJ_FX = { none: null, grave: [9, 5, -6, -12, -12], agudo: [-12, -10, -3, 5, 9], telefono: [-12, -6, 8, -6, -12] };
$('#djFx').onclick = e => {
  const c = e.target.closest('[data-fx]'); if (!c) return;
  document.querySelectorAll('#djFx .chip').forEach(x => x.classList.toggle('on', x === c));
  const g = DJ_FX[c.dataset.fx];
  if (g) { eqState.on = true; eqState.preset = 'dj'; eqState.gains = [...g]; } else { eqState.on = false; eqState.preset = 'plano'; eqState.gains = [0, 0, 0, 0, 0]; }
  applyEQ();
  if (mode === 'yt' && g) toast('Los efectos no funcionan con YouTube; sí con Audius, Deezer, tu música y las descargas.');
};
$('#djDecks').onclick = () => openMixer();
$('#djAuto').onclick = () => { openMixer(); toast('Elige la lista y pulsa Mix automático'); };
$('#djBack').onclick = () => show('home');

// ---------- Letras: en el reproductor, con la pantalla encendida y en la pantalla de bloqueo ----------
let wakeLock = null, keepOnNow = false;
function wantsKeepOn() {
  if ($('#carDlg')?.open || $('#tvDlg')?.open) return true;
  if (!keepOnCfg()) return false;
  return $('#view-karaoke').classList.contains('active') || (!$('#nowPlaying').hidden && npStyle === 'letras');
}
async function updateKeepOn() {
  const on = wantsKeepOn(); if (on === keepOnNow) return; keepOnNow = on;
  window.__keepOn = on;
  const bg = nativeBg();
  if (bg && typeof bg.pantallaEncendida === 'function') { bg.pantallaEncendida({ activa: on }).catch(() => {}); return; }
  try { if (on && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); else { await wakeLock?.release(); wakeLock = null; } } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && keepOnNow && !nativeBg()) { keepOnNow = false; updateKeepOn(); } });
// Cada medio segundo (también con la pantalla apagada) se mira qué línea toca
setInterval(() => {
  if (!lyricLines.length || !current || player.paused || !lockLyr() || lyricsFor !== current.id) return;
  const i = activeLineIndex(lyricLines, lyrNow());
  const line = i >= 0 ? (lyricLines[i].text || '') : '';
  if (line !== lockLine) { lockLine = line; window.__lockLine = line; syncMedia(); }
}, 500);
function tickExtras() {
  tickWave();
  if (!$('#nowPlaying').hidden && npStyle === 'letras' && lyricLines.length && current && lyricsFor === current.id) {
    const i = activeLineIndex(lyricLines, lyrNow());
    if (i !== npLyIdx) {
      npLyIdx = i; const L = j => (lyricLines[j]?.text || '');
      const ps = $('#npLyrics').children; ps[0].textContent = L(i - 1); ps[1].textContent = i >= 0 ? (L(i) || '...') : tr('La letra empieza enseguida'); ps[2].textContent = L(i + 1);
    }
  }
  if ($('#view-dj').classList.contains('active')) {
    let lvl = engine.level() || 0;
    if (lvl < 0.02 && !player.paused) lvl = 0.35 + 0.35 * Math.abs(Math.sin(performance.now() / 230));
    $('#djLights').style.setProperty('--lvl', Math.min(1, lvl).toFixed(2));
  }
}
$('#startView').value = ls.get('cm_startview', 'home');
$('#startView').onchange = e => { ls.set('cm_startview', e.target.value); toast('La app empezará en esa pantalla'); };
$('#keepOn').checked = keepOnCfg(); $('#keepOn').onchange = e => { ls.set('cm_keepon', e.target.checked); updateKeepOn(); };
$('#lockLyr').checked = lockLyr(); $('#lockLyr').onchange = e => { ls.set('cm_locklyr', e.target.checked); if (!e.target.checked) { lockLine = ''; syncMedia(); } else loadLyrics(); };

// ---------- Estilo del reproductor, portada animada y temas predefinidos ----------
let coverAnim = ls.get('cm_coveranim', 'none');
function applyNpStyle() {
  const np = $('#nowPlaying');
  ['clasico', 'grande', 'vinilo', 'letras', 'minimal'].forEach(x => np.classList.toggle('np-style-' + x, x === npStyle));
  $('#npLyrics').hidden = npStyle !== 'letras';
  document.querySelectorAll('#npStyles .chip').forEach(c => c.classList.toggle('on', c.dataset.np === npStyle));
  if (npStyle === 'letras') { npLyIdx = -2; loadLyrics(); }
  $('#tdOpts').hidden = npStyle !== 'vinilo';
  document.documentElement.classList.toggle('td-on', npStyle === 'vinilo');
  if (typeof paintTd === 'function') paintTd();
  updateKeepOn();
}
function applyCoverAnim() {
  const html = document.documentElement;
  ['gira', 'latido', 'ondas', 'flota', 'brillo'].forEach(x => html.classList.toggle('cover-' + x, x === coverAnim));
  document.querySelectorAll('#coverAnim .chip').forEach(c => c.classList.toggle('on', c.dataset.anim === coverAnim));
}
$('#npStyles').onclick = e => { const c = e.target.closest('[data-np]'); if (!c) return; npStyle = c.dataset.np; ls.set('cm_npstyle', npStyle); applyNpStyle(); };
$('#coverAnim').onclick = e => { const c = e.target.closest('[data-anim]'); if (!c) return; coverAnim = c.dataset.anim; ls.set('cm_coveranim', coverAnim); applyCoverAnim(); if (coverAnim !== 'none' && !current) toast('Se verá cuando suene una canción'); };
$('#coverGif').onclick = async () => { if (!current) return toast('Pon una canción primero'); $('#lookDlg').close(); if (await changeArt(current.id)) setCurrentInfo(current); };
// ---------- Tocadiscos: disco que gira con la portada en el centro y brazo que avanza con la canción ----------
let tdPrevStyle = ls.get('cm_td_prev', 'clasico');
const tdCfg = Object.assign({ rpm: 33, crackle: false }, ls.get('cm_td', {}));
function paintTd() {
  const t = current;
  $('#tdLabel').src = t ? artOf(t) : 'icons/icon-192.png';
  document.documentElement.style.setProperty('--td-speed', tdCfg.rpm === 45 ? '1.33s' : '1.8s');
  document.querySelectorAll('#tdOpts [data-rpm]').forEach(c => c.classList.toggle('on', +c.dataset.rpm === tdCfg.rpm));
  $('#tdCrackle').classList.toggle('on', tdCfg.crackle); $('#tdCrackle').setAttribute('aria-pressed', tdCfg.crackle);
  $('#tdBtn').classList.toggle('on', npStyle === 'vinilo'); $('#npTd').classList.toggle('on', npStyle === 'vinilo');
  tdCrackle(npStyle === 'vinilo' && tdCfg.crackle && !player.paused && player.hasSource);
}
function tdArm() {
  if (npStyle !== 'vinilo') return;
  const d = player.duration || 0, c = player.currentTime || 0;
  // Fuera del disco cuando está parado; sobre el disco y avanzando hacia el centro mientras suena
  const ang = player.paused || !player.hasSource ? -4 : 16 + (d ? (c / d) : 0) * 16;
  document.documentElement.style.setProperty('--td-arm', ang.toFixed(2) + 'deg');
}
function setTocadiscos(on) {
  if (on) { if (npStyle !== 'vinilo') { tdPrevStyle = npStyle; ls.set('cm_td_prev', tdPrevStyle); } npStyle = 'vinilo'; }
  else npStyle = tdPrevStyle && tdPrevStyle !== 'vinilo' ? tdPrevStyle : 'clasico';
  ls.set('cm_npstyle', npStyle); applyNpStyle();
  if (on) { if ($('#nowPlaying').hidden) openNowPlaying(); else renderNowPlaying(); if (!player.hasSource) toast('Pon una canción y suena en el tocadiscos'); else if (player.paused) player.play()?.catch?.(() => {}); }
  else if (!$('#nowPlaying').hidden) renderNowPlaying();
}
$('#tdBtn').onclick = () => setTocadiscos(!(npStyle === 'vinilo' && !$('#nowPlaying').hidden));
$('#npTd').onclick = () => setTocadiscos(npStyle !== 'vinilo');
$('#tdExit').onclick = () => setTocadiscos(false);
$('#tdPip').onclick = () => openPip();
$('#tdOpts').addEventListener('click', e => { const c = e.target.closest('[data-rpm]'); if (!c) return; tdCfg.rpm = +c.dataset.rpm; ls.set('cm_td', tdCfg); paintTd(); });
$('#tdCrackle').onclick = () => { tdCfg.crackle = !tdCfg.crackle; ls.set('cm_td', tdCfg); paintTd(); toast(tdCfg.crackle ? 'Sonido de vinilo puesto' : 'Sin sonido de vinilo'); };
// Crujido de vinilo suave, hecho aquí mismo (sin archivos): ruido bajo y chasquidos sueltos
const tdNoise = { ctx: null, src: null, gain: null };
function tdCrackle(on) {
  try {
    if (!on) { if (tdNoise.gain) tdNoise.gain.gain.value = 0; return; }
    if (!tdNoise.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = tdNoise.ctx = new C(), len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.06 + (Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.9 : 0);
      const src = tdNoise.src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
      const g = tdNoise.gain = ctx.createGain(); g.gain.value = 0;
      src.connect(lp).connect(g).connect(ctx.destination); src.start();
    }
    tdNoise.ctx.resume?.(); tdNoise.gain.gain.value = 0.22 * (volPlugin() ? 1 : volLevel);
  } catch {}
}
window.__cmTd = () => ({ on: npStyle === 'vinilo', rpm: tdCfg.rpm, crackle: tdCfg.crackle, playing: !!tdNoise.gain && tdNoise.gain.gain.value > 0 });
$('#npStyle').onclick = () => { openLook(); setTimeout(() => $('#npStyles').scrollIntoView({ block: 'center' }), 60); };
const PRESETS = [
  { id: 'fiesta', name: 'Fiesta', look: { theme: 'vino', bg: 'linear-gradient(160deg,#ff512f,#721a2f)', text: '' }, btn: { style: 'neon', play: '#ff4f8b', acc: '#ffb02e' }, bar: { fillColor: '#ff4f8b', shape: 'brillo' }, anim: 'latido', np: 'grande' },
  { id: 'relax', name: 'Relax', look: { theme: 'oceano', bg: 'linear-gradient(160deg,#0f2027,#203a43,#2c5364)', text: '#7fe7ff' }, btn: { style: 'minimal', play: '#4fa3ff', acc: '#2ed3a0' }, bar: { fillColor: '#4fa3ff', shape: 'redonda' }, anim: 'flota', np: 'clasico' },
  { id: 'retro', name: 'Retro', look: { theme: 'atardecer', bg: 'linear-gradient(160deg,#3a1c71,#d76d77,#ffaf7b)', text: '#fff3d6' }, btn: { style: 'vinilo', play: '#ffb02e', acc: '#ff5a5a' }, bar: { fillColor: '#ffb02e', shape: 'recta' }, anim: 'gira', np: 'vinilo' },
  { id: 'neon', name: 'Neón', look: { theme: 'grafito', bg: '#000000', text: '#b8ffcf' }, btn: { style: 'neon', play: '#2ed3a0', acc: '#7c5cff' }, bar: { fillColor: '', shape: 'arcoiris' }, anim: 'brillo', np: 'minimal' },
  { id: 'karaoke', name: 'Karaoke', look: { theme: 'noche', bg: 'linear-gradient(160deg,#42275a,#734b6d)', text: '#ffe066' }, btn: { style: 'degradado', play: '#ff4f8b', acc: '#ffe066' }, bar: { fillColor: '#ffe066', shape: 'brillo' }, anim: 'ondas', np: 'letras' },
  { id: 'bosque', name: 'Naturaleza', look: { theme: 'bosque', bg: '', text: '#b8ffcf' }, btn: { style: 'clasico', play: '#2ed3a0', acc: '#ffe066' }, bar: { fillColor: '#2ed3a0', shape: 'redonda' }, anim: 'none', np: 'grande' },
];
function renderPresets() {
  $('#lookPresets').innerHTML = PRESETS.map(p => `<button type="button" data-preset="${p.id}" class="${ls.get('cm_preset', '') === p.id ? 'on' : ''}"><i style="background:${esc(p.look.bg || (THEMES[p.look.theme] || THEMES.noche).bg)}"><em style="background:${p.btn.play}"></em></i><span>${esc(tr(p.name))}</span></button>`).join('');
}
function applyPreset(id) {
  const p = PRESETS.find(x => x.id === id); if (!p) return;
  Object.assign(lookCfg, p.look); saveLook();
  Object.assign(pbCfg, p.btn, { auto: 'fijo' }); saveButtons();
  thumbCfg.fillColor = p.bar.fillColor; thumbCfg.shape = p.bar.shape; ls.set('cm_thumb', thumbCfg); applyThumb();
  coverAnim = p.anim; ls.set('cm_coveranim', coverAnim); applyCoverAnim();
  npStyle = p.np; ls.set('cm_npstyle', npStyle); applyNpStyle();
  ls.set('cm_preset', id); renderPresets();
  toast(`${tr('Tema')}: ${tr(p.name)}`);
}
$('#lookPresets').onclick = e => { const b = e.target.closest('[data-preset]'); if (b) applyPreset(b.dataset.preset); };
$('#lookBtn').addEventListener('click', renderPresets); $('#setLook')?.addEventListener('click', renderPresets);
applyNpStyle(); applyCoverAnim();

// ---------- Ir al minuto y segundo exactos ----------
function openSeekDlg() {
  const d = player.duration || 0; if (!d) return toast('Pon una canción primero');
  const c = Math.floor(player.currentTime || 0);
  $('#seekTotal').textContent = fmt(d);
  $('#seekMin').value = Math.floor(c / 60); $('#seekSec').value = c % 60;
  $('#seekDlg').showModal(); setTimeout(() => $('#seekMin').select(), 50);
}
function seekTo(sec) {
  const d = player.duration || 0; if (!d) return;
  player.currentTime = Math.max(0, Math.min(d - 0.5, sec)); syncMedia?.();
  tickNowPlaying();
}
$('#seekForm').onsubmit = e => {
  e.preventDefault();
  const sec = (+$('#seekMin').value || 0) * 60 + Math.min(59, +$('#seekSec').value || 0);
  if (sec >= (player.duration || 0)) return toast(`La canción dura ${fmt(player.duration)}`);
  seekTo(sec); $('#seekDlg').close(); toast('Saltando a ' + fmt(sec));
};
for (const id of ['#npCur', '#npDur', '#npGoTo', '#miniCur', '#miniLeft']) $(id).onclick = openSeekDlg;
$('#npBack10').onclick = () => seekTo((player.currentTime || 0) - 10);
$('#npFwd10').onclick = () => seekTo((player.currentTime || 0) + 10);
$('#npSeek').addEventListener('input', e => e.target.style.setProperty('--pct', e.target.value + '%'));
$('#seek').addEventListener('input', e => e.target.style.setProperty('--pct', e.target.value + '%'));

// ---------- Pantalla apagada: pedir que el ahorro de batería no corte la música ----------
async function checkBattery() {
  const sp = isNative() && window.Capacitor.registerPlugin?.('SegundoPlano');
  if (!sp?.estadoBateria) { $('#batteryCard').hidden = true; return; }
  try { const r = await sp.estadoBateria(); $('#batteryState').textContent = r.libre ? 'Activado: la música sigue con la pantalla apagada.' : 'Tu móvil puede cortar la música al apagar la pantalla para ahorrar batería.'; $('#batteryBtn').hidden = !!r.libre; $('#batteryCard').hidden = false; return r.libre; }
  catch { $('#batteryCard').hidden = true; }
}
$('#batteryBtn').onclick = async () => {
  const sp = window.Capacitor.registerPlugin('SegundoPlano');
  try { await sp.pedirSinAhorroBateria(); } catch (e) { toast(e.message); }
  setTimeout(checkBattery, 4000);
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkBattery(); paintBgCheck(); } });
checkBattery();
// ----- 3.1.1: comprobar lo que necesita el móvil para la ventana flotante y la pantalla bloqueada -----
const spPlugin = () => isNative() && window.Capacitor.registerPlugin?.('SegundoPlano');
async function bgStatus() {
  const sp = spPlugin(); if (!sp) return null;
  let pip = { disponible: false, permitido: false }, bat = { libre: true };
  try { pip = await sp.estadoPip(); } catch {}
  try { bat = await sp.estadoBateria(); } catch {}
  let sp2 = null; try { sp2 = await sp.estadoSegundoPlano?.(); } catch {}
  return { pip, bat, restr: !!sp2?.restringido, extra: sp2 };
}
async function paintBgCheck() {
  const st = await bgStatus(); if (!st) { $('#pipCard') && ($('#pipCard').hidden = true); return st; }
  const pipOk = !st.pip.disponible || st.pip.permitido;
  for (const el of document.querySelectorAll('.pip-state')) el.textContent = !st.pip.disponible ? 'Este móvil no tiene ventana flotante.' : st.pip.permitido ? 'Permitida: al salir de la app mientras suena, se queda en pequeño.' : 'Bloqueada en los ajustes del móvil: por eso no se queda en pequeño.';
  for (const el of document.querySelectorAll('.bat-state')) el.textContent = st.bat.libre ? 'Sin límites: la música sigue con el móvil bloqueado.' : 'Limitada: el móvil puede cortar la música al bloquearlo.';
  for (const b of document.querySelectorAll('.pip-fix')) b.hidden = pipOk;
  for (const b of document.querySelectorAll('.bat-fix')) b.hidden = !!st.bat.libre;
  for (const el of document.querySelectorAll('.bgr-state')) el.textContent = st.restr ? 'Restringida: el móvil para RITMO al bloquearlo. Hay que permitirla.' : 'Permitida.';
  for (const b of document.querySelectorAll('.bgr-fix')) b.hidden = !st.restr;
  for (const b of document.querySelectorAll('.bgr-help')) b.hidden = !st.restr;
  $('#pipCard').hidden = false;
  $('#bgCheckOk').hidden = !(pipOk && st.bat.libre && !st.restr);
  return st;
}
async function openBgCheck(force) {
  const st = await paintBgCheck(); if (!st) return;
  if (force || !(st.pip.permitido || !st.pip.disponible) || !st.bat.libre || st.restr) { if (!$('#bgCheckDlg').open) $('#bgCheckDlg').showModal(); }
}
for (const b of document.querySelectorAll('.pip-fix')) b.onclick = async () => { try { await spPlugin().abrirAjustePip(); toast('Activa "Permitir imagen en imagen" y vuelve a RITMO'); } catch (e) { toast(e.message); } };
for (const b of document.querySelectorAll('.bat-fix')) b.onclick = async () => { try { await spPlugin().pedirSinAhorroBateria(); } catch (e) { toast(e.message); } setTimeout(paintBgCheck, 4000); };
for (const b of document.querySelectorAll('.bgr-fix')) b.onclick = async () => { try { await spPlugin().abrirAjustesApp(); toast('Batería > Sin restricciones, y vuelve a RITMO'); } catch (e) { toast(e.message); } setTimeout(paintBgCheck, 4000); };
$('#bgCheckClose').onclick = () => $('#bgCheckDlg').close();
$('#pipCheckBtn').onclick = () => openBgCheck(true);
async function diagReport() {
  const st = await bgStatus().catch(() => null), x = st?.extra || {};
  const head = [
    'Informe de RITMO ' + (window.__cmVersion || ''), new Date().toString(),
    'Móvil: ' + (x.fabricante || navigator.userAgent), x.android ? 'Android ' + x.android : '',
    st ? `Batería sin límite: ${st.bat.libre ? 'sí' : 'NO'} · Actividad en segundo plano: ${st.restr ? 'RESTRINGIDA' : 'permitida'} · Ahorro de energía: ${x.ahorroEnergia ? 'ACTIVADO' : 'no'} · Notificaciones: ${x.notificaciones === false ? 'NO' : 'sí'} · Servicio de música: ${x.servicio ? 'en marcha' : 'parado'} · Ventana flotante: ${st.pip.permitido ? 'permitida' : 'no'}` : 'Navegador (no es la app de Android)',
    `Patrick: ${wakeWanted() ? 'activado' : 'apagado'} · Modo: ${mode} · ${player.paused ? 'en pausa' : 'sonando'}`,
    '', 'Lo último que ha pasado:'
  ].filter(Boolean);
  return head.concat(diagLog.slice(-120)).join('\n');
}
function paintDiag() { const n = diagLog.length; $('#diagState').textContent = n ? `${n} ${tr('cosas anotadas')} · ${tr('la última')}: ${diagLog[n - 1].slice(6)}` : tr('Todavía no hay nada anotado'); }
$('#diagSend').onclick = async () => {
  const text = await diagReport(); window.__lastDiag = text;
  const saver = nativeSaver();
  try {
    if (saver?.enviarCopia) { await saver.enviarCopia({ texto: text, nombre: 'informe-ritmo.txt', asunto: 'Informe de RITMO', mensaje: text.slice(0, 3000) }); return; }
    if (navigator.share) { try { await navigator.share({ title: 'Informe de RITMO', text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    await navigator.clipboard?.writeText(text); toast('Informe copiado: pégalo en el chat');
  } catch (e) { toast(e?.message || 'No se pudo enviar el informe'); }
};
$('#diagClear').onclick = () => { diagLog = []; localStorage.removeItem('cm_diag'); paintDiag(); toast('Informe borrado'); };
window.__cmVersion = '3.10';
paintDiag();
setInterval(() => { if (!document.hidden && $('#view-settings')?.classList.contains('active')) paintDiag(); }, 3000);
window.__cmDiag = { diag, diagReport, get log() { return diagLog; } };
paintBgCheck();
// La primera vez que suena algo, si el móvil tiene bloqueada la ventana flotante o limita la batería, se dice cómo arreglarlo
// 3.1.2: el aviso sale cada vez que abres la app y pones música mientras el móvil siga limitando la batería
// (antes salía una sola vez y era fácil perderlo). Se puede apagar con "No volver a avisar".
let bgToldThisSession = false;
const bgCheckOnPlay = () => { if (bgToldThisSession || ls.get('cm_bgcheck_never', false)) return; bgToldThisSession = true; setTimeout(() => openBgCheck(false), 1200); };
onAudio('playing', bgCheckOnPlay);
$('#bgCheckNever').onclick = () => { ls.set('cm_bgcheck_never', true); $('#bgCheckDlg').close(); toast('Ya no te aviso. Lo tienes en Ajustes > Ventana flotante'); };
window.__cmBg = { bgStatus, openBgCheck, paintBgCheck };
// La primera vez que suena algo en la app de Android, se recuerda una sola vez este ajuste
onAudio('playing', async () => {
  if (ls.get('cm_battery_asked', false)) return;
  const libre = await checkBattery(); if (libre !== false) return;
  ls.set('cm_battery_asked', true);
  if (confirm('Para que la música siga con la pantalla apagada, Android tiene que dejar a RITMO fuera del ahorro de batería. ¿Lo activo ahora?')) $('#batteryBtn').click();
});

// Controles del apartado Descargadas
$('#dlSearch').oninput = () => renderDownloads();
$('#dlSort').onchange = () => renderDownloads();
$('#dlFilter').onclick = e => { const c = e.target.closest('[data-f]'); if (!c) return; dlFilter = c.dataset.f; $('#dlFilter').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); renderDownloads(); };
$('#dlPlayAll').onclick = () => { const l = dlVisible(); if (l.length) { if (shuffle) setShuffle(false, true); playQueue(l, 0); } };
$('#dlShuffleAll').onclick = () => shuffleList(dlVisible());

// Ventana flotante automática
$('#songNotify').checked = songNotify();
$('#songNotify').onchange = async e => {
  ls.set('cm_songnotify', e.target.checked);
  if (e.target.checked && !nativeBg() && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
  toast(e.target.checked ? 'Te avisaré cuando empiece cada canción' : 'Sin avisos al cambiar de canción');
};
$('#pipAuto').checked = pipAuto();
$('#pipAuto').onchange = e => { ls.set('cm_pipauto', e.target.checked); syncMedia(); toast(e.target.checked ? 'Al salir de la app se abrirá la ventana flotante' : 'Al salir de la app la música seguirá sonando sin ventana'); };

// Dónde guardar los MP3
document.querySelectorAll('input[name=saveWhere]').forEach(r => {
  r.checked = r.value === saveWhere();
  r.onchange = () => { ls.set('cm_savewhere', r.value); toast({ musica: 'Los MP3 se guardarán en Música/CantaMusica', descargas: 'Los MP3 se guardarán en Descargas/CantaMusica', elegir: 'Cada vez podrás elegir la carpeta o la tarjeta SD', app: 'Las descargas se quedarán solo dentro de la app' }[r.value]); };
});

// Solo canciones completas
$('#fullOnly').checked = fullOnly();
$('#fullOnly').onchange = e => {
  ls.set('cm_settings', { ...settings(), fullOnly: e.target.checked });
  toast(e.target.checked ? 'Solo canciones completas: nada de vistas previas de 30 s' : 'También se mostrarán vistas previas de 30 s');
  if ($('#q').value.trim()) $('#searchForm').requestSubmit();
};

// Minijuegos
const bestScores = { get: k => ls.get('cm_best', {})[k] || 0, set: (k, v) => { const b = ls.get('cm_best', {}); b[k] = v; ls.set('cm_best', b); renderBest(); } };
function renderBest() { for (const k of ['guess', 'echo', 'rain', 'pitch', 'beat']) { const v = bestScores.get(k); $('#best-' + k).textContent = v ? `Récord: ${v}` : ''; } }
const games = new Games({
  stage: $('#gameStage'), score: $('#gameScore'), title: $('#gameTitle'), best: bestScores,
  getTracks: async () => {
    const own = [];
    for (const d of downloads) { const b = await audioDB.get(d.id); if (b) own.push({ ...d, blobUrl: URL.createObjectURL(b) }); }
    let chart = []; if (navigator.onLine !== false) { try { chart = await chartTracks(); } catch {} }
    return [...chart, ...own];
  },
  // Los juegos se juegan con tu música sonando de fondo
  musicPlaying: () => !player.paused,
  bassLevel: () => { try { const { v } = specTargets(); return (v[0] + v[1] + v[2] + v[3]) / 4; } catch { return null; } },
});
let gamePaused = false;
$('#gameMenu').onclick = e => {
  const b = e.target.closest('[data-game]'); if (!b) return;
  if (b.dataset.game === 'party') return openParty();
  if (b.dataset.game === 'paint') return openPaint();
  // Solo "Adivina la canción" necesita parar tu música (suenan sus fragmentos); al salir vuelve a sonar
  gamePaused = b.dataset.game === 'guess' && !player.paused;
  if (gamePaused) player.pause();
  $('#gameMenu').hidden = true; $('#gameArea').hidden = false; document.body.classList.add('gaming'); games.start(b.dataset.game);
};
stopGame = () => { games.stop(); document.body.classList.remove('gaming'); $('#gameArea').hidden = true; $('#gameMenu').hidden = false; renderBest(); if (gamePaused) { gamePaused = false; player.play()?.catch?.(() => {}); } };
$('#gameBack').onclick = () => stopGame();
renderBest();

// Guía rápida: dónde está cada cosa
function renderGuide() { $('#guide').hidden = ls.get('cm_guide_seen', false); }
$('#guideClose').onclick = () => { ls.set('cm_guide_seen', true); renderGuide(); };
$('#guideOpen').onclick = () => { ls.set('cm_guide_seen', false); renderGuide(); show('search'); };

// Abre la canción en YouTube, Spotify, Amazon o Apple Music: en el móvil se abre su app con tu sesión
// ---------- Compartir una canción ----------
// Enlace para que la otra persona la escuche: el vídeo de YouTube, la página de la fuente libre o una búsqueda.
function songLink(t) {
  if (t.videoId) return ytUrl(t);
  const id = String(t.id || '');
  if (id.startsWith('ia:')) return 'https://archive.org/details/' + encodeURIComponent(id.slice(3).split('/')[0]);
  if (id.startsWith('ccm:') && t.download) return t.download;
  if (id.startsWith('audius:')) return 'https://audius.co/search/' + encodeURIComponent(`${t.artist || ''} ${t.title || ''}`.trim());
  if (t.local) return '';
  return openInLinks(t)[1].url;
}
async function shareSong(t, withFile) {
  // Canciones comerciales sin vídeo: se comparte el enlace directo de YouTube si se encuentra en unos segundos
  if (!withFile && isProtected(t) && !t.videoId) { try { const v = await Promise.race([ytVideoFor(t), new Promise(r => setTimeout(() => r(null), 6000))]); if (v?.videoId) t = v; } catch {} }
  const name = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  const url = songLink(t);
  const text = tr('Escucha esta canción') + ': ' + name + (url ? '' : ' (RITMO)');
  window.__lastShare = { name, url, withFile: false };
  // Las canciones propias o de descarga libre guardadas en el móvil se pueden enviar como archivo MP3
  if ((withFile || !url) && t.fileExport !== false && !t.videoId) {
    const blob = await audioDB.get(t.id).catch(() => null);
    if (blob) {
      window.__lastShare.withFile = true;
      const cap = window.Capacitor;
      if (isNative() && cap.Plugins?.Filesystem && cap.Plugins?.Share) {
        try {
          const data = (await blobToDataURL(blob)).split(',')[1];
          const { uri } = await cap.Plugins.Filesystem.writeFile({ path: 'compartir/' + mp3Name(t), data, directory: 'CACHE', recursive: true });
          await cap.Plugins.Share.share({ title: name, text, files: [uri], dialogTitle: tr('Compartir') });
          return;
        } catch (e) { if (/cancel/i.test(e?.message || '')) return; }
      }
      const file = new File([blob], mp3Name(t), { type: blob.type || 'audio/mpeg' });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name, text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    }
  }
  const share = window.Capacitor?.Plugins?.Share;
  try {
    if (share && isNative()) { await share.share({ title: name, text, url: url || undefined, dialogTitle: tr('Compartir') }); return; }
    if (navigator.share) { await navigator.share({ title: name, text, url: url || undefined }); return; }
  } catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; }
  const all = url ? `${text} ${url}` : text;
  if (await copyText(all)) toast('Enlace copiado: pégalo donde quieras'); else prompt(tr('Copiar enlace'), all);
}
function openIn(t) {
  $('#openSong').textContent = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
  $('#openLinks').innerHTML = openInLinks(t).map(l => `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join('');
  $('#openDlg').showModal();
}
$('#openNow').onclick = () => { if (current) openIn(current); else toast('Elige una canción'); };

// Editar nombre, artista, álbum e imagen de una canción
let editing = null;
function openEdit(t, after) {
  editing = { t, after, art: undefined, official: null };
  $('#edTitle').value = t.title || ''; $('#edArtist').value = t.artist || ''; $('#edAlbum').value = t.album || '';
  $('#edImg').src = artOf(t);
  $('#editDlg').showModal();
}
$('#edPick').onclick = async () => { const d = await pickImage(); if (d) { editing.art = d; $('#edImg').src = d; } };
$('#edOfficial').onclick = async () => {
  const ed = editing; if (!ed) return; const btn = $('#edOfficial'); btn.disabled = true; btn.textContent = tr('Buscando...');
  let o = null; try { o = await officialInfo(ed.t, fetch, { loose: true }); } catch {}
  btn.disabled = false; btn.textContent = tr('Poner la ficha oficial');
  if (editing !== ed) return;
  if (!o) return toast('No encuentro la ficha oficial de esta canción');
  ed.official = o; $('#edTitle').value = o.title; $('#edArtist').value = o.artist; $('#edAlbum').value = o.album;
  if (o.artwork && !customArt[ed.t.id]) $('#edImg').src = o.artwork;
  toast('Ficha oficial puesta: pulsa Guardar');
};
$('#edReset').onclick = () => { editing.art = null; $('#edImg').src = editing.t.artwork || PLACEHOLDER; };
$('#editDlg').onclose = () => {
  if ($('#editDlg').returnValue !== 'ok' || !editing) return;
  const { t } = editing;
  const patch = { title: $('#edTitle').value.trim() || t.title, artist: $('#edArtist').value.trim(), album: $('#edAlbum').value.trim() };
  if (editing.official) Object.assign(patch, editing.official.artwork && editing.art === undefined ? { artwork: editing.official.artwork } : {});
  if (patch.title !== t.title || patch.artist !== (t.artist || '') || patch.album !== (t.album || '')) patch.edited = !editing.official || patch.title !== editing.official.title || patch.artist !== editing.official.artist;
  // Se aplica en todas las listas donde esté la canción
  for (const list of [...playlists.map(p => p.tracks), downloads, lastResults, queue]) for (const x of list) if (x.id === t.id) Object.assign(x, patch);
  Object.assign(t, patch);
  if (editing.art !== undefined) { if (editing.art) customArt[t.id] = editing.art; else delete customArt[t.id]; try { ls.set('cm_art', customArt); } catch { toast('No queda espacio para más imágenes'); } }
  store.save(playlists); ls.set('cm_downloads', downloads);
  if (current?.id === t.id) setCurrentInfo(t);
  editing.after?.(); toast('Cambios guardados');
};

// Reconocer la canción que suena (tipo Shazam) con AudD
$('#recognizeBtn').onclick = async () => {
  const btn = $('#recognizeBtn');
  if (btn.classList.contains('listening')) return;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return toast('Necesito el micrófono para escuchar la canción'); }
  btn.classList.add('listening'); $('#recStatus').textContent = 'Escuchando... acerca el móvil a la música';
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  const mimeType = types.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined); const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    $('#recStatus').textContent = 'Buscando la canción...';
    try {
      const found = await recognize(new Blob(chunks, { type: rec.mimeType }), settings().audd);
      btn.classList.remove('listening');
      if (!found) { $('#recStatus').textContent = 'No la he reconocido. Prueba otra vez más cerca.'; return; }
      $('#recStatus').textContent = `Es "${found.title}" de ${found.artist}`;
      const more = await searchAll(`${found.artist} ${found.title}`, fetch, srcOpts()).catch(() => []);
      lastResults = [found, ...more];
      bindList($('#results'), lastResults, 'search');
    } catch (e) { btn.classList.remove('listening'); $('#recStatus').textContent = e.message; }
  };
  rec.start(); setTimeout(() => rec.state !== 'inactive' && rec.stop(), 8000);
};

// Diagnóstico: comprueba qué servicios responden desde este dispositivo
$('#diagBtn').onclick = async () => {
  const out = $('#diagOut'); out.innerHTML = '';
  const line = (name, ok, msg) => out.insertAdjacentHTML('beforeend', `<li class="${ok ? 'ok' : 'ko'}"><strong>${ok ? 'Bien' : 'Fallo'}</strong> ${esc(name)}${msg ? ' · ' + esc(msg) : ''}</li>`);
  if (location.protocol === 'file:') line('Abierta como archivo', false, 'Publícala en una web con https para que funcione todo (micrófono, YouTube, instalación)');
  else line('Dirección segura', location.protocol === 'https:' || location.hostname === 'localhost', location.origin);
  const tryIt = async (name, fn) => { try { const r = await fn(); line(name, true, `${r.length} resultados`); } catch (e) { line(name, false, e.message); } };
  await tryIt('Audius (canciones completas)', () => searchAudius('love'));
  await tryIt('Deezer (catálogo y carátulas)', () => searchDeezer('love'));
  await tryIt('Apple (catálogo y carátulas)', () => searchItunes('love'));
  try { const r = await fetch('https://lrclib.net/api/search?q=queen'); line('Letras (LRCLIB)', r.ok); } catch (e) { line('Letras (LRCLIB)', false, e.message); }
  if (!settings().yt) await tryIt('YouTube sin clave (canciones completas)', () => searchYouTubeFree('love'));
  await tryIt('Internet Archive y Free Music Archive (descargas MP3)', () => searchArchive('love'));
  await tryIt('ccMixter (descargas MP3)', () => searchCcMixter('love'));
  line('Conversor a MP3', typeof lamejs !== 'undefined', typeof lamejs !== 'undefined' ? 'listo' : 'no cargado');
  if (settings().yt) await tryIt('YouTube (opcional)', () => searchYouTube('love', settings().yt));
  if (spToken()) await tryIt('Spotify (opcional)', () => searchSpotify('love', spToken()));
  line('Reconocer canciones', true, settings().audd ? 'con tu clave de AudD' : 'modo gratis, unas pocas al día');
};

// ---------- Karaoke ----------
$('#karaokeBtn').onclick = () => current && openKaraChooser(current);
$('#kBack').onclick = () => show('search');

async function loadLyrics() {
  if (!current) return;
  if (lyricsFor === current.id) return;
  lyricsFor = current.id; lyricLines = []; lyricApprox = false; lastActive = -2;
  const box = $('#lyrics');
  paintKaraCover();
  box.innerHTML = '<p class="hint">Buscando la letra...</p>';
  try {
    const mine = ls.get('cm_mylyrics', {})[current.id];
    const l = mine ? (/\[\d+:\d+/.test(mine) ? { syncedLyrics: mine, from: 'tu letra' } : { plainLyrics: mine, from: 'tu letra' }) : await getLyrics(current);
    if (lyricsFor !== current.id) return;
    $('#kLyrFrom').textContent = l?.from ? `Letra: ${l.from}` : '';
    if (l?.syncedLyrics) lyricLines = parseLRC(l.syncedLyrics);
    else if (l?.plainLyrics) {
      // Sin tiempos: se reparte por la canción y se puede ajustar con "Sincronizar"
      const d = player.duration || current.duration || l.duration || 0;
      lyricLines = approxLRC(l.plainLyrics, d); lyricApprox = true;
      if (!lyricLines.length) { box.innerHTML = '<p class="hint">Letra sin tiempos</p>' + l.plainLyrics.split('\n').map(x => `<p>${esc(x)}</p>`).join(''); paintSyncInfo(); return; }
    }
    if (lyricLines.length) { box.innerHTML = '<p class="k-count" id="kCount" hidden><i></i><i></i><i></i></p>' + lyricLines.map((x, i) => `<p data-i="${i}">${esc(x.text) || '&#9834;'}</p>`).join(''); if (ls.get('cm_lyrtr_on', false)) applyLyrTr(true); }
    else box.innerHTML = '<p class="hint">No encontré la letra en LRCLIB ni en lyrics.ovh. Toca "Buscar letra en Google" o "Pegar la letra" para ponerla tú.</p>';
  } catch { box.innerHTML = '<p class="hint">No se pudo cargar la letra. Revisa la conexión.</p>'; }
  paintSyncInfo();
}
// 3.6: traducir la letra a tu idioma, debajo de cada línea
const trLang = () => ls.get('cm_lang', 'es') || 'es';
async function applyLyrTr(quiet) {
  if (!current || !lyricLines.length) { if (!quiet) toast(tr('Primero tiene que salir la letra')); return; }
  const id = current.id, k = lyrKey(current), to = trLang(), all = ls.get('cm_lyrtr', {});
  let r = all[k]?.to === to ? all[k] : null;
  if (!r) {
    $('#kLyrTr').textContent = tr('Traduciendo...');
    try { r = await translateLines(lyricLines.map(x => x.text), to); r.to = to; }
    catch { $('#kLyrTr').textContent = tr('Traducir letra'); if (!quiet) toast(tr('No se pudo traducir ahora. Revisa la conexión.')); return; }
    all[k] = r; const ks = Object.keys(all); if (ks.length > 80) delete all[ks[0]]; try { ls.set('cm_lyrtr', all); } catch {}
  }
  if (!current || current.id !== id) return;
  $('#kLyrTr').textContent = tr('Quitar traducción'); $('#kLyrTr').setAttribute('aria-pressed', 'true');
  if (r.same) { if (!quiet) toast(tr('La letra ya está en tu idioma')); return; }
  document.querySelectorAll('#lyrics p[data-i]').forEach(p => { p.querySelector('.ktr')?.remove(); const t = r.lines[+p.dataset.i]; if (t && t !== lyricLines[+p.dataset.i]?.text) p.insertAdjacentHTML('beforeend', `<small class="ktr">${esc(t)}</small>`); });
}
function removeLyrTr() { document.querySelectorAll('#lyrics .ktr').forEach(x => x.remove()); $('#kLyrTr').textContent = tr('Traducir letra'); $('#kLyrTr').setAttribute('aria-pressed', 'false'); }
$('#kLyrTr').onclick = () => { const on = !ls.get('cm_lyrtr_on', false); ls.set('cm_lyrtr_on', on); if (on) applyLyrTr(false); else removeLyrTr(); };
// Buscar la letra fuera y pegarla: se guarda solo para esta canción
$('#kLyrWeb').onclick = () => { if (!current) return; const q = encodeURIComponent(`${current.artist} ${lyricsTitle(current.title)} letra`); window.open(`https://www.google.com/search?q=${q}`, '_blank'); };
$('#kLyrPaste').onclick = () => { if (!current) return toast('Pon una canción primero'); $('#lyrPasteTxt').value = ls.get('cm_mylyrics', {})[current.id] || ''; $('#lyrPasteDlg').showModal(); };
$('#lyrPasteForm').onsubmit = e => {
  e.preventDefault(); const all = ls.get('cm_mylyrics', {}); const t = $('#lyrPasteTxt').value.trim();
  if (t) all[current.id] = t.slice(0, 20000); else delete all[current.id];
  ls.set('cm_mylyrics', all); $('#lyrPasteDlg').close(); lyricsFor = null; loadLyrics(); toast(t ? 'Letra guardada para esta canción' : 'Letra quitada');
};
$('#lyrPasteCancel').onclick = () => $('#lyrPasteDlg').close();
// ----- Letra al compás: ajuste por canción (se guarda) y modo "Sincronizar" tocando la línea que se canta -----
let lyrOffs = null;
const lyrOff = () => { lyrOffs ||= ls.get('cm_lyroff', {}); return (current && lyrOffs[current.id]) || 0; };
// Momento de la letra: la posición de la canción corregida con el ajuste
function lyrNow() { return (player.currentTime || 0) + 0.15 + lyrOff(); }
function setLyrOff(v) {
  if (!current) return;
  lyrOff(); v = Math.round(Math.max(-30, Math.min(30, v)) * 100) / 100;
  if (v) lyrOffs[current.id] = v; else delete lyrOffs[current.id];
  ls.set('cm_lyroff', lyrOffs); lastActive = -2; paintSyncInfo();
}
function paintSyncInfo() {
  const o = lyrOff();
  $('#kOffTxt').textContent = (o > 0 ? '+' : o < 0 ? '\u2212' : '') + Math.abs(o).toFixed(1).replace('.', ',') + ' s';
  $('#kSyncNote').textContent = kSyncMode ? 'Toca cada línea justo cuando la cantante o el cantante la empiece.' : lyricApprox ? 'Esta letra no traía tiempos: va repartida por la canción. Pulsa "Sincronizar" y toca la línea que suena para cuadrarla.' : o ? 'Ajuste guardado para esta canción.' : 'Si la letra va antes o después que la voz, ajústala aquí.';
  $('#kSync').classList.toggle('on', kSyncMode); $('#kSync').setAttribute('aria-pressed', kSyncMode);
}
function paintKaraCover() {
  const art = current ? artOf(current) : '';
  $('#view-karaoke').style.setProperty('--kcover', art ? `url("${art.replace(/"/g, '%22')}")` : 'none');
}
$('#kEarlier').onclick = () => setLyrOff(lyrOff() + 0.5);
$('#kLater').onclick = () => setLyrOff(lyrOff() - 0.5);
$('#kOffReset').onclick = () => { setLyrOff(0); toast('Letra sin ajuste'); };
$('#kSync').onclick = () => { kSyncMode = !kSyncMode; paintSyncInfo(); if (kSyncMode) { toast('Toca la línea que se está cantando ahora'); if (player.paused && player.hasSource) player.play()?.catch?.(() => {}); } };
// Tocar una línea: en modo Sincronizar cuadra la letra con ese momento; si no, salta a esa parte de la canción
$('#lyrics').onclick = e => {
  const p = e.target.closest('p[data-i]'); if (!p || !lyricLines[p.dataset.i]) return;
  const ln = lyricLines[p.dataset.i];
  if (kSyncMode) { setLyrOff(ln.time - ((player.currentTime || 0) + 0.15) + 0.05); toast('Letra cuadrada en esa línea'); return; }
  player.currentTime = Math.max(0, ln.time - lyrOff());
};

function tick() {
  if (shouldCrossfade()) startCrossfade();
  if (Date.now() - lastSync > 15000 && current && !player.paused) syncMedia();
  tickNowPlaying();
  tickExtras();
  if (player.duration && !seekDrag.mini) $('#seek').value = (player.currentTime / player.duration) * 100;
  { const d = player.duration || 0, c = player.currentTime || 0; $('#miniCur').textContent = fmt(c); $('#miniLeft').textContent = '−' + fmt(d ? d - c : 0); $('#seek').style.setProperty('--pct', (d ? (c / d) * 100 : 0) + '%'); }
  const lvl = engine.level();
  $('#vu').value = lvl;
  if (lyricLines.length) {
    const lt = lyrNow();
    const i = activeLineIndex(lyricLines, lt);
    const lyricActive = i >= 0 && !!lyricLines[i].text && !player.paused;
    if (engine.micOn) {
      const v = scorer.sample(lvl, lyricActive); $('#kScore').textContent = scorer.value + ' %';
      if (lyricActive && i === lineAcc.i) { lineAcc.n++; if (v) lineAcc.v++; }
    }
    const ps = $('#lyrics').querySelectorAll('p[data-i]');
    if (i !== lastActive) {
      judgeLine(ps);
      lineAcc = { i, n: 0, v: 0, t0: lt };
      lastActive = i;
      ps.forEach((p, j) => { p.classList.toggle('on', j === i); p.classList.toggle('past', j < i); p.classList.toggle('next', j === i + 1); });
      const on = ps[i] || ps[0];
      if (on) $('#lyrics').scrollTop = on.offsetTop - $('#lyrics').clientHeight / 2 + on.clientHeight / 2;
    }
    // La línea que se canta se va rellenando de color, como en un karaoke de verdad
    if (ps[i]) ps[i].style.setProperty('--p', (lineProgress(lyricLines, i, lt) * 100).toFixed(1) + '%');
    // Cuenta atrás antes de la primera línea
    const cnt = $('#kCount');
    if (cnt) { const first = lyricLines.find(l => l.text); const left = first ? first.time - lt : -1; cnt.hidden = !(left > 0 && left < 4.5); if (!cnt.hidden) cnt.dataset.n = Math.ceil(left / 1.5); }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// Enciende el micro del karaoke. Antes suelta el micro que usa la escucha de "Patrick",
// porque en Android solo una cosa puede usar el micrófono a la vez y el karaoke se quedaba sin voz.
async function startKaraMic() {
  if (engine.micOn) return true;
  try { if (wake.on && !wake.paused) { wakePause(true); await new Promise(r => setTimeout(r, 400)); } } catch {}
  try {
    await engine.startMic();
  } catch (err) {
    wakeResume();
    const m = err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
      ? 'Sin permiso del micrófono. Dáselo en Ajustes del móvil > Apps > RITMO > Permisos > Micrófono.'
      : err?.name === 'NotReadableError' ? 'Otra app está usando el micrófono. Ciérrala y vuelve a intentarlo.'
      : 'No encuentro ningún micrófono en este aparato.';
    toast(m); $('#kMicState').textContent = m; return false;
  }
  engine.attachSong();
  engine.setMonitor(+$('#monitor').value);
  $('#micBtn').setAttribute('aria-pressed', 'true'); $('#recBtn').disabled = false;
  $('#kMicState').textContent = 'Micrófono encendido: canta y verás moverse la barra.';
  scorer.reset();
  // Comprobación a los 3 segundos: si no llega nada de sonido, se avisa
  clearTimeout(micCheck);
  micCheck = setTimeout(() => {
    if (!engine.micOn) return;
    if (engine.micSilent || scorer.peak < 0.004) { const m = 'No me llega tu voz. Acerca el móvil, quita el silencio del micro o cierra otras apps que lo usen.'; toast(m); $('#kMicState').textContent = m; }
  }, 3000);
  return true;
}
let micCheck = 0;
function wakeResume() { try { if (wake.on && wake.paused && !engine.micOn) wakePause(false); } catch {} }
function stopKaraMic() { engine.stopMic(); $('#micBtn').setAttribute('aria-pressed', 'false'); $('#recBtn').disabled = true; $('#kMicState').textContent = ''; setTimeout(wakeResume, 300); }
$('#micBtn').onclick = async () => {
  if (engine.micOn) { await finishRecording(); stopKaraMic(); toast('Micrófono apagado'); return; }
  if (await startKaraMic()) {
    toast('Micrófono activo. Usa auriculares para oírte sin acoples.');
    if (current && player.paused) player.play().catch?.(() => {});
  }
};
// Juzga la línea que acaba de terminar: si no has cantado, sale una X roja
let lineAcc = { i: -1, n: 0, v: 0, t0: 0 };
function judgeLine(ps) {
  const a = lineAcc; if (!engine.micOn || a.i < 0 || !lyricLines[a.i]?.text || player.paused) return;
  const secs = (lyricLines[a.i + 1]?.time ?? a.t0 + 3) - lyricLines[a.i].time;
  const r = lineVerdict(a.n, a.v, secs); if (!r) return;
  ps[a.i]?.classList.add(r === 'ok' ? 'hit' : 'fail');
  if (battle?.mode === 'relevo') { if (r === 'ok') { battle.hit(); paintRelay(); } else relayFail(); }
  else if (r === 'fail') showFailX(battle ? `${battle.current?.name || ''}: línea fallada` : 'Línea fallada');
}
function showFailX(text) {
  const x = $('#kFail'); $('#kFailTxt').textContent = text || ''; x.hidden = false;
  x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop');
  clearTimeout(showFailX.t); showFailX.t = setTimeout(() => { x.hidden = true; }, battle?.mode === 'relevo' ? 60000 : 1300);
  navigator.vibrate?.(180);
}
window.__cmSeek = seekDrag;
window.__cmKara = { judgeLine, showFailX, startKaraMic, setScore(v) { testScore = v; }, get lineAcc() { return lineAcc; }, set lineAcc(v) { lineAcc = v; } };
$('#monitor').oninput = e => engine.setMonitor(+e.target.value);
$('#vocalCut').onchange = e => {
  engine.ensureCtx(); engine.attachSong();
  if (!engine.setVocalReduce(e.target.checked)) { e.target.checked = false; toast('Esta fuente no permite bajar la voz'); }
};
$('#recBtn').onclick = async () => {
  if (engine.recorder && engine.recorder.state === 'recording') return finishRecording();
  if (engine.startRecording()) {
    $('#recBtn').textContent = 'Parar y guardar'; scorer.reset();
    if (current) { player.currentTime = 0; player.play(); }
    toast('Grabando tu actuación');
  } else toast('Este navegador no permite grabar');
};
async function finishRecording() {
  const blob = await engine.stopRecording();
  $('#recBtn').textContent = 'Grabar actuación';
  if (!blob || !blob.size) return;
  const id = 'rec:' + Date.now();
  await audioDB.put(id, blob);
  recordings.unshift({ id, title: current ? `${current.artist} - ${current.title}` : 'Actuación', date: Date.now(), score: scorer.value });
  ls.set('cm_recordings', recordings);
  toast(`Grabación guardada. Puntuación: ${scorer.value} %`);
}

// ---------- Combates ----------
let battle = null;
async function ensureMic() {
  if (engine.micOn) return true;
  return startKaraMic();
}
function openBattleDlg() {
  if (!current || current.missing) return toast('Elige primero una canción que suene');
  $('#bSong').textContent = `${current.artist} - ${current.title}`;
  $('#battleDlg').showModal();
}
$('#battleBtn').onclick = openBattleDlg;
$('#bAddPlayer').onclick = () => {
  const n = $('#bPlayers').querySelectorAll('input').length;
  if (n >= 6) return;
  $('#bPlayers').insertAdjacentHTML('beforeend', `<input placeholder="Jugador ${n + 1}" aria-label="Jugador ${n + 1}">`);
};
$('#bStart').onclick = async e => {
  e.preventDefault();
  const names = [...$('#bPlayers').querySelectorAll('input')].map((x, i) => x.value.trim() || `Jugador ${i + 1}`);
  $('#battleDlg').close();
  tourSolo = null;
  if ($('#bModeTour').checked) return startTour();
  const relay = $('#bModeRelay').checked;
  startBattle(relay ? new RelayBattle(current, names, +$('#bLives').value || 3) : new Battle(current, names, pendingChallenge?.results || []));
  pendingChallenge = null;
};
async function startBattle(b) {
  battle = b; $('#battleResult').hidden = true;
  if (!(await ensureMic())) { battle = null; return; }
  startTurn();
}
// ----- Relevo: cada uno canta hasta que falla -----
function paintRelay() {
  if (battle?.mode !== 'relevo') return;
  const c = battle.current;
  $('#bTurn').textContent = `Canta ${c.name} · ${c.score} líneas · fallos ${c.fails} de ${battle.lives}`;
  $('#bRelay').innerHTML = battle.players.map(p => `<span class="relay-p${p === c ? ' on' : ''}${p.fails >= battle.lives ? ' out' : ''}">${esc(p.name)} <b>${p.score}</b>${'<i class="x">X</i>'.repeat(p.fails)}</span>`).join('');
}
function relayFail() {
  const who = battle.current.name;
  const next = battle.fail();
  player.pause();
  if (!next) { showFailX(`${who} ha fallado`); return showResults(); }
  showFailX(`¡${who} ha fallado! Le toca a ${next.name}`);
  $('#bEnd').hidden = true; $('#bNext').hidden = false; $('#bNext').textContent = `Sigue ${next.name}`;
  relayResumeAt = player.currentTime || 0;
  paintRelay();
}
let relayResumeAt = 0;
function startTurn() {
  $('#battleBar').hidden = false;
  if (battle.mode === 'torneo') return tourStartTurn();
  if (battle.mode === 'relevo') {
    $('#bRelay').hidden = false; $('#bEnd').hidden = false; $('#bEnd').textContent = 'Terminar'; $('#kFail').hidden = true;
    paintRelay(); lastActive = -1; lineAcc = { i: -1, n: 0, v: 0, t0: 0 };
    if (!relayResumeAt) { scorer.reset(); player.currentTime = 0; }
    player.play(); return;
  }
  $('#bRelay').hidden = true; $('#bEnd').textContent = 'Terminar turno';
  const rivals = battle.previous.length ? ` · a batir: ${Math.max(...battle.previous.map(r => r.score))} %` : '';
  $('#bTurn').textContent = `Turno de ${battle.current.name} (${battle.turn + 1} de ${battle.players.length})${rivals}`;
  scorer.reset(); $('#kScore').textContent = '0 %';
  player.currentTime = 0; player.play();
}
function endTurn() {
  if (!battle) return;
  if (battle.mode === 'relevo') { battle.end(); player.pause(); relayResumeAt = 0; return showResults(); }
  if (battle.mode === 'torneo') return tourEndTurn();
  battle.record(scorer.value);
  player.pause();
  if (!battle.finished) { toast(`Puntuación: ${battle.players[battle.turn - 1].score} %. Pasa el móvil a ${battle.current.name}`); $('#bTurn').textContent = `Preparado: ${battle.current.name}`; $('#bNext').hidden = false; return; }
  showResults();
}
$('#bEnd').onclick = endTurn;
$('#bNext').onclick = () => { $('#bNext').hidden = true; $('#kFail').hidden = true; startTurn(); };
$('#bQuit').onclick = () => { battle = null; $('#battleBar').hidden = true; $('#battleResult').hidden = true; player.pause(); };
function showResults() {
  $('#battleBar').hidden = true; $('#bTourCode').hidden = !tourSolo;
  if (OL.playing && battle?.all?.[0]) olSendScore(battle.all[0].score);
  if (battle.mode === 'torneo') return tourResults();
  if (tourSolo) $('#bShare').hidden = true;
  const r = battle.all; const relay = battle.mode === 'relevo'; relayResumeAt = 0;
  $('#bRanking').innerHTML = r.map((p, i) => `<li class="${i === 0 ? 'win' : ''}"><span>${i + 1}. ${esc(p.name)}</span><strong>${relay ? `${p.score} líneas · ${p.fails} X` : p.score + ' %'}</strong></li>`).join('');
  $('#bShare').hidden = relay || !!tourSolo;
  $('#bWinner').textContent = r.length > 1 && r[0].score === r[1].score ? 'Empate' : `Gana ${r[0].name}`;
  $('#battleResult').hidden = false;
}
$('#bShare').onclick = async () => {
  const url = challengeLink(location.origin + location.pathname, { song: battle.song, results: battle.all });
  const text = `Te reto a cantar "${battle.song.title}" en RITMO. Mi puntuación: ${battle.all[0].score} %`;
  if (navigator.share) { try { await navigator.share({ title: 'Reto de karaoke', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('Enlace del reto copiado'); }
  catch { prompt('Copia este enlace y envíaselo a tu amigo', url); }
  $('#bLink').value = url;
};
// Al abrir un enlace de reto
let pendingChallenge = null;
function checkChallenge() {
  if (checkTourLink()) return;
  const m = location.hash.match(/#reto=([\w-]+)/); if (!m) return;
  const c = decodeChallenge(m[1]); history.replaceState(null, '', location.pathname);
  if (!c) return toast('El enlace del reto no es válido');
  pendingChallenge = c;
  const best = Math.max(...c.results.map(r => r.score));
  const who = c.results.find(r => r.score === best)?.name || 'Un amigo';
  $('#chText').textContent = `${who} te reta a cantar "${c.song.title}" de ${c.song.artist}. Su puntuación: ${best} %.`;
  $('#challengeBanner').hidden = false;
}
$('#chAccept').onclick = async () => {
  $('#challengeBanner').hidden = true;
  const song = pendingChallenge.song;
  if (song.stream || song.videoId) await playQueue([song], 0).then(() => player.pause());
  else { const m = await matchTrack(song, fetch, srcOpts()); if (m) { await playQueue([m], 0); player.pause(); } else return toast('No encuentro esa canción'); }
  show('karaoke'); openBattleDlg();
};
$('#chDismiss').onclick = () => { $('#challengeBanner').hidden = true; pendingChallenge = null; };


// =====================================================================
// 3.5: torneo de karaoke por equipos, hasta 8 contra 8, con eliminación
// =====================================================================
const TEAM_SIZE = 8;
function fillTeams() {
  for (const [list, team] of [['#bTeamAList', 'A'], ['#bTeamBList', 'B']]) {
    const box = $(list); if (box.children.length) continue;
    box.innerHTML = Array.from({ length: TEAM_SIZE }, (_, i) => `<input maxlength="24" placeholder="${team === 'A' ? 'Rojo' : 'Azul'} ${i + 1}" aria-label="Equipo ${team}, jugador ${i + 1}">`).join('');
  }
}
function battleModeUI() {
  const tour = $('#bModeTour').checked;
  $('#bTour').hidden = !tour; $('#bPlayers').hidden = tour; $('#bAddRow').hidden = tour;
  if (tour) fillTeams();
}
for (const id of ['#bModeTurns', '#bModeRelay', '#bModeTour']) $(id).addEventListener('change', battleModeUI);
function teamNames(list) {
  const inputs = [...$(list).querySelectorAll('input')];
  const typed = inputs.map(x => x.value.trim()).filter(Boolean);
  return typed.length ? typed : inputs.map(x => x.placeholder);   // si no escribes nada, juegan los 8 con nombre de ejemplo
}
let tourSolo = null, testScore = null;   // jugador que canta su turno en su propio móvil
function startTour() {
  const a = teamNames('#bTeamAList'), b = teamNames('#bTeamBList');
  if (a.length < 2 || b.length < 2) { $('#battleDlg').showModal(); return toast(tr('Hace falta un mínimo de 2 personas por equipo')); }
  const t = new Tournament(current, a, b, { win: $('#bTourWin').value, remote: $('#bTourWhere').value === 'cada', names: [$('#bTeamA').value.trim() || 'Equipo Rojo', $('#bTeamB').value.trim() || 'Equipo Azul'] });
  battle = t; tourSolo = null; pendingChallenge = null; $('#battleResult').hidden = true;
  window.__tourLast = t;
  if (t.remote) return openTourDlg();
  openTourDlg(`${tr('Empieza el torneo')}: ${t.teamNames[0]} ${tr('contra')} ${t.teamNames[1]}. ${tr('Canta primero')} ${t.current.name}.`);
}
function tourBoard(t) {
  return [0, 1].map(team => `<div class="tour-team t${team}"><h4>${esc(t.teamNames[team])} <span>${t.players.filter(p => p.team === team).reduce((s, p) => s + p.total, 0)} pts</span></h4><ul>${t.players.filter(p => p.team === team).map(p => `<li class="${p.out ? 'out' : ''}${p === t.current && !t.done ? ' on' : ''}"><span>${esc(p.name)}</span><b>${p.out ? `${tr('fuera')} R${p.out}` : p.score != null ? p.score + ' %' : '-'}</b></li>`).join('')}</ul></div>`).join('');
}
function openTourDlg(msg) {
  const t = battle; if (!t || t.mode !== 'torneo') return;
  $('#tourTitle').textContent = `${tr('Torneo')} · ${t.done ? tr('Terminado') : tr(t.roundName)}`;
  const left = `${t.alive(0).length} ${tr('contra')} ${t.alive(1).length}`;
  $('#tourInfo').textContent = msg || (t.done ? '' : `${tr(t.roundName)}: ${left}. ${t.round < 4 ? tr('Al acabar la ronda caen los 2 que menos puntos saquen de cada equipo.') : tr('Final: los que quedan cantan una vez más.')}`);
  $('#tourTeams').innerHTML = tourBoard(t);
  $('#tourRemote').hidden = !t.remote || t.done; $('#tourLocalRow').hidden = t.remote && !t.done;
  $('#tourGo').textContent = t.done ? tr('Ver el resultado') : `${tr('Le toca a')} ${t.current.name}`;
  if (t.remote && !t.done) paintTourRows();
  if (!$('#tourDlg').open) $('#tourDlg').showModal();
}
function tourLink(t, p) { return `${location.origin}${location.pathname}#torneo=${encodeTourTurn({ song: t.song, id: t.id, round: t.round, name: p.name })}`; }
function paintTourRows() {
  const t = battle;
  $('#tourRows').innerHTML = t.order.map((p, i) => `<div class="tour-row t${p.team}"><span class="tour-name">${esc(p.name)}</span><button type="button" class="btn small" data-tsend="${i}">${tr('Mandar canción')}</button><input data-tcode="${i}" inputmode="text" placeholder="RT-... o 0-100" aria-label="${tr('Código o puntuación de')} ${esc(p.name)}" value="${p.score != null ? p.score : ''}"></div>`).join('');
}
$('#tourRows').addEventListener('click', async e => {
  const b = e.target.closest('[data-tsend]'); if (!b) return;
  const t = battle, p = t.order[+b.dataset.tsend], url = tourLink(t, p);
  const text = `${p.name}, ${tr('te toca cantar')} "${t.song.title}" ${tr('en el torneo de RITMO')} (${tr(t.roundName)}). ${tr('Cuando acabes, mándame el código que te salga.')}`;
  if (navigator.share) { try { await navigator.share({ title: tr('Torneo de karaoke'), text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(tr('Enlace copiado: mándaselo')); } catch { prompt(tr('Copia este enlace y mándaselo'), url); }
});
function readTourValue(v, t, p) {
  v = String(v || '').trim(); if (!v) return null;
  if (/^\d{1,3}$/.test(v)) return Math.min(100, +v);
  const c = decodeTourScore(v);
  if (!c) { toast(tr('Ese código no es válido')); return null; }
  if (c.id !== t.id || c.round !== t.round) { toast(`${tr('El código de')} ${c.name} ${tr('es de otra ronda o de otro torneo')}`); return null; }
  return c.score;
}
$('#tourRoundDone').onclick = () => {
  const t = battle; const vals = [];
  for (const [i, p] of t.order.entries()) {
    const v = readTourValue($(`[data-tcode="${i}"]`).value, t, p);
    if (v == null) { $(`[data-tcode="${i}"]`).focus(); return toast(`${tr('Falta la puntuación de')} ${p.name}`); }
    vals.push(v);
  }
  for (const v of vals) t.record(v);
  afterTourRound();
};
function afterTourRound() {
  const t = battle;
  if (t.done) { openTourDlg(); return; }
  const out = t.lastOut.map(p => p.name).join(', ');
  openTourDlg(out ? `${tr('Quedan eliminados')}: ${out}. ${tr('Ahora')}: ${tr(t.roundName)}.` : '');
}
$('#tourGo').onclick = async () => {
  $('#tourDlg').close();
  if (battle?.done) return showResults();
  if (!(await ensureMic())) return;
  tourStartTurn();
};
$('#tourQuit').onclick = () => { $('#tourDlg').close(); battle = null; $('#battleBar').hidden = true; player.pause(); };
function tourStartTurn() {
  const t = battle; $('#battleBar').hidden = false; $('#bRelay').hidden = true; $('#bEnd').textContent = tr('Terminar turno');
  $('#bTurn').textContent = `${tr(t.roundName)} · ${t.teamNames[t.current.team]}: ${tr('canta')} ${t.current.name} (${t.pos + 1} ${tr('de')} ${t.order.length})`;
  scorer.reset(); $('#kScore').textContent = '0 %'; player.currentTime = 0; player.play();
}
function tourEndTurn() {
  const t = battle, p = t.current, round = t.round;
  t.record(testScore ?? scorer.value); testScore = null; player.pause(); $('#battleBar').hidden = true;
  if (t.done || t.round !== round) return afterTourRound();
  openTourDlg(`${p.name}: ${p.score} %. ${tr('Pasa el móvil a')} ${t.current.name}.`);
}
function tourResults() {
  const t = battle, w = t.winner;
  $('#bRanking').innerHTML = t.all.map((p, i) => `<li class="${(w.kind === 'equipo' ? p.team === w.team : p.name === w.name) && !p.out ? 'win' : ''}"><span>${i + 1}. ${esc(p.name)} <small>${esc(t.teamNames[p.team])}</small></span><strong>${p.out ? `${tr('ronda')} ${p.out}` : `${tr('final')} ${p.score} %`}</strong></li>`).join('');
  $('#bShare').hidden = true;
  const tf = t.teamFinal;
  $('#bWinner').textContent = w.tie ? tr('Empate') : w.kind === 'equipo' ? `${tr('Gana')} ${w.name} (${tf[w.team]} ${tr('contra')} ${tf[1 - w.team]})` : `${tr('Gana')} ${w.name} (${t.teamNames[w.team]})`;
  $('#battleResult').hidden = false; show('karaoke');
}
// Jugador que recibe el enlace: canta en su móvil y devuelve un código
function checkTourLink() {
  const m = location.hash.match(/#torneo=([\w-]+)/); if (!m) return false;
  const c = decodeTourTurn(m[1]); history.replaceState(null, '', location.pathname);
  if (!c) { toast(tr('El enlace del torneo no es válido')); return true; }
  tourSolo = c;
  $('#chText').textContent = `${tr('Te toca cantar')} "${c.song.title}"${c.song.artist ? ` ${tr('de')} ${c.song.artist}` : ''} ${tr('en el torneo')} (${c.round >= 4 ? tr('Final') : `${tr('Ronda')} ${c.round}`}). ${tr('Juegas como')} ${c.name}.`;
  pendingChallenge = { song: c.song, results: [], tour: true };
  $('#challengeBanner').hidden = false;
  return true;
}
const _chAccept = $('#chAccept').onclick;
$('#chAccept').onclick = async () => {
  if (!tourSolo) return _chAccept();
  $('#challengeBanner').hidden = true;
  const song = tourSolo.song;
  if (song.stream || song.videoId) await playQueue([song], 0).then(() => player.pause());
  else { const m = await matchTrack(song, fetch, srcOpts()); if (m) { await playQueue([m], 0); player.pause(); } else return toast(tr('No encuentro esa canción')); }
  show('karaoke'); pendingChallenge = null;
  startBattle(new Battle(current, [tourSolo.name]));
};
$('#bTourCode').onclick = async () => {
  if (!tourSolo || !battle?.all?.[0]) return;
  const code = encodeTourScore({ id: tourSolo.id, round: tourSolo.round, name: tourSolo.name, score: battle.all[0].score });
  $('#bLink').value = code;
  const text = `${tr('Mi código del torneo')}: ${code}`;
  if (navigator.share) { try { await navigator.share({ title: tr('Torneo de karaoke'), text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(code); toast(tr('Código copiado: mándaselo al organizador')); } catch { prompt(tr('Copia este código'), code); }
};
window.__cmTour = { get t() { return battle?.mode === 'torneo' ? battle : null; }, get solo() { return tourSolo; }, enc: encodeTourScore, link: (i) => tourLink(battle, battle.order[i]) };


// =====================================================================
// 3.7: ideas de la versión hecha con Muse, funcionando de verdad
// =====================================================================
// ----- Solo estribillos: 30 segundos de cada canción, empezando por el estribillo -----
let chorusQ = null, chorusAt = -1, chorusFor = null, chorusStarting = false;
const CHORUS_SECS = 30;
function startChorus(list) {
  const i = (list || []).findIndex(t => !t.missing); if (i < 0) return toast(tr('No hay canciones para escuchar'));
  if (shuffle) setShuffle(false, true);
  chorusQ = list; chorusFor = null; chorusAt = -1; chorusStarting = true; playQueue(list, i); chorusStarting = false;
  toast(tr('Solo estribillos: 30 segundos de cada canción'));
}
async function seekChorus(t) {
  let lines = [];
  try { const l = await getLyrics(t); if (l?.syncedLyrics) lines = parseLRC(l.syncedLyrics); } catch {}
  if (current?.id !== t.id) return;
  const c = chorusStart(lines, player.duration || t.duration || 0);
  chorusAt = c.at; player.currentTime = c.at;
  window.__cmChorusLast = { id: t.id, ...c };
}
setInterval(() => {
  if (!chorusQ || queue !== chorusQ || !current) { if (chorusQ && queue !== chorusQ) chorusQ = null; return; }
  if (chorusFor !== current.id) { if (player.paused && !player.hasSource) return; chorusFor = current.id; chorusAt = -1; seekChorus(current); return; }
  if (chorusAt >= 0 && !player.paused && player.currentTime > chorusAt + CHORUS_SECS) { chorusAt = -1; next(); }
}, 500);
$('#resChorus').onclick = () => startChorus(lastResults);
$('#plChorus').onclick = () => openPl && startChorus(openPl.tracks);

// ----- Letra grande para la tele o para leerla de lejos -----
let tvTimer = 0;
async function openTv() {
  if (!current) return toast(tr('Pon una canción primero'));
  await loadLyrics();
  $('#tvBg').style.backgroundImage = `url('${artOf(current)}')`;
  $('#tvSong').textContent = `${current.artist ? current.artist + ' - ' : ''}${current.title}`;
  $('#tvDlg').showModal(); updateKeepOn();
  try { await $('#tvDlg').requestFullscreen?.(); } catch {}
  clearInterval(tvTimer); tvTimer = setInterval(paintTv, 200); paintTv();
}
function paintTv() {
  if (!$('#tvDlg').open) return clearInterval(tvTimer);
  const L = lyricLines;
  $('#tvPlay').textContent = player.paused ? tr('Seguir') : tr('Pausa');
  if (!L.length) { $('#tvPrev').textContent = ''; $('#tvNext').textContent = ''; $('#tvNow').textContent = tr('Buscando la letra...'); return; }
  const i = activeLineIndex(L, lyrNow());
  $('#tvPrev').textContent = L[i - 1]?.text || '';
  $('#tvNow').textContent = i >= 0 ? (L[i].text || '...') : (L[0]?.text || '');
  $('#tvNext').textContent = i >= 0 ? (L[i + 1]?.text || '') : (L[1]?.text || '');
}
function closeTv() { clearInterval(tvTimer); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); if ($('#tvDlg').open) $('#tvDlg').close(); updateKeepOn(); }
$('#kTv').onclick = openTv;
$('#tvClose').onclick = closeTv;
$('#tvPlay').onclick = () => { player.paused ? player.play() : player.pause(); paintTv(); };

// ----- Modo coche: botones enormes y PATRYCK a mano -----
let carTimer = 0;
const PLAY_D = 'M8 5v14l11-7z', PAUSE_D = 'M6 5h4v14H6zm8 0h4v14h-4z';
function paintCar() {
  if (!$('#carDlg').open) return clearInterval(carTimer);
  const t = current;
  $('#carTitle').textContent = t?.title || tr('Elige una canción');
  $('#carArtist').textContent = t?.artist || '';
  const src = t ? artOf(t) : PLACEHOLDER; if ($('#carArt').getAttribute('src') !== src) $('#carArt').src = src;
  $('#carPlayIco').setAttribute('d', player.paused ? PLAY_D : PAUSE_D);
}
function openCar() { $('#carDlg').showModal(); updateKeepOn(); clearInterval(carTimer); carTimer = setInterval(paintCar, 700); paintCar(); }
$('#carClose').onclick = () => { $('#carDlg').close(); clearInterval(carTimer); updateKeepOn(); };
$('#carPrev').onclick = () => { prev(); setTimeout(paintCar, 300); };
$('#carNext').onclick = () => { next(); setTimeout(paintCar, 300); };
$('#carPlay').onclick = () => { if (!current) { const l = queue?.length ? queue : lastResults; if (l?.length) playQueue(l, 0); return; } player.paused ? player.play() : player.pause(); setTimeout(paintCar, 150); };
$('#carVoice').onclick = () => $('#patryckBtn').click();

// ----- Gemelo musical con tus amigos -----
const myArtists = () => summary(statsSt, 'all').artists.map(a => a.name).slice(0, 12);
let twins = ls.get('cm_twins', []);
function renderTwin() {
  const mine = myArtists(), name = $('#twinName').value.trim() || profileName();
  $('#twinMine').textContent = mine.length ? `${tr('Tus artistas')}: ${mine.slice(0, 5).join(', ')}${mine.length > 5 ? '...' : ''}` : tr('Escucha algo de música para que RITMO conozca tus artistas.');
  const rows = twins.map((f, i) => ({ ...f, i, ...tasteMatch(mine, f.artists) })).sort((a, b) => b.pct - a.pct);
  $('#twinList').innerHTML = rows.length ? rows.map((r, k) => `<div class="twin-row${k === 0 && r.pct > 0 ? ' best' : ''}"><div><b>${esc(r.name)}</b>${k === 0 && r.pct > 0 ? `<em>${esc(tr('Tu gemelo musical'))}</em>` : ''}<small>${r.common.length ? `${esc(tr('En común'))}: ${esc(r.common.slice(0, 4).join(', '))}` : esc(tr('Ningún artista en común todavía'))}</small></div><strong>${r.pct} %</strong><button type="button" class="btn small" data-twdel="${r.i}" aria-label="${esc(tr('Quitar'))} ${esc(r.name)}">X</button></div>`).join('') : `<p class="hint">${esc(tr('Todavía no has añadido a nadie.'))}</p>`;
  window.__twinRows = rows;
  return name;
}
function openTwin() { if (!$('#twinName').value) $('#twinName').value = profileName(); renderTwin(); $('#twinDlg').showModal(); }
$('#twinAdd').onclick = () => {
  const c = readTasteCode($('#twinCode').value); if (!c) return toast(tr('Ese código no es válido'));
  twins = twins.filter(f => f.name !== c.name); twins.push(c); ls.set('cm_twins', twins); $('#twinCode').value = ''; renderTwin();
};
$('#twinList').onclick = e => { const b = e.target.closest('[data-twdel]'); if (!b) return; twins.splice(+b.dataset.twdel, 1); ls.set('cm_twins', twins); renderTwin(); };
$('#twinShare').onclick = async () => {
  const mine = myArtists(); if (!mine.length) return toast(tr('Escucha algo de música primero'));
  const code = tasteCode($('#twinName').value.trim() || profileName(), mine);
  const text = `${tr('¿Somos gemelos musicales? Pega mi código en RITMO, en Más > Gemelo musical')}: ${code}`;
  window.__lastShare = { text, code };
  const share = window.Capacitor?.Plugins?.Share;
  try { if (share && isNative()) await share.share({ title: 'RITMO', text }); else if (navigator.share) await navigator.share({ title: 'RITMO', text }); else { await navigator.clipboard.writeText(text); toast(tr('Código copiado')); } } catch {}
};

// ----- Pinta con la música -----
let paintLast = null, paintMirror = false, paintHue = 280, paintReady = false;
function openPaint() {
  const c = $('#paintCv'), g = c.getContext('2d');
  if (!paintReady) { g.fillStyle = '#120b2e'; g.fillRect(0, 0, c.width, c.height); paintReady = true; }
  $('#paintDlg').showModal();
}
function paintLevel() { try { const v = specTargets().v; return v.reduce((a, b) => a + b, 0) / v.length; } catch { return 0; } }
function paintAt(e) {
  const c = $('#paintCv'), r = c.getBoundingClientRect();
  return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height };
}
function paintStroke(a, b) {
  const g = $('#paintCv').getContext('2d'), W = $('#paintCv').width, lv = paintLevel();
  paintHue = (paintHue + 2 + lv * 14) % 360;
  g.strokeStyle = `hsl(${paintHue} 90% ${55 + lv * 15}%)`; g.lineWidth = 4 + lv * 34; g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (p, q) => { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
  line(a, b); if (paintMirror) line({ x: W - a.x, y: a.y }, { x: W - b.x, y: b.y });
}
$('#paintCv').addEventListener('pointerdown', e => { e.preventDefault(); $('#paintCv').setPointerCapture?.(e.pointerId); paintLast = paintAt(e); paintStroke(paintLast, { x: paintLast.x + 0.1, y: paintLast.y }); });
$('#paintCv').addEventListener('pointermove', e => { if (!paintLast) return; const p = paintAt(e); paintStroke(paintLast, p); paintLast = p; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('#paintCv').addEventListener(ev, () => { paintLast = null; });
$('#paintClear').onclick = () => { paintReady = false; openPaint(); };
$('#paintMirror').onclick = () => { paintMirror = !paintMirror; $('#paintMirror').setAttribute('aria-pressed', String(paintMirror)); toast(paintMirror ? tr('Espejo activado') : tr('Espejo quitado')); };
$('#paintSave').onclick = async () => { const blob = await new Promise(r => $('#paintCv').toBlob(r, 'image/png')); window.__lastImg = { name: 'dibujo-ritmo.png', size: blob?.size || 0 }; await saveBlob(blob, 'dibujo-ritmo.png'); };
window.__cm37 = { get current() { return current; }, ytEmbedFailed: () => ytEmbedFailed(), get queue() { return queue; }, startChorus, get chorus() { return { q: !!chorusQ, at: chorusAt, last: window.__cmChorusLast }; }, openTv, openCar, openTwin, openPaint, tasteCode };


// =====================================================================
// 3.8: karaoke en línea con gente nueva (Supabase Realtime, sin registro)
// =====================================================================
const OL = { rt: null, lobby: null, room: null, code: null, host: false, song: null, playing: false, scores: {}, members: [],
  id: ls.get('cm_online_id', null), name: ls.get('cm_online_name', ''), blocked: ls.get('cm_online_blocked', []), reported: [] };
if (!OL.id) { OL.id = randomId(); ls.set('cm_online_id', OL.id); }
const olShow = which => { for (const id of ['olNickBox', 'olLobby', 'olRoom']) $('#' + id).hidden = id !== which; };
const olMeta = () => ({ id: OL.id, name: OL.name, room: OL.code, host: OL.host, count: OL.members.length || 1, song: OL.host && OL.song ? publicSong(OL.song) : null });
function openOnline() {
  $('#onlineDlg').showModal();
  if (!OL.name) { $('#olNick').value = ''; olShow('olNickBox'); return; }
  if (OL.room) { olShow('olRoom'); paintRoom(); } else olEnterLobby();
}
$('#onlineBtn').onclick = openOnline;
$('#olEnter').onclick = () => {
  const c = checkNick($('#olNick').value); if (!c.ok) return toast(tr(c.why));
  OL.name = c.nick; ls.set('cm_online_name', OL.name);
  if (OL.lobby) OL.lobby.track(olMeta());
  olEnterLobby();
};
$('#olNick').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#olEnter').click(); } });
$('#olNickChange').onclick = () => { $('#olNick').value = OL.name; olShow('olNickBox'); };
function olStatus(s) { $('#olStatus').textContent = { open: tr('Conectado'), closed: tr('Sin conexión, reintentando...'), error: tr('No se puede conectar ahora mismo') }[s] || ''; }
function olEnterLobby() {
  olShow('olLobby');
  if (!OL.rt) { OL.rt = new Realtime(); OL.rt.onstatus = olStatus; }
  if (!OL.lobby) {
    OL.lobby = OL.rt.channel('ritmo-lobby', OL.id).on('presence', paintLobby).on('error', () => olStatus('error')).join();
    OL.lobby.track(olMeta());
  }
  paintLobby();
}
function paintLobby() {
  if (!OL.lobby) return;
  const players = presenceList(OL.lobby.state, OL.blocked);
  $('#olOnline').textContent = `${players.length || 1} ${tr(players.length === 1 ? 'persona conectada' : 'personas conectadas')} · ${tr('tu apodo')}: ${OL.name}`;
  const rooms = openRooms(players).filter(r => r.code !== OL.code);
  $('#olRooms').innerHTML = rooms.length ? rooms.map(r => `<div class="ol-room"><div><b>${esc(r.song?.title || tr('Canción sorpresa'))}</b><span>${esc(r.song?.artist || '')} · ${tr('sala de')} ${esc(r.host)} · ${r.count}/${ROOM_MAX}</span></div><button type="button" class="btn small primary" data-oljoin="${esc(r.code)}">${tr('Unirme')}</button></div>`).join('') : `<p class="hint">${tr('Ahora no hay salas abiertas. Crea una y espera a que entre alguien.')}</p>`;
  window.__olRooms = rooms;
}
$('#olRooms').onclick = e => { const b = e.target.closest('[data-oljoin]'); if (!b) return; const r = (window.__olRooms || []).find(x => x.code === b.dataset.oljoin); if (r) olJoinRoom(r.code, r.song, false); };
$('#olCreate').onclick = () => {
  if (!current || current.missing) return toast(tr('Pon primero la canción que queréis cantar'));
  if (current.live || current.podcast) return toast(tr('Elige una canción, no una emisora ni un podcast'));
  olJoinRoom(roomCode(), current, true);
};
function olJoinRoom(code, song, host) {
  if (OL.room) olLeaveRoom();
  OL.code = code; OL.host = host; OL.song = song; OL.scores = {}; OL.members = [];
  OL.room = OL.rt.channel('ritmo-sala-' + code, OL.id).on('presence', paintRoom).on('b:start', olOnStart).on('b:score', olOnScore).join();
  OL.room.track({ id: OL.id, name: OL.name, host, at: Date.now() });
  OL.lobby?.track(olMeta());
  olShow('olRoom'); paintRoom();
}
function paintRoom() {
  if (!OL.room) return;
  OL.members = presenceList(OL.room.state, OL.blocked);
  if (!OL.members.some(m => m.id === OL.id)) OL.members.unshift({ id: OL.id, name: OL.name, host: OL.host, at: Date.now() });
  // Sala llena: se queda fuera el que llegó el último
  const sorted = [...OL.members].sort((a, b) => (a.at || 0) - (b.at || 0));
  if (sorted.length > ROOM_MAX && sorted.slice(ROOM_MAX).some(m => m.id === OL.id)) { toast(tr('La sala está llena')); olLeaveRoom(); return olEnterLobby(); }
  $('#olCode').textContent = OL.code;
  $('#olSong').textContent = OL.song ? `${tr('Canción')}: ${OL.song.title}${OL.song.artist ? ' - ' + OL.song.artist : ''}` : '';
  $('#olMembers').innerHTML = OL.members.map(m => `<div class="ol-member"><span>${esc(m.name || tr('Anónimo'))}${m.host ? ` <em>${tr('organiza')}</em>` : ''}${m.id === OL.id ? ` <em>${tr('tú')}</em>` : ''}</span>${m.id === OL.id ? '' : `<button type="button" class="btn small" data-olblock="${esc(m.id)}" data-name="${esc(m.name || '')}">${tr('Bloquear')}</button><button type="button" class="btn small danger" data-olreport="${esc(m.id)}" data-name="${esc(m.name || '')}">${tr('Denunciar')}</button>`}</div>`).join('');
  $('#olStart').hidden = !OL.host; $('#olStart').disabled = OL.members.length < 2;
  $('#olStart').textContent = OL.members.length < 2 ? tr('Esperando a más gente...') : tr('Empezar a cantar');
  if (OL.host) OL.lobby?.track(olMeta());
  paintOlRank();
}
function paintOlRank() {
  const r = onlineRanking(OL.scores, OL.blocked);
  $('#olRankTitle').hidden = !r.length;
  $('#olRank').innerHTML = r.map(x => `<li class="${x.pos === 1 ? 'win' : ''}"><span>${x.pos}. ${esc(x.name)}</span><strong>${x.score} %</strong></li>`).join('');
}
$('#olMembers').onclick = async e => {
  const bl = e.target.closest('[data-olblock]'), rp = e.target.closest('[data-olreport]');
  const id = (bl || rp)?.dataset.olblock || (bl || rp)?.dataset.olreport; if (!id) return;
  const name = (bl || rp).dataset.name;
  if (!OL.blocked.includes(id)) { OL.blocked.push(id); ls.set('cm_online_blocked', OL.blocked); }
  if (rp && !OL.reported.includes(id)) {
    OL.reported.push(id);
    const ok = await sendReport({ denunciado_id: id, denunciado: name, denunciante_id: OL.id, motivo: 'conducta en sala de karaoke', sala: OL.code }).catch(() => false);
    toast(ok ? `${tr('Denuncia enviada')}. ${name} ${tr('queda bloqueado')}` : `${name} ${tr('queda bloqueado')}. ${tr('La denuncia se enviará cuando haya conexión')}`);
    if (!ok) { const q = ls.get('cm_online_reports', []); q.push({ id, name, room: OL.code, at: Date.now() }); ls.set('cm_online_reports', q.slice(-50)); }
  } else toast(`${name} ${tr('queda bloqueado: no lo verás ni oirás sus puntos')}`);
  paintRoom(); paintLobby();
};
$('#olBlocked').onclick = () => { OL.blocked = []; ls.set('cm_online_blocked', []); toast(tr('Has desbloqueado a todos')); paintLobby(); };
$('#olStart').onclick = () => {
  if (!OL.host || OL.members.length < 2) return;
  const p = { song: publicSong(OL.song), at: Date.now() + 6000, by: OL.id };
  OL.room.send('start', p); olOnStart(p);
};
async function olOnStart(p) {
  if (!p?.song?.title || OL.blocked.includes(p.by)) return;
  OL.scores = {}; paintOlRank();
  const song = p.song;
  toast(tr('¡Empezamos! Preparando la canción...'));
  if (!current || current.id !== song.id) {
    if (song.stream || song.videoId) await playQueue([song], 0).then(() => player.pause());
    else { const m = await matchTrack(song, fetch, srcOpts()); if (m) { await playQueue([m], 0); player.pause(); } else return toast(tr('No encuentro esa canción en tu móvil')); }
  }
  $('#onlineDlg').close(); show('karaoke');
  const wait = Math.max(0, Math.min(8000, (p.at || 0) - Date.now()));
  if (wait > 500) toast(`${tr('Empezáis todos a la vez en')} ${Math.ceil(wait / 1000)} s`);
  setTimeout(() => { OL.playing = true; startBattle(new Battle(current, [OL.name])); }, wait);
}
function olSendScore(score) {
  OL.playing = false;
  const s = { id: OL.id, name: OL.name, score: Math.max(0, Math.min(100, Math.round(score))) };
  OL.room?.send('score', s); olOnScore(s);
  setTimeout(() => { if (OL.room) { $('#onlineDlg').showModal(); olShow('olRoom'); paintRoom(); } }, 1200);
}
function olOnScore(s) {
  if (!s?.id || OL.blocked.includes(s.id)) return;
  OL.scores[s.id] = { id: s.id, name: String(s.name || '').slice(0, 16), score: Math.max(0, Math.min(100, +s.score || 0)) };
  paintOlRank();
}
function olLeaveRoom() { if (OL.room) OL.rt.remove(OL.room); OL.room = null; OL.code = null; OL.host = false; OL.members = []; OL.lobby?.track(olMeta()); }
$('#olLeave').onclick = () => { olLeaveRoom(); olEnterLobby(); };
$('#olLeaveAll').onclick = () => { olLeaveRoom(); OL.rt?.close(); OL.rt = null; OL.lobby = null; $('#onlineDlg').close(); toast(tr('Desconectado del karaoke en línea')); };
window.__cmOnline = { OL, openOnline, paintLobby, paintRoom };

// 3.8.1: si YouTube no deja poner un vídeo dentro de la app (lo bloquea su dueño), se prueba otro
// vídeo de la misma canción (audio oficial, letra...) antes de pasar a la siguiente
const ytTried = new Map();
async function ytEmbedFailed() {
  const t = current;
  if (!t?.videoId) { toast('YouTube no deja reproducir este vídeo aquí, paso al siguiente'); return next(); }
  const key = `${t.artist}|${t.title}`; const tried = ytTried.get(key) || new Set([t.videoId]); tried.add(t.videoId); ytTried.set(key, tried);
  if (tried.size <= 4) {
    toast(tr('Este vídeo no se puede poner aquí. Busco otra versión de la misma canción...'));
    try {
      const alts = await searchYouTubeFree(`${t.artist} ${lyricsTitle(t.title)} audio`, fetch);
      const alt = alts.find(a => !tried.has(a.videoId) && score(a, t) > 1.5);
      if (alt && current === t) { const nt = { ...alt, title: t.title, artist: t.artist, artwork: t.artwork || alt.artwork, id: t.id }; queue[qi] = nt; qFromNav = true; return playQueue(queue, qi); }
    } catch {}
  }
  toast('YouTube no deja reproducir esta canción aquí, paso a la siguiente'); next();
}

// 3.9.1: revisar las fichas de todas tus canciones (título, artista, álbum y carátula) con las oficiales
// de las tiendas de música y guardar las carátulas en el móvil. Lo que hayas cambiado tú a mano no se toca.
const skipProfile = t => !t || t.local || t.edited || t.live || customArt[t.id] || /^(ia|ccm|audius|mix|fma):/.test(String(t.id || ''));
async function keepCoverOffline(t) {
  if (!t.artwork || offlineArt[t.id] || !/^https?:/.test(t.artwork)) return;
  try { const r = await fetch(t.artwork); if (!r.ok) return; const b = await r.blob(); if (!/^image\//.test(b.type) || b.size > 1.5e6) return; await audioDB.put('cover:' + t.id, b); offlineArt[t.id] = URL.createObjectURL(b); } catch {}
}
(async () => { try { for (const k of await audioDB.keys()) if (String(k).startsWith('cover:')) { const b = await audioDB.get(k); if (b) offlineArt[String(k).slice(6)] = URL.createObjectURL(b); } } catch {} })();
let profRun = null;
async function reviewProfiles() {
  if (profRun) return;
  const all = new Map();
  for (const list of [...playlists.map(p => p.tracks), downloads]) for (const t of list) if (!all.has(t.id)) all.set(t.id, t);
  const todo = [...all.values()];
  const dlg = $('#profDlg'), bar = $('#profBar'), info = $('#profInfo'), out = $('#profList');
  out.innerHTML = ''; bar.value = 0; bar.max = Math.max(1, todo.length); dlg.showModal();
  const res = { fixed: 0, ok: 0, notFound: 0, mine: 0 }; profRun = { stop: false };
  let i = 0;
  const work = async () => {
    while (i < todo.length && !profRun.stop) {
      const t = todo[i++];
      if (skipProfile(t)) { res.mine++; } else {
        let o = null; try { o = await officialInfo(t, fetch); } catch {}
        const p = profilePatch(t, o);
        if (!o) res.notFound++;
        else if (!p) res.ok++;
        else {
          const before = `${t.artist ? t.artist + ' - ' : ''}${t.title}`;
          for (const list of [...playlists.map(x => x.tracks), downloads, lastResults, queue]) for (const x of list) if (x.id === t.id) Object.assign(x, p);
          Object.assign(t, p); res.fixed++;
          const li = document.createElement('li'); li.innerHTML = `<b>${esc(t.artist ? t.artist + ' - ' : '')}${esc(t.title)}</b><span>${esc(tr('Antes'))}: ${esc(before)}${p.album ? ' · ' + esc(tr('Álbum')) + ': ' + esc(p.album) : ''}${p.artwork ? ' · ' + esc(tr('carátula nueva')) : ''}</span>`; out.appendChild(li);
        }
        await keepCoverOffline(t);
      }
      bar.value = i; info.textContent = `${i} / ${todo.length} · ${res.fixed} ${tr('corregidas')} · ${res.ok} ${tr('ya estaban bien')}`;
    }
  };
  await Promise.all([work(), work(), work()]);
  store.save(playlists); ls.set('cm_downloads', downloads);
  info.textContent = `${tr('Listo')}: ${res.fixed} ${tr('corregidas')}, ${res.ok} ${tr('ya estaban bien')}, ${res.notFound} ${tr('sin ficha oficial')}, ${res.mine} ${tr('tuyas o libres (no se tocan)')}. ${tr('Las carátulas quedan guardadas en el móvil.')}`;
  if (!res.fixed) out.innerHTML = `<li><span>${esc(tr('No había nada que corregir.'))}</span></li>`;
  profRun = null; renderLibrary?.(); if (current) setCurrentInfo(current);
  return res;
}
$('#profStop').onclick = () => { if (profRun) profRun.stop = true; $('#profDlg').close(); };
$('#fixProfiles').onclick = () => reviewProfiles();
$('#fixProfiles2').onclick = () => reviewProfiles();
window.__cmOpenEdit = t => openEdit(t);
window.__cmProf = { reviewProfiles, get offlineArt() { return offlineArt; } };

// ---------- Arranque ----------
function netState() { $('#netState').textContent = navigator.onLine ? 'En línea' : 'Sin conexión'; }
addEventListener('online', netState); addEventListener('offline', netState);
netState(); loadSettings(); spState(); checkChallenge(); checkSharedPlaylist(); renderModes(); renderSleep(); renderGuide(); store.save(playlists);
spotifyHandleRedirect(ls.get('cm_settings', {}).sp).then(ok => { if (ok) { spState(); show('import'); toast('Sesión de Spotify iniciada'); } }).catch(err => toast(err.message));
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

// Acceso para pruebas automáticas
// =====================================================================
// v1.5: nombres de playlist, foto de fondo, libros, PATRYCK y tararear
// =====================================================================

// ---------- Nombre de las playlists ----------
// Cuadro propio para escribir un nombre: se abre con el teclado listo (no depende de prompt())
function askName(title, def = '') {
  return new Promise(res => {
    const dlg = $('#nameDlg'), inp = $('#nameInput');
    $('#nameTitle').textContent = tr(title); inp.value = def; inp.placeholder = tr(title);
    let done = false;
    const finish = v => { if (done) return; done = true; dlg.removeEventListener('close', onClose); try { wakeResume(); } catch {} res(v); };
    const onClose = () => finish(dlg.returnValue === 'ok' && inp.value.trim() ? inp.value.trim().slice(0, 60) : null);
    dlg.addEventListener('close', onClose);
    dlg.returnValue = ''; dlg.showModal();
    // Primero se quita el foco de cualquier otro sitio y se pausa la escucha de "Patrick" mientras escribes
    try { wakePause(true); } catch {}
    setTimeout(() => { inp.removeAttribute('readonly'); inp.disabled = false; inp.focus({ preventScroll: true }); try { inp.setSelectionRange(0, inp.value.length); } catch {} }, 80);
  });
}
$('#nameCancel').onclick = () => $('#nameDlg').close('cancel');
$('#nameForm').onsubmit = e => { e.preventDefault(); $('#nameDlg').close('ok'); };
const askPlaylistName = (def = '') => askName('Nombre de la playlist', def);
$('#plRenameBtn').onclick = async () => {
  if (!openPl) return;
  const n = await askPlaylistName(openPl.name); if (!n) return;
  openPl.name = n; store.save(playlists); $('#plTitle').textContent = n; $('#plRename').value = n; toast('Nombre cambiado');
};
$('#newPlBtn').onclick = async () => {
  const n = $('#newPlName').value.trim() || await askPlaylistName(''); if (!n) return;
  createPlaylist(n); $('#newPlName').value = ''; renderPlaylists(); toast(`Playlist "${n}" creada`);
};
$('#newFavBtn').onclick = async () => { const n = await askName('Nombre del nuevo apartado de Corazones', ''); if (n) { createPlaylist(n, [], 'fav'); renderPlaylists(); toast('Apartado de favoritas creado'); } };
// En "Añadir a playlist" se puede crear una lista nueva con su nombre
const _openAdd = openAddDialog;
openAddDialog = function (t, kind) {
  _openAdd(t, kind);
  if (kind !== 'fav') $('#addSel').insertAdjacentHTML('beforeend', '<option value="__new">+ Nueva playlist con nombre...</option>');
};
$('#addDlg').addEventListener('close', async () => {
  if ($('#addDlg').returnValue !== 'ok' || $('#addSel').value !== '__new' || !pendingAdd) return;
  const song = { ...pendingAdd };
  const n = await askPlaylistName(''); if (!n) return;
  createPlaylist(n, [song]); toast(`Añadida a la nueva playlist "${n}"`);
}, true);

// ---------- Foto de fondo ----------
const saveBg = () => ls.set('cm_bg', bgCfg);
const bgKeyFor = t => (t && bgCfg.songs.includes(t.id)) ? 'bg:' + t.id : bgCfg.global ? 'bg:global' : null;
async function applyBackground() {
  document.body.style.setProperty('--photo-dim', String(bgCfg.dim / 100));
  const key = bgKeyFor(current);
  if (key !== bgKey) {
    if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = null; bgKey = key;
    if (key) { const b = await audioDB.get(key).catch(() => null); if (b && bgKey === key) bgUrl = URL.createObjectURL(b); }
  }
  const on = !!bgUrl;
  document.body.classList.toggle('photo-bg', on);
  if (on) document.body.style.setProperty('--photo', `url("${bgUrl}")`);
  const np = $('#npBg'); np.classList.toggle('photo', on);
  if (on) np.style.backgroundImage = `url("${bgUrl}")`;
  else if (current) np.style.backgroundImage = `url("${artOf(current).replace(/"/g, '%22')}")`;
  applyBar();
}
async function shrinkPhoto(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(b => res(b || file), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}
function openBgDialog() {
  $('#bgSong').textContent = current ? current.title : 'ninguna';
  $('#bgSongOnly').disabled = !current; $('#bgSongOnly').checked = !!(current && bgCfg.songs.includes(current.id));
  $('#bgDim').value = bgCfg.dim;
  $('#bgPreview').hidden = !bgUrl; if (bgUrl) $('#bgPreview').src = bgUrl;
  $('#bgDlg').showModal();
}
$('#npBgBtn').onclick = openBgDialog;
$('#bgFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const blob = await shrinkPhoto(f);
  const only = $('#bgSongOnly').checked && current;
  if (only) { await audioDB.put('bg:' + current.id, blob); if (!bgCfg.songs.includes(current.id)) bgCfg.songs.push(current.id); }
  else { await audioDB.put('bg:global', blob); bgCfg.global = true; }
  saveBg(); bgKey = '__'; await applyBackground();
  $('#bgPreview').hidden = false; $('#bgPreview').src = bgUrl;
  toast(only ? `Foto puesta para "${current.title}"` : 'Foto de fondo puesta');
};
$('#bgDim').oninput = e => { bgCfg.dim = +e.target.value; saveBg(); applyBackground(); };
$('#bgRemove').onclick = async () => {
  const key = bgKeyFor(current); if (!key) return toast('No hay ninguna foto puesta');
  await audioDB.del(key);
  if (key === 'bg:global') bgCfg.global = false; else bgCfg.songs = bgCfg.songs.filter(id => 'bg:' + id !== key);
  saveBg(); await applyBackground(); $('#bgPreview').hidden = !bgUrl; if (bgUrl) $('#bgPreview').src = bgUrl;
  toast('Foto quitada');
};
applyBackground();

// ---------- Imagen en la barra de música ----------
async function applyBar() {
  const mode = bgCfg.bar; let url = null;
  if (mode === 'cover' && current) url = artOf(current);
  else if (mode === 'same') url = bgUrl;
  else if (mode === 'photo') {
    if (!barUrl) { const b = await audioDB.get('bg:bar').catch(() => null); if (b) barUrl = URL.createObjectURL(b); }
    url = barUrl;
  }
  for (const el of [document.querySelector('footer.player'), $('#barPreview')]) {
    el.classList.toggle('bar-img', !!url);
    el.style.setProperty('--bar-dim', String(bgCfg.barDim / 100));
    if (url) el.style.setProperty('--bar-photo', `url("${String(url).replace(/"/g, '%22')}")`);
  }
  $('#barPreview img').src = current ? artOf(current) : 'icons/icon-192.png';
  document.querySelectorAll('#barModes .chip').forEach(c => c.classList.toggle('on', c.dataset.bar === mode));
  $('#barDim').value = bgCfg.barDim;
  $('#barFile').closest('label').hidden = mode !== 'photo';
}
$('#barModes').onclick = e => {
  const c = e.target.closest('[data-bar]'); if (!c) return;
  bgCfg.bar = c.dataset.bar; saveBg(); applyBar();
  if (bgCfg.bar === 'same' && !bgUrl) toast('Primero elige la foto de fondo arriba');
  if (bgCfg.bar === 'photo' && !barUrl) $('#barFile').click();
};
$('#barDim').oninput = e => { bgCfg.barDim = +e.target.value; saveBg(); applyBar(); };
$('#barFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  await audioDB.put('bg:bar', await shrinkPhoto(f, 900));
  if (barUrl) URL.revokeObjectURL(barUrl); barUrl = null;
  bgCfg.bar = 'photo'; saveBg(); await applyBar(); toast('Imagen puesta en la barra de música');
};
$('#setImages').onclick = () => openBgDialog();
applyBar();

// ---------- Tararear o silbar ----------
const voz = () => isNative() && window.Capacitor?.registerPlugin ? (voz.p ||= window.Capacitor.registerPlugin('Voz')) : null;
$('#humBtn').onclick = async () => {
  const v = voz();
  if (!v) { $('#recStatus').textContent = 'Buscar tarareando funciona en la app de Android (usa la búsqueda de canciones del móvil). Aquí puedes usar el botón azul con la canción sonando.'; return; }
  try {
    const r = await v.buscarCancion();
    $('#recStatus').textContent = r?.modo === 'web'
      ? 'Se ha abierto Google: pulsa el micro y di "¿qué canción es esta?". Luego busca aquí el título.'
      : 'Tararea o silba unos 10 segundos en la ventana de búsqueda de canciones. Cuando te diga el título, búscalo aquí o díselo a PATRYCK.';
  } catch (e) { $('#recStatus').textContent = e.message || 'No hay ninguna app para buscar canciones en este móvil'; }
};

// ---------- Libros ----------
let books = ls.get('cm_books', []);
const saveBooks = () => ls.set('cm_books', books);
let rd = null;   // libro abierto: { meta, data, ch, pdf }
function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,img,svg,video,audio,form,input,button').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) n.removeAttribute(a.name); });
  return doc.body.firstChild.innerHTML;
}
function renderShelf() {
  $('#bookShelf').innerHTML = books.length ? books.slice().sort((a, b) => (b.opened || b.added) - (a.opened || a.added)).map(b => {
    const pct = Math.round(100 * (b.kind === 'pdf' ? (b.page || 0) / Math.max(1, b.chapters - 1) : ((b.ch || 0) + (b.frac || 0)) / Math.max(1, b.chapters)));
    return `<li data-id="${b.id}"><span class="bk-ico">${esc((b.title || '?')[0])}</span><div class="bk-meta"><strong>${esc(b.title)}</strong><span>${esc(b.author || b.kind.toUpperCase())} · ${pct}% leído</span><div class="bk-bar"><i style="width:${pct}%"></i></div></div><button class="btn small primary" data-b="read">Leer</button><button class="btn small" data-b="del" aria-label="Quitar ${esc(b.title)}">Quitar</button></li>`;
  }).join('') : '<p class="hint">Todavía no tienes libros. Abre uno o busca un clásico gratis.</p>';
}
$('#bookShelf').onclick = async e => {
  const btn = e.target.closest('button'); const li = e.target.closest('li[data-id]'); if (!btn || !li) return;
  const b = books.find(x => x.id === li.dataset.id);
  if (btn.dataset.b === 'read') openBook(b.id);
  if (btn.dataset.b === 'del' && confirm(`¿Quitar "${b.title}" de tu biblioteca?`)) { await audioDB.del('book:' + b.id); books = books.filter(x => x !== b); saveBooks(); renderShelf(); }
};
async function addBook({ title, author, kind, chapters, blob, pages }) {
  const id = uid();
  const meta = { id, title, author, kind, chapters: kind === 'pdf' ? pages : chapters.length, ch: 0, frac: 0, page: 0, added: Date.now() };
  await audioDB.put('book:' + id, kind === 'pdf' ? blob : { chapters: chapters.map(c => ({ title: c.title, html: sanitizeHtml(c.html) })) });
  books.push(meta); saveBooks(); renderShelf(); return meta;
}
let pdfjs = null;
async function loadPdfJs() {
  if (pdfjs) return pdfjs;
  const base = new URL('js/vendor/pdfjs/', document.baseURI).href;
  try { pdfjs = await import(base + 'pdf.min.js'); pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; }
  catch {
    // CantaMusica.html suelto (sin la carpeta js/): se usa la misma versión de pdf.js desde su CDN público
    const cdn = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/';
    pdfjs = await import(cdn + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = cdn + 'pdf.worker.min.mjs';
  }
  return pdfjs;
}
async function importBookBlob(blob, name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf') || blob.type === 'application/pdf') {
    let lib; try { lib = await loadPdfJs(); } catch { throw new Error('Los PDF se leen en la app instalada o desde la web publicada, no en el archivo suelto'); }
    const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    const info = await doc.getMetadata().catch(() => ({}));
    return addBook({ title: info?.info?.Title || name.replace(/\.pdf$/i, ''), author: info?.info?.Author || '', kind: 'pdf', blob, pages: doc.numPages });
  }
  if (lower.endsWith('.txt') || blob.type.startsWith('text/')) { const b = parseTxt(await blob.text(), name); return addBook({ ...b, kind: 'txt' }); }
  const b = await parseEpub(await blob.arrayBuffer()); return addBook({ ...b, kind: 'epub' });
}
$('#bookFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('Abriendo el libro...');
  try { const m = await importBookBlob(f, f.name); toast(`"${m.title}" añadido a tu biblioteca`); openBook(m.id); }
  catch (err) { toast(err.message || 'No se pudo abrir el libro'); }
};
async function getJSONAny(url) {
  const http = isNative() && window.Capacitor.Plugins?.CapacitorHttp;
  if (http) { const r = await http.get({ url, connectTimeout: 15000, readTimeout: 20000 }); if (r.status >= 400) throw new Error('HTTP ' + r.status); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
}
let freeBooks = [];
$('#bookSearchForm').onsubmit = async e => {
  e.preventDefault(); const q = $('#bookQ').value.trim(); if (!q) return;
  $('#bookResults').innerHTML = '<p class="hint">Buscando libros gratis...</p>';
  try {
    const getter = url => getJSONAny(url).then(j => ({ ok: true, json: async () => j }));
    freeBooks = await searchFreeBooks(q, getter, 'es');
    if (!freeBooks.length) freeBooks = await searchFreeBooks(q, getter, '');
    $('#bookResults').innerHTML = freeBooks.slice(0, 15).map((b, i) => `<li data-i="${i}">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : `<span class="bk-ico">${esc(b.title[0])}</span>`}<div class="bk-meta"><strong>${esc(b.title)}</strong><span>${esc(b.author || 'Autor desconocido')} · gratis</span></div><button class="btn small primary" data-b="get">Añadir</button></li>`).join('') || '<p class="hint">No he encontrado libros libres con ese nombre.</p>';
  } catch { $('#bookResults').innerHTML = '<p class="hint">No se pudo buscar ahora. Comprueba la conexión.</p>'; }
};
$('#bookResults').onclick = async e => {
  const li = e.target.closest('li[data-i]'); if (!li || !e.target.closest('[data-b=get]')) return;
  const b = freeBooks[+li.dataset.i]; const btn = e.target.closest('button'); btn.disabled = true; btn.textContent = 'Bajando...';
  try {
    const blob = await fetchBlob(b.epub || b.txt);
    const m = await importBookBlob(blob, b.epub ? 'libro.epub' : 'libro.txt');
    if (m.title === 'Libro sin título' || m.title === 'libro') { m.title = b.title; m.author = m.author || b.author; saveBooks(); renderShelf(); }
    btn.textContent = 'Añadido'; toast(`"${m.title}" está en tu biblioteca`);
  } catch { btn.disabled = false; btn.textContent = 'Añadir'; toast('No se pudo bajar el libro. Prueba otra vez'); }
};
async function openBook(id) {
  const meta = books.find(b => b.id === id); if (!meta) return;
  const data = await audioDB.get('book:' + id); if (!data) return toast('No encuentro el libro en el móvil');
  rd = { meta, data, pdf: null };
  meta.opened = Date.now(); saveBooks();
  $('#rdTitle').textContent = meta.title;
  $('#reader').className = 'reader ' + ls.get('cm_rdtheme', 'oscuro');
  $('#rdBody').style.fontSize = ls.get('cm_rdsize', 19) + 'px';
  if (meta.kind === 'pdf') {
    const lib = await loadPdfJs();
    rd.pdf = await lib.getDocument({ data: new Uint8Array(await data.arrayBuffer()) }).promise;
    $('#rdToc').innerHTML = Array.from({ length: rd.pdf.numPages }, (_, i) => `<option value="${i}">Página ${i + 1} de ${rd.pdf.numPages}</option>`).join('');
  } else $('#rdToc').innerHTML = data.chapters.map((c, i) => `<option value="${i}">${esc(c.title)}</option>`).join('');
  $('#reader').hidden = false; document.body.classList.add('reading');
  renderPage(meta.kind === 'pdf' ? meta.page || 0 : meta.ch || 0, meta.frac || 0);
}
async function renderPage(i, frac = 0) {
  const { meta, data } = rd; const body = $('#rdBody');
  const n = meta.kind === 'pdf' ? rd.pdf.numPages : data.chapters.length;
  i = Math.max(0, Math.min(n - 1, i));
  $('#rdToc').value = i; $('#rdPrev').disabled = i === 0; $('#rdNext').disabled = i === n - 1;
  if (meta.kind === 'pdf') {
    meta.page = i; saveBooks();
    const page = await rd.pdf.getPage(i + 1); const w = body.clientWidth - 40;
    const vp0 = page.getViewport({ scale: 1 }); const scale = (w / vp0.width) * (window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = w + 'px';
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    body.innerHTML = ''; body.append(c); body.scrollTop = 0;
  } else {
    meta.ch = i; saveBooks();
    body.innerHTML = (/<h[1-3][\s>]/i.test(data.chapters[i].html) ? '' : `<h2>${esc(data.chapters[i].title)}</h2>`) + data.chapters[i].html;
    requestAnimationFrame(() => { body.scrollTop = frac * (body.scrollHeight - body.clientHeight); });
  }
}
let rdSaveT = 0;
$('#rdBody').addEventListener('scroll', () => {
  if (!rd || rd.meta.kind === 'pdf') return;
  clearTimeout(rdSaveT); rdSaveT = setTimeout(() => { const b = $('#rdBody'); rd.meta.frac = b.scrollHeight > b.clientHeight ? b.scrollTop / (b.scrollHeight - b.clientHeight) : 0; saveBooks(); }, 300);
}, { passive: true });
$('#rdPrev').onclick = () => { rd.meta.frac = 0; renderPage(+$('#rdToc').value - 1); };
$('#rdNext').onclick = () => { rd.meta.frac = 0; renderPage(+$('#rdToc').value + 1); };
$('#rdToc').onchange = e => { rd.meta.frac = 0; renderPage(+e.target.value); };
$('#rdBigger').onclick = () => { const s = Math.min(30, ls.get('cm_rdsize', 19) + 2); ls.set('cm_rdsize', s); $('#rdBody').style.fontSize = s + 'px'; };
$('#rdSmaller').onclick = () => { const s = Math.max(13, ls.get('cm_rdsize', 19) - 2); ls.set('cm_rdsize', s); $('#rdBody').style.fontSize = s + 'px'; };
$('#rdTheme').onclick = () => { const th = { oscuro: 'sepia', sepia: 'claro', claro: 'oscuro' }[ls.get('cm_rdtheme', 'oscuro')]; ls.set('cm_rdtheme', th); $('#reader').className = 'reader ' + th; };
function closeReader() { $('#reader').hidden = true; document.body.classList.remove('reading'); rd = null; renderShelf(); }
$('#rdClose').onclick = closeReader;
document.querySelector('.tabs button[data-view=books]').addEventListener('click', renderShelf);
renderShelf();

// ---------- PATRYCK, el asistente ----------
const pHistory = [];
let pLastAI = 0, pWaitTimer = 0;
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
function pSay(text, who = 'bot', songs = []) {
  const div = document.createElement('div'); div.className = 'p-msg ' + who; div.textContent = text;
  songs.forEach(s => { const b = document.createElement('button'); b.className = 'btn small p-song'; b.textContent = 'Poner ' + s; b.onclick = () => pPlay(s); div.append(b); });
  $('#pMsgs').append(div); $('#pMsgs').scrollTop = $('#pMsgs').scrollHeight;
  if (who === 'bot' && (pVoiceOn() || pByVoice) && !div.classList.contains('typing') && !/^(Pensando|Sigo con ello|Busco)/.test(text)) pSpeak(text);
  return div;
}
// PATRYCK habla en voz alta por defecto (se puede quitar); si le hablas con la voz, siempre te contesta hablando
let pByVoice = false, pQuietOpen = false;
const pVoiceOn = () => ls.get('cm_pvoice', true);
function pSpeak(text) {
  text = (text || '').replace(/\(Fuente: Wikipedia\)/, '').replace(/https?:\S+/g, '').slice(0, 600);
  if (!text.trim()) return;
  pSpeaking = true; clearTimeout(pSpeakTimer); pSpeakTimer = setTimeout(() => { pSpeaking = false; duck(false); }, Math.min(30000, 1500 + text.length * 75));
  const v = voz(); if (v?.hablar) return v.hablar({ texto: text }).catch(() => webSpeak(text));
  webSpeak(text);
}
let pSpeaking = false, pSpeakTimer = 0;
function webSpeak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); wakePause(true);
  const u = new SpeechSynthesisUtterance(text); u.lang = 'es-ES'; u.rate = 1.03;
  const es = speechSynthesis.getVoices().find(x => /^es[-_]ES/i.test(x.lang)) || speechSynthesis.getVoices().find(x => /^es/i.test(x.lang));
  if (es) u.voice = es;
  u.onend = u.onerror = () => { pSpeaking = false; duck(false); wakePause(false); };
  speechSynthesis.speak(u);
}
async function pPlay(q) {
  pSay(`Busco "${q}"...`);
  try {
    const list = await searchAll(q, fetch, srcOpts());
    // Elige la que más se parece a lo pedido (título y artista)
    const words = normalizeText(q).split(/\W+/).filter(w => w.length > 1);
    const fit = t => words.filter(w => normalizeText(`${t.title} ${t.artist}`).includes(w)).length + (normalizeText(q).includes(normalizeText(t.title)) ? 2 : 0) + (t.full ? 0.5 : 0);
    let i = -1, best = -1; list.forEach((t, j) => { if (!t.missing && fit(t) > best) { best = fit(t); i = j; } });
    if (i < 0) return pSay('No la encuentro en ninguna fuente. Prueba con otro nombre.');
    lastResults = list; bindList($('#results'), lastResults, 'search');
    await playQueue(list, i);
    pSay(`Suena "${list[i].title}" de ${list[i].artist}.`);
  } catch { pSay('No he podido buscarla ahora. Comprueba la conexión.'); }
}
const P_HELP = 'Al instante: cambiar el volumen ("volumen al 50"), abrir tu resumen, fusionar con la siguiente, la Sala DJ, la Radio FM, tus irresistibles, el QR de la canción y la mezcla con amigos. También puedo poner canciones ("pon Bohemian Rhapsody"), buscar, pausar, pasar a la siguiente, crear playlists con nombre ("crea una playlist llamada Verano"), apagar la música ("apaga en 30 minutos"), cambiar el ecualizador ("ecualizador rock"), abrir el karaoke, los libros o la foto de fondo, reconocer la canción que suena y buscar una tarareando. Y también charlar de música o de lo que quieras.';
async function pHandle(text, opts = {}) {
  text = (text || '').trim(); if (!text) return;
  pByVoice = !!opts.voice;
  pSay(text, 'me');
  const c = parseCommand(text);
  if (c) {
    switch (c.action) {
      case 'hello': return pSay('Hola, soy PATRYCK, tu asistente de RITMO. ¿Qué te pongo?');
      case 'help': return pSay(P_HELP);
      case 'play': return pPlay(c.arg);
      case 'search': $('#patryckDlg').close(); show('search'); $('#q').value = c.arg; $('#searchForm').requestSubmit(); return;
      case 'createPlaylist': { const p = createPlaylist(cap1(c.arg).slice(0, 60)); renderPlaylists(); return pSay(`He creado la playlist "${p.name}". Añade canciones con "+ Lista".`); }
      case 'sleep': setSleep(c.arg); return pSay(`Vale, la música se apagará en ${c.arg} minutos.`);
      case 'eq': eqState.preset = c.arg; eqState.gains = [...EQ_PRESETS[c.arg]]; eqState.on = c.arg !== 'plano'; applyEQ(); return pSay(`Ecualizador en modo ${PRESET_NAMES[c.arg] || c.arg}.`);
      case 'karaoke': if (!current) return pSay('Primero pon una canción y luego te abro el karaoke.'); $('#patryckDlg').close(); return openKaraChooser(current);
      case 'books': $('#patryckDlg').close(); show('books'); renderShelf(); return;
      case 'background': $('#patryckDlg').close(); return openBgDialog();
      case 'recognize': $('#patryckDlg').close(); show('search'); return $('#recognizeBtn').click();
      case 'hum': $('#patryckDlg').close(); show('search'); return $('#humBtn').click();
      case 'nowPlaying': return pSay(current ? `Está sonando "${current.title}" de ${current.artist || 'artista desconocido'}.` : 'Ahora mismo no suena nada.');
      case 'pause': player.pause(); return pSay('Pausado.');
      case 'resume': player.play()?.catch?.(() => {}); return pSay('Seguimos.');
      case 'next': next(false); return pSay('Siguiente canción.');
      case 'prev': prev(); return pSay('Vuelvo a la anterior.');
      case 'volume': { const v = c.arg === '+' ? Math.min(1, volLevel + 0.15) : c.arg === '-' ? Math.max(0, volLevel - 0.15) : c.arg / 100; setVol(v); return pSay(`Volumen al ${Math.round(v * 100)} %.`); }
      case 'wrap': $('#patryckDlg').close(); return openWrap();
      case 'fuse': $('#patryckDlg').close(); return fuseNow();
      case 'dj': $('#patryckDlg').close(); return show('dj');
      case 'live': $('#patryckDlg').close(); show('home'); homeFilter = 'live'; return applyHomeFilter();
      case 'irresistible': { const l = irresistible(listenHist); if (!l.length) return pSay('Todavía no tienes canciones irresistibles: son las que pones 3 veces o más en un mes.'); playQueue(l.map(x => x.track), 0); return pSay(`Te pongo tus irresistibles, empezando por "${l[0].track.title}".`); }
      case 'turntable': $('#patryckDlg').close(); setTocadiscos(c.arg); return pSay(c.arg ? 'Te pongo el tocadiscos.' : 'Quito el tocadiscos.');
      case 'shuffle': setShuffle(c.arg); return pSay(c.arg ? 'Modo aleatorio puesto.' : 'Modo aleatorio quitado.');
      case 'qr': $('#patryckDlg').close(); return openSongQr(current);
      case 'blend': $('#patryckDlg').close(); return openBlend();
      case 'recommend': {
        if (current && !current.live) { startRadio(current); return pSay(`Te pongo canciones parecidas a "${current.title}".`); }
        if (homeData.top?.length) { playQueue(homeData.top.slice(), 0); return pSay('Te pongo los éxitos de ahora.'); }
        break;
      }
    }
  }
  // Charla corta y preguntas de "quién es / qué es": respuesta al momento sin depender de la IA
  const quick = smallTalk(text);
  if (quick) return pSay(quick);
  pHistory.push({ role: 'user', content: text });
  const topic = wikiTopic(text);
  if (topic) {
    const thinking = pSay('Pensando...'); thinking.classList.add('typing');
    let ans = '';
    try { ans = await wikiAnswer(topic); } catch {}
    thinking.remove();
    if (ans) { pHistory.push({ role: 'assistant', content: ans }); return pSay(ans); }
  }
  pAsk();
}
async function pAsk(retry = 0) {
  // Sin esperas fijas: se pregunta al momento. Si la IA está ocupada, se reintenta sola en pocos segundos.
  const thinking = pSay(retry ? 'Sigo con ello...' : 'Pensando...');
  thinking.classList.add('typing');
  pLastAI = Date.now();
  try {
    const ans = await askAI(pHistory);
    thinking.remove();
    pHistory.push({ role: 'assistant', content: ans });
    const { text, songs } = splitSongs(ans);
    pSay(text || 'Aquí tienes:', 'bot', songs);
  } catch (e) {
    thinking.remove();
    // Sin IA: se intenta contestar con la Wikipedia usando la pregunta tal cual
    const q = pHistory.filter(m => m.role === 'user').pop()?.content || '';
    if (!retry) { let w = ''; try { w = await wikiAnswer(q.replace(/[¿?¡!]/g, '').slice(0, 80)); } catch {} if (w) { pHistory.push({ role: 'assistant', content: w }); return pSay(w); } }
    if (e.wait && retry < 2) { const w = Math.min(e.wait, 15); const m = pSay(`Hay mucha gente preguntando. Te contesto en ${w} s.`); clearTimeout(pWaitTimer); pWaitTimer = setTimeout(() => { m.remove(); pAsk(retry + 1); }, w * 1000); return; }
    pSay(e.name === 'AbortError' ? 'Mi parte de internet va lenta ahora mismo. Pregúntamelo otra vez en un momento. Las órdenes de la app ("pon...", "volumen al 50", "mi resumen") las hago al instante.' : 'Ahora no puedo conectar con mi parte de internet. Las órdenes de la app sí las entiendo: escribe "ayuda" para verlas.');
  }
}
$('#patryckBtn').onclick = () => {
  if (!$('#pMsgs').children.length) pSay('Hola, soy PATRYCK. Pídeme una canción, una playlist o pregúntame lo que quieras de música.');
  $('#pVoice').checked = pVoiceOn(); $('#pWake').checked = wakeWanted();
  $('#patryckDlg').showModal(); if (!pQuietOpen) setTimeout(() => $('#pInput').focus(), 50);
};
$('#pVoice').onchange = e => { ls.set('cm_pvoice', e.target.checked); if (!e.target.checked) { voz()?.callar?.().catch(() => {}); try { speechSynthesis.cancel(); } catch {} } };
$('#pForm').onsubmit = e => { e.preventDefault(); const t = $('#pInput').value; $('#pInput').value = ''; pHandle(t); };
$('#pChips').onclick = e => { const c = e.target.closest('[data-say]'); if (c) pHandle(c.dataset.say); };
const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!voz()?.escuchar && !WebSR) $('#pMic').hidden = true;
$('#pMic').onclick = async () => {
  const v = voz();
  if (v?.escuchar) { wakePause(true); try { const r = await v.escuchar({ aviso: 'Habla con PATRYCK' }); if (r?.texto) pHandle(r.texto, { voice: true }); } catch {} wakePause(false); return; }
  if (!WebSR) return;
  wakePause(true);
  const sr = new WebSR(); sr.lang = 'es-ES'; sr.interimResults = false;
  $('#pMic').classList.add('on');
  sr.onresult = e => { wakePause(false); pHandle(e.results[0][0].transcript, { voice: true }); };
  sr.onend = () => { $('#pMic').classList.remove('on'); wakePause(false); };
  sr.onerror = () => { $('#pMic').classList.remove('on'); wakePause(false); toast('No te he oído bien'); };
  sr.start();
};
// ---------- "Patrick": te escucha cuando dices su nombre y te contesta hablando ----------
const WAKE_RE = /\b(?:oye |hey |ey |hola |vale )?(?:patri(?:ck|k|c|cio|que)?|patryck|patryk|patrik|batrick|padrick|patrique)\b[\s,.:]*(.*)$/;
const wakeWanted = () => ls.get('cm_wake', true);
const wake = { on: false, paused: false, sr: null, awaitUntil: 0, native: false, listener: null };
function duck(on) { duckF = on ? 0.25 : 1; applyVol(); }
function openPatryckQuiet() { if (!$('#patryckDlg').open) { pQuietOpen = true; $('#patryckBtn').click(); pQuietOpen = false; } }
function wakeHeard(text) {
  if (!text) return;
  if (wake.awaitUntil > Date.now()) { wake.awaitUntil = 0; return wakeRun(text); }
  const m = normalizeText(text).replace(/[¿?¡!]/g, '').match(WAKE_RE); if (!m) return;
  const rest = (m[1] || '').trim();
  if (rest.length > 1) return wakeRun(rest);
  wake.awaitUntil = Date.now() + 8000; duck(true); openPatryckQuiet(); pByVoice = true; pSay('Dime.');
  setTimeout(() => { if (wake.awaitUntil && Date.now() >= wake.awaitUntil - 200) { wake.awaitUntil = 0; if (!pSpeaking) duck(false); } }, 8200);
}
function wakeRun(t) { duck(true); openPatryckQuiet(); pHandle(t, { voice: true }); setTimeout(() => { if (!pSpeaking) duck(false); }, 3000); }
function paintWake(err) {
  const on = wake.on;
  document.documentElement.classList.toggle('p-listening', on && !wake.paused);
  for (const id of ['#pWake', '#setWake']) { const el = $(id); if (el) el.checked = wakeWanted(); }
  const st = $('#wakeState'); if (st) st.textContent = err ? err : on ? 'Te escucho: di "Patrick" y lo que quieras, por ejemplo "Patrick, pon Rosalía".' : wakeWanted() ? 'Se activa al tocar la pantalla.' : 'Apagado.';
  const pst = $('#pWakeState'); if (pst) pst.textContent = st ? st.textContent : '';
}
async function wakeStart() {
  if (wake.on || !wakeWanted() || document.hidden) return;
  const v = voz();
  if (v && typeof v.oirSiempre === 'function') {
    try {
      if (!wake.listener && v.addListener) {
        wake.listener = await v.addListener('oido', d => wakeHeard(d.texto || ''));
        await v.addListener('oidoError', d => { wake.on = false; paintWake(d.error === 'permiso' ? 'Sin permiso del micrófono. Dáselo en Ajustes del móvil.' : 'Este móvil no tiene reconocimiento de voz (instala o activa la app de Google).'); });
      }
      await v.oirSiempre({ activo: true }); wake.on = true; wake.native = true; paintWake();
      if (!ls.get('cm_wake_told', false)) { ls.set('cm_wake_told', true); toast('Di "Patrick" y lo que quieras: te escucho con la app abierta'); }
    } catch (e) { wake.on = false; paintWake(/permiso/i.test(e?.message || '') ? 'Sin permiso del micrófono. Dáselo en Ajustes del móvil.' : 'Este móvil no deja escuchar ahora.'); }
    return;
  }
  if (!WebSR) return paintWake('Este navegador no deja escuchar la voz. Usa Chrome o la app.');
  const sr = wake.sr = new WebSR(); sr.lang = 'es-ES'; sr.continuous = true; sr.interimResults = false;
  sr.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) wakeHeard(e.results[i][0].transcript); };
  sr.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wake.on = false; paintWake('Sin permiso del micrófono.'); } };
  sr.onend = () => { if (wake.on && !wake.paused && wake.sr === sr) setTimeout(() => { try { sr.start(); } catch {} }, 350); };
  try { sr.start(); wake.on = true; wake.native = false; paintWake(); if (!ls.get('cm_wake_told', false)) { ls.set('cm_wake_told', true); toast('Di "Patrick" y lo que quieras: te escucho con la app abierta'); } } catch { paintWake(); }
}
function wakeStop() {
  const v = voz();
  if (wake.native) v?.oirSiempre?.({ activo: false }).catch(() => {});
  const sr = wake.sr; wake.sr = null; wake.on = false; try { sr?.abort(); } catch {}
  paintWake();
}
function wakePause(p) {
  if (!wake.on || wake.paused === p) return;
  wake.paused = p;
  if (wake.native) voz()?.oirSiempre?.({ activo: !p }).catch(() => {});
  else if (p) { try { wake.sr?.abort(); } catch {} }
  else { try { wake.sr?.start(); } catch {} }
  paintWake();
}
function setWake(on) { ls.set('cm_wake', !!on); if (on) wakeStart(); else wakeStop(); paintWake(); }
$('#pWake').onchange = e => setWake(e.target.checked);
$('#setWake').onchange = e => setWake(e.target.checked);
$('#pWakeHelp').onclick = () => pSay('Di "Patrick" y lo que quieras, todo seguido: "Patrick, pon Rosalía", "Patrick, volumen al 50", "Patrick, ¿quién es Freddie Mercury?". O di solo "Patrick", espera a que conteste "Dime" y pídelo. Te escucho mientras la app está abierta.');
// Con la app escondida o con el micro del karaoke encendido se deja de escuchar, y vuelve solo
document.addEventListener('visibilitychange', () => { if (document.hidden) wakePause(true); else if (wake.on) wakePause(false); else wakeStart(); });
$('#micBtn').addEventListener('click', () => setTimeout(() => wakePause(!!engine.micOn), 900));
if (isNative()) setTimeout(wakeStart, 1500);
document.addEventListener('pointerdown', () => wakeStart(), { once: true, capture: true });
// Al pasar a la 2.9 PATRYCK vuelve a hablar en voz alta (antes venía callado)
// 3.9: el usuario quiere siempre la canción entera; si el ajuste se quedó apagado, se vuelve a encender una vez
if (!ls.get('cm_v39', false)) { ls.set('cm_v39', true); const st = settings(); if (st.fullOnly === false) { st.fullOnly = true; ls.set('cm_settings', st); } }
if (!ls.get('cm_v29', false)) { ls.set('cm_v29', true); ls.set('cm_pvoice', true); }
paintWake();
window.__cmWake = { get state() { return { on: wake.on, paused: wake.paused, native: wake.native, awaiting: wake.awaitUntil > Date.now(), duck: duckF }; }, heard: wakeHeard, start: wakeStart, stop: wakeStop };


$('#npShare').onclick = () => { if (current) shareSong(current, downloads.some(d => d.id === current.id)); else toast('Elige una canción'); };

// ---------- Idioma ----------
$('#langSel').value = ls.get('cm_lang', 'es');
setLang($('#langSel').value);
$('#langSel').onchange = e => { ls.set('cm_lang', setLang(e.target.value)); toast(LANGS[getLang()]); };

// ---------- Accesos rápidos (icono de Android y barra de tareas de Windows) ----------
function goShortcut(seccion) {
  if (!seccion) return;
  if (seccion.startsWith('importarArchivo:')) { const rest = seccion.slice(16), nl = rest.indexOf('\n'); show('import'); toast('Archivo recibido: importando'); setTimeout(() => importFileText(rest.slice(0, nl), rest.slice(nl + 1)), 400); return; }
  if (seccion.startsWith('importar:')) { const t = seccion.slice(9); show('import'); $('#linkUrl').value = (t.match(/https?:\/\/\S+/) || [t])[0]; toast('Enlace recibido: importando la lista'); setTimeout(() => importLink(t), 400); return; }
  if (seccion === 'buscar') { show('search'); setTimeout(() => $('#q')?.focus(), 80); }
  else if (seccion === 'descargadas') show('downloads');
  else if (seccion === 'libros') show('books');
  else if (seccion === 'karaoke') { if (current) openKaraChooser(current); else { show('search'); toast('Busca una canción y pulsa Karaoke'); } }
  else if (seccion === 'patryck') $('#patryckBtn').click();
}
{
  const m = location.search.match(/[?&]ir=(\w+)/) || location.hash.match(/#ir=(\w+)/);
  if (m) setTimeout(() => goShortcut(m[1]), 300);
  const bg = nativeBg();
  if (bg) {
    bg.addListener?.('ir', d => goShortcut(d?.seccion));
    bg.pendiente?.().then(r => goShortcut(r?.seccion)).catch(() => {});
  }
}

// ---------- 2.5: diseño nuevo (perfil, filtros de Inicio, "Para ti", biblioteca, carrusel y onda) ----------
let profile = ls.get('cm_profile', { name: '', photo: '' });
function profileName() { return (profile.name || rankCfg.name || '').trim(); }
function renderProfile() {
  const n = profileName(), ini = (n[0] || 'R').toUpperCase();
  for (const [img, span] of [['#avatarImg', '#avatarIni'], ['#profileImg', '#profileIni']]) {
    $(img).hidden = !profile.photo; if (profile.photo) $(img).src = profile.photo; $(span).hidden = !!profile.photo; $(span).textContent = ini;
  }
  $('#profileName').value = n;
  $('#homeHello').textContent = tr(hello()) + (n ? ', ' + n : '');
  if (v26Ready) paintHdrAvatar();
}
$('#avatarBtn').onclick = () => { renderProfile(); $('#profileDlg').showModal(); };
$('#profileName').onchange = e => { profile.name = e.target.value.trim().slice(0, 20); ls.set('cm_profile', profile); if (!rankCfg.name) { rankCfg.name = profile.name; ls.set('cm_rank', rankCfg); } renderProfile(); };
const pickProfilePhoto = async () => { const d = await pickImage(); if (!d) return; profile.photo = d; try { ls.set('cm_profile', profile); } catch { profile.photo = ''; toast('No queda espacio para más imágenes'); } renderProfile(); };
$('#profilePhoto').onclick = pickProfilePhoto; $('#profilePic').onclick = pickProfilePhoto;
$('#profileNoPhoto').onclick = () => { profile.photo = ''; ls.set('cm_profile', profile); renderProfile(); };
$('#homeLook').onclick = () => $('#lookBtn').click();
$('#homePatryck').onclick = () => $('#patryckBtn').click();
// 3.10: las dos espadas abren el combate de karaoke 1 vs 1, 2 vs 2, 3 vs 3 o 4 vs 4
$('#homeSwords').onclick = () => $('#vsDlg').showModal();
function setupVs(n) {
  $('#vsDlg').close();
  if (!current || current.missing) { show('search'); setTimeout(() => $('#q')?.focus(), 80); return toast(tr('Busca y pon una canción, y luego vuelve a tocar las espadas')); }
  if (n === 1) {
    $('#bModeTurns').checked = true;
    $('#bPlayers').innerHTML = '<input placeholder="Jugador 1" aria-label="Jugador 1"><input placeholder="Jugador 2" aria-label="Jugador 2">';
  } else {
    $('#bModeTour').checked = true;
    for (const [list, team] of [['#bTeamAList', 'A'], ['#bTeamBList', 'B']]) $(list).innerHTML = Array.from({ length: n }, (_, i) => `<input maxlength="24" placeholder="${team === 'A' ? 'Rojo' : 'Azul'} ${i + 1}" aria-label="Equipo ${team}, jugador ${i + 1}">`).join('');
  }
  battleModeUI(); openBattleDlg();
  toast(`${n} vs ${n}`);
}
$('#vsDlg').onclick = e => { const b = e.target.closest('[data-vs]'); if (b) setupVs(+b.dataset.vs); };
$('#homeBell').onclick = () => { ls.set('cm_bell_seen', bellKey()); $('#bellDot').hidden = true; $('#feedSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
const bellKey = () => (homeData.releases?.[0]?.id || '') + '|' + dayKey();
function renderBell() { $('#bellDot').hidden = !homeData.releases?.length || ls.get('cm_bell_seen', '') === bellKey(); }
// Filtros de Inicio: Todo, Nuevos artistas, Éxitos, Destacados y En directo
let homeFilter = 'all';
function applyHomeFilter() {
  document.querySelectorAll('#homeChips .chip').forEach(c => c.classList.toggle('on', c.dataset.hf === homeFilter));
  document.querySelectorAll('#view-home [data-hs]').forEach(el => { el.hidden = homeFilter !== 'all' && el.dataset.hs !== homeFilter; });
  if (homeFilter === 'live' && !liveLoaded) loadLive('pais');
  if (v26Ready) renderIrr();
}
$('#homeChips').onclick = e => { const c = e.target.closest('[data-hf]'); if (!c) return; homeFilter = c.dataset.hf; applyHomeFilter(); };
// "Para ti": tarjetas grandes con imagen y botón para empezar
function renderForYou() {
  const st = monthStats(listenHist), cards = [];
  const top = homeData.top || [];
  cards.push({ k: 'beat', t: tr('Siente el ritmo'), s: tr('Los éxitos de ahora y joyas escondidas, elegidos para ti'), img: top[0]?.artwork || top[1]?.artwork });
  if (st.top.length) cards.push({ k: 'month', t: tr('Tu mix del mes'), s: `${st.songs} ${tr('canciones que más escuchas')}`, img: artOf(st.top[0].track) });
  if (current && !current.live) cards.push({ k: 'radio', t: tr('Radio de lo que suena'), s: `${tr('Canciones como')} ${current.title}`, img: artOf(current) });
  cards.push({ k: 'live', t: tr('En directo'), s: tr('Emisoras de radio de todo el mundo'), img: '' });
  cards.push({ k: 'dj', t: tr('Sala DJ'), s: tr('Platos, pads y luces'), img: homeData.releases?.[0]?.artwork });
  $('#forYou').innerHTML = cards.map(c => `<div class="fy-card fy-${c.k}" ${c.img ? `style="--fy-img:url('${esc(c.img).replace(/'/g, '%27')}')"` : ''}><div class="fy-text"><b>${esc(c.t)}</b><span>${esc(c.s)}</span></div><button type="button" class="fy-btn" data-fy="${c.k}">${esc(tr('Empezar a escuchar'))}</button></div>`).join('');
}
$('#forYou').onclick = e => {
  const b = e.target.closest('[data-fy]'); if (!b) return; const k = b.dataset.fy;
  if (k === 'beat') $('#topPlay').click();
  if (k === 'month') $('#monthPlay').click();
  if (k === 'radio') $('#tileRadio').click();
  if (k === 'live') { homeFilter = 'live'; applyHomeFilter(); }
  if (k === 'dj') show('dj');
};
// Biblioteca: filtros y las canciones que más escuchas arriba
let libFilter = 'all', libList = [];
function renderLibrary() {
  document.querySelectorAll('#libChips .chip').forEach(c => c.classList.toggle('on', c.dataset.lf === libFilter));
  document.querySelectorAll('#plLists .lib-fav').forEach(el => el.hidden = libFilter === 'pl');
  document.querySelectorAll('#plLists .lib-pl').forEach(el => el.hidden = libFilter === 'fav');
  const seen = new Set(), recent = [];
  const src = libFilter === 'fav' ? favSections().flatMap(p => p.tracks) : libFilter === 'pl' ? playlists.filter(p => p.kind !== 'fav').flatMap(p => p.tracks) : [...listenHist].reverse().concat(favSections().flatMap(p => p.tracks));
  for (const t of src) if (t && !t.live && !seen.has(t.id)) { seen.add(t.id); recent.push({ ...t }); if (recent.length >= 12) break; }
  libList = recent;
  bindList($('#libSongs'), libList, 'search');
  if (!libList.length) $('#libSongs').innerHTML = '';
}
$('#libChips').onclick = e => { const c = e.target.closest('[data-lf]'); if (!c) return; if (c.dataset.lf === 'dl') return show('downloads'); libFilter = c.dataset.lf; renderLibrary(); };
// Reproductor: carátulas de la anterior y la siguiente a los lados, y barra en forma de onda
function renderSides() {
  const prevT = qi > 0 ? queue[qi - 1] : null, nextT = queue[qi + 1] || null;
  for (const [id, t] of [['#npPrevArt', prevT], ['#npNextArt', nextT]]) { const b = $(id); b.classList.toggle('empty', !t); b.querySelector('img').src = t ? artOf(t) : 'icons/icon-192.png'; }
  buildWave(current);
}
$('#npPrevArt').onclick = () => { if (qi > 0) prev(); };
$('#npNextArt').onclick = () => { if (queue[qi + 1]) next(); };
const WAVE_N = 56;
let waveFor = null, waveOn = -1;
function buildWave(t) {
  const key = t ? t.id : '';
  if (waveFor === key && $('#npWave').children.length) return; waveFor = key; waveOn = -1;
  let h = 2166136261; for (const ch of key || 'cantamusica') h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const bars = [];
  for (let i = 0; i < WAVE_N; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; const env = 0.55 + 0.45 * Math.sin(Math.PI * i / WAVE_N); bars.push(Math.round(18 + env * (h % 82))); }
  $('#npWave').innerHTML = bars.map(v => `<i style="height:${v}%"></i>`).join('');
}
function tickWave() {
  if ($('#nowPlaying').hidden || !document.documentElement.classList.contains('bar-onda')) return;
  const d = player.duration || 0, c = player.currentTime || 0;
  const n = d && isFinite(d) ? Math.round((c / d) * WAVE_N) : 0;
  if (n === waveOn) return; waveOn = n;
  [...$('#npWave').children].forEach((b, i) => b.classList.toggle('on', i < n));
}
renderProfile(); applyHomeFilter();
// ---------- 2.6: volumen, fusión DJ, resumen, irresistibles, estilos, regalos de racha, QR, colaborar y mezcla de gustos ----------
// Volumen en pantalla. En Android mueve el volumen de música del móvil (como los botones laterales).
let volLevel = ls.get('cm_vol', 1);
var duckF = 1;
const volPlugin = () => nativeBg();
function volPaint(v) {
  const pc = Math.round(v * 100);
  for (const id of ['npVol', 'miniVolRange']) if (+$('#' + id).value !== pc) $('#' + id).value = pc;
  $('#npVolTxt').textContent = $('#miniVolTxt').textContent = pc + '%';
  $('#npMute').classList.toggle('on', pc === 0);
  document.querySelectorAll('#npVol,#miniVolRange').forEach(r => r.style.setProperty('--vol', pc + '%'));
}
// Volumen que se aplica a la propia canción (en Android lo hace el sistema y aquí se deja en 1)
function elVol() { return (volPlugin() ? 1 : volLevel) * duckF; }
function applyVol() {
  const v = elVol();
  if (engine.songNode && engine.master) { engine.master.gain.value = v; audio.volume = 1; yt.volume = v; }
  else player.volume = v;
}
let volSend = 0;
async function setVol(v, fromUser = true) {
  volLevel = Math.max(0, Math.min(1, v)); volPaint(volLevel);
  const sp = volPlugin();
  if (sp) { clearTimeout(volSend); volSend = setTimeout(() => sp.volumen?.({ nivel: volLevel }).catch(() => {}), 60); }
  else { ls.set('cm_vol', volLevel); applyVol(); }
  if (fromUser && volLevel > 0) volBefore = volLevel;
}
let volBefore = volLevel || 1;
async function readVol() {
  const sp = volPlugin();
  if (sp?.volumen) { try { const r = await sp.volumen({}); volLevel = r.nivel; } catch {} }
  volPaint(volLevel);
}
$('#npVol').oninput = e => setVol(+e.target.value / 100);
$('#miniVolRange').oninput = e => setVol(+e.target.value / 100);
$('#npMute').onclick = () => setVol(volLevel > 0 ? 0 : (volBefore || 0.7), false);
$('#volBtn').onclick = () => { const b = $('#miniVol'); b.hidden = !b.hidden; $('#volBtn').classList.toggle('on', !b.hidden); if (!b.hidden) readVol(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) readVol(); });
readVol(); applyVol();

// Sala DJ: fusionar la que suena con la siguiente los segundos que elijas
function renderFuse() {
  $('#djFuseSecs').value = xfade.secs; $('#djFuseTxt').textContent = xfade.secs + ' s';
  $('#djFuseAuto').checked = xfade.on;
  $('#djFuseNote').textContent = mode === 'yt' ? tr('Las canciones de YouTube no se pueden fusionar: YouTube no deja tocar su sonido.') : '';
}
$('#djFuseSecs').oninput = e => { xfade.secs = +e.target.value; ls.set('cm_xfade', xfade); renderFuse(); renderSound?.(); };
$('#djFuseAuto').onchange = e => { xfade.on = e.target.checked; ls.set('cm_xfade', xfade); renderSound?.(); toast(xfade.on ? `${tr('Fusión al pasar de canción')}: ${xfade.secs} s` : 'Fusión desactivada'); };
async function fuseNow() {
  if (!player.hasSource || audio.paused && mode === 'audio' && !audio.currentSrc) return toast('Pon una canción para fusionarla con la siguiente');
  if (mode !== 'audio') return toast('Las canciones de YouTube no se pueden fusionar: YouTube no deja tocar su sonido.');
  if (crossing) return;
  if (qi >= queue.length - 1 && repeat !== 'all') return toast('No hay siguiente canción en la cola. Añade una con "Siguiente".');
  toast(`${tr('Fusionando')} ${xfade.secs} s`);
  await startCrossfade();
}
$('#djFuseNow').onclick = fuseNow;
document.querySelector('.tabs')?.addEventListener('click', () => setTimeout(renderFuse, 50));
renderFuse();

// Resumen del año y de los meses: se cuenta para siempre cuántas veces suena cada canción
let statsSt = ls.get('cm_stats', null);
if (!statsSt?.songs) { statsSt = statsFromHistory(listenHist); ls.set('cm_stats', statsSt); }
function countStat(t) { statsSt = addStat(statsSt, t); ls.set('cm_stats', statsSt); }
let statSecs = 0;
setInterval(() => {
  if (!current || current.live || !player.hasSource || player.paused) return;
  statSecs += 5;
  if (statSecs >= 30) { statsSt = addListenTime(statsSt, statSecs); statSecs = 0; ls.set('cm_stats', statsSt); }
}, 5000);
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ymName = ym => ym === 'all' ? tr('desde el principio') : ym.length === 4 ? ym : `${tr(MONTHS_ES[+ym.slice(5) - 1])} ${ym.slice(0, 4)}`;
let wrapPeriod = String(new Date().getFullYear()), wrapData = null;
function openWrap(period) {
  if (period) wrapPeriod = period;
  const per = periods(statsSt);
  const year = String(new Date().getFullYear()), ym = monthKey();
  const ys = [...new Set([year, ...per.years])], ms = [...new Set([ym, ...per.months])].slice(0, 12);
  $('#wrapPeriods').innerHTML = `<button type="button" class="chip ${wrapPeriod === 'all' ? 'on' : ''}" data-p="all">${tr('Desde siempre')}</button>` + ys.map(y => `<button type="button" class="chip ${y === wrapPeriod ? 'on' : ''}" data-p="${y}">${tr('Año')} ${y}</button>`).join('')
    + ms.map(m => `<button type="button" class="chip ${m === wrapPeriod ? 'on' : ''}" data-p="${m}">${esc(cap1(ymName(m)))}</button>`).join('');
  const s = wrapData = summary(statsSt, wrapPeriod);
  const name = wrapPeriod === 'all' ? tr('desde el principio') : wrapPeriod.length === 4 ? `${tr('tu año')} ${wrapPeriod}` : ymName(wrapPeriod);
  if (!s.plays) {
    $('#wrapBody').innerHTML = `<p class="hint">${esc(tr('Todavía no hay música en'))} ${esc(name)}. ${esc(tr('Lo que escuches irá saliendo aquí.'))}</p>`;
  } else {
    const t1 = s.top[0], maxM = Math.max(...s.months.map(m => m.plays), 1);
    $('#wrapBody').innerHTML = `
      <div class="wrap-hero" style="--w-img:url('${esc(artOf(t1.track))}')"><span>${esc(tr('Tu canción número 1 de'))} ${esc(name)}</span><b>${esc(t1.track.title)}</b><em>${esc(t1.track.artist || '')}</em><strong>${t1.plays} ${esc(tr('veces'))}</strong></div>
      <div class="wrap-stats">
        <div><b>${s.minutes}</b><span>${esc(tr('minutos escuchando'))}</span></div>
        <div><b>${s.plays}</b><span>${esc(tr('reproducciones'))}</span></div>
        <div><b>${s.songs}</b><span>${esc(tr('canciones distintas'))}</span></div>
        <div><b>${esc(s.artists[0]?.name || '-')}</b><span>${esc(tr('tu artista favorito'))}</span></div>
      </div>
      ${wrapExtrasHTML(s, name)}
      ${wrapPeriod.length === 4 && s.months.length ? `<h4>${esc(tr('Mes a mes'))}</h4><div class="wrap-bars">${s.months.map(m => `<div title="${m.plays}"><i style="height:${Math.round(m.plays / maxM * 100)}%"></i><span>${esc(tr(MONTHS_ES[+m.ym.slice(5) - 1]).slice(0, 3))}</span></div>`).join('')}</div>${s.topMonth ? `<p class="hint">${esc(tr('Tu mes con más música'))}: ${esc(ymName(s.topMonth.ym))}</p>` : ''}` : ''}
      <h4>${esc(tr('Las veces que escuchas cada canción'))}</h4>
      <ol class="wrap-top">${s.top.slice(0, 50).map((x, i) => `<li data-w="${i}"><span class="pos">${i + 1}</span><img src="${esc(artOf(x.track))}" alt="" loading="lazy"><div><b>${esc(x.track.title)}</b><span>${esc(x.track.artist || '')}</span></div><em class="plays">${x.plays} ${esc(tr(x.plays === 1 ? 'vez' : 'veces'))}</em><button class="round-play" data-wp="${i}" aria-label="${esc(tr('Reproducir'))} ${esc(x.track.title)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button></li>`).join('')}</ol>
      <h4>${esc(tr('Tus artistas'))}</h4>
      <ol class="wrap-art">${s.artists.slice(0, 10).map(a => `<li><b>${esc(a.name)}</b><span>${a.n} ${esc(tr('veces'))}</span></li>`).join('')}</ol>`;
  }
  if (!$('#wrapDlg').open) $('#wrapDlg').showModal();
}
$('#wrapPeriods').onclick = e => { const c = e.target.closest('[data-p]'); if (c) openWrap(c.dataset.p); };
$('#wrapBody').onclick = e => { const b = e.target.closest('[data-wp]'); if (!b || !wrapData) return; $('#wrapDlg').close(); playQueue(wrapData.top.map(x => x.track), +b.dataset.wp); };
$('#wrapPlay').onclick = () => { if (!wrapData?.top.length) return toast('Todavía no hay música en este resumen'); $('#wrapDlg').close(); playQueue(wrapData.top.slice(0, 50).map(x => x.track), 0); };
$('#wrapList').onclick = () => {
  if (!wrapData?.top.length) return toast('Todavía no hay música en este resumen');
  const name = `${tr('Resumen')} ${wrapPeriod.length === 4 ? wrapPeriod : ymName(wrapPeriod)}`;
  const old = playlists.find(p => p.name === name);
  if (old) { old.tracks = wrapData.top.slice(0, 50).map(x => x.track); store.save(playlists); } else createPlaylist(name, wrapData.top.slice(0, 50).map(x => x.track));
  renderPlaylists(); toast(`${tr('Playlist guardada')}: ${name}`);
};
$('#wrapShare').onclick = async () => {
  const s = wrapData; if (!s?.plays) return toast('Todavía no hay música en este resumen');
  const name = ymName(wrapPeriod);
  const text = `${tr('Mi resumen de RITMO')} (${name}): ${s.minutes} ${tr('minutos')}, ${s.plays} ${tr('reproducciones')}. ${tr('Número 1')}: ${s.top[0].track.title} - ${s.top[0].track.artist} (${s.top[0].plays} ${tr('veces')}). ${tr('Artista favorito')}: ${s.artists[0]?.name || '-'}.`;
  window.__lastShare = { text };
  const share = window.Capacitor?.Plugins?.Share;
  try { if (share && isNative()) await share.share({ title: 'RITMO', text }); else if (navigator.share) await navigator.share({ title: 'RITMO', text }); else { await navigator.clipboard.writeText(text); toast('Resumen copiado'); } } catch {}
};
$('#tileWrap').onclick = () => openWrap();

// ---------- 3.6: estado musical, tu año como libro, máquina del tiempo, trivial, tiquet y cartas ----------
function wrapExtrasHTML(s, name) {
  const st = soundStatus(s), book = yearBook(s), tm = timeMachine(statsSt);
  return `<div class="wrap-cards">
    ${st ? `<div class="wrap-card st-${st.id}"><span>${esc(tr('Tu estado musical'))}</span><b>${esc(tr(st.name))}</b><p>${esc(st.text)}</p></div>` : ''}
    ${book ? `<div class="wrap-card book"><span>${esc(tr('Si'))} ${esc(name)} ${esc(tr('fuera un libro'))}</span><b>"${esc(book.title)}"</b><p>${book.chapters.map(esc).join('<br>')}</p></div>` : ''}
  </div>
  ${tm.length > 1 ? `<h4>${esc(tr('Máquina del tiempo'))}</h4><p class="hint">${esc(tr('Así ha cambiado tu gusto'))}</p><ol class="wrap-tm">${tm.map(x => `<li><em>${esc(cap1(ymName(x.period)))}</em><b>${esc(x.artist || '-')}</b><span>${esc(x.song?.title || '')} · ${x.plays} ${esc(tr('veces'))}</span></li>`).join('')}</ol>` : ''}
  <div class="wrap-tools"><button type="button" class="btn" id="wrapQuiz">${esc(tr('Trivial de tu música'))}</button><button type="button" class="btn" id="wrapReceipt">${esc(tr('Tiquet de escucha'))}</button><button type="button" class="btn" id="wrapCards">${esc(tr('Cartas de artista'))}</button></div>
  <div id="wrapExtra" class="wrap-extra"></div>`;
}
let quiz = null;
function paintQuiz() {
  const box = $('#wrapExtra');
  if (quiz.i >= quiz.qs.length) { box.innerHTML = `<div class="quiz-end"><b>${quiz.ok} ${tr('de')} ${quiz.qs.length}</b><p>${quiz.ok === quiz.qs.length ? tr('¡Te conoces de memoria!') : quiz.ok >= quiz.qs.length / 2 ? tr('Nada mal, conoces tu música.') : tr('Tu música te ha pillado por sorpresa.')}</p><button type="button" class="btn small" id="quizAgain">${tr('Otra vez')}</button></div>`; return; }
  const q = quiz.qs[quiz.i];
  box.innerHTML = `<div class="quiz"><p class="hint">${tr('Pregunta')} ${quiz.i + 1} ${tr('de')} ${quiz.qs.length}</p><b>${esc(tr(q.q))}</b><div class="quiz-opts">${q.options.map(o => `<button type="button" class="btn" data-qa="${esc(o)}">${esc(q.month ? cap1(ymName(o)) : o)}</button>`).join('')}</div></div>`;
}
$('#wrapDlg').addEventListener('click', async e => {
  if (e.target.closest('#wrapQuiz') || e.target.closest('#quizAgain')) { const qs = yearTrivia(wrapData); if (!qs.length) return toast(tr('Escucha un poco más de música para jugar')); quiz = { qs, i: 0, ok: 0 }; paintQuiz(); $('#wrapExtra').scrollIntoView?.({ block: 'nearest' }); return; }
  const a = e.target.closest('[data-qa]');
  if (a && quiz) {
    const q = quiz.qs[quiz.i], good = a.dataset.qa === q.right; if (good) quiz.ok++;
    a.classList.add(good ? 'good' : 'bad');
    if (!good) $(`#wrapExtra [data-qa="${CSS.escape(q.right)}"]`)?.classList.add('good');
    $('#wrapExtra').querySelectorAll('[data-qa]').forEach(b => b.disabled = true);
    setTimeout(() => { quiz.i++; paintQuiz(); }, 900); return;
  }
  if (e.target.closest('#wrapReceipt')) return showReceipt();
  if (e.target.closest('#wrapCards')) return showArtistCards();
  const sv = e.target.closest('[data-saveimg]');
  if (sv) { const c = $(`#${sv.dataset.saveimg}`); const blob = await new Promise(r => c.toBlob(r, 'image/png')); window.__lastImg = { name: sv.dataset.name, size: blob?.size || 0 }; await saveBlob(blob, sv.dataset.name); }
});
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function showReceipt() {
  const r = listeningReceipt(wrapData, cap1(ymName(wrapPeriod))); if (!r) return toast(tr('Todavía no hay música en este resumen'));
  const W = 600, H = 330 + r.items.length * 44, c = document.createElement('canvas'); c.width = W; c.height = H; c.id = 'receiptCv';
  const g = c.getContext('2d'); g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fbfaf5'; for (let x = 0; x < W; x += 20) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 10, H - 10); g.lineTo(x + 20, H); g.fillStyle = '#2b2140'; g.fill(); }
  g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.font = 'bold 40px monospace'; g.fillText('RITMO', W / 2, 60);
  g.font = '20px monospace'; g.fillText(tr('TIQUET DE ESCUCHA'), W / 2, 92); g.fillText(r.label.toUpperCase(), W / 2, 120);
  const dash = y => { g.textAlign = 'left'; g.fillText('-'.repeat(46), 24, y); };
  dash(150); g.textAlign = 'left'; g.font = 'bold 20px monospace'; g.fillText(tr('CANCIÓN'), 24, 178); g.textAlign = 'right'; g.fillText(tr('VECES'), W - 24, 178);
  g.font = '20px monospace';
  r.items.forEach((it, i) => { const y = 218 + i * 44; g.textAlign = 'left'; const t = `${String(it.n).padStart(2, '0')} ${it.name}`; g.fillText(t.length > 38 ? t.slice(0, 37) + '…' : t, 24, y); g.textAlign = 'right'; g.fillText(String(it.qty), W - 24, y); });
  let y = 218 + r.items.length * 44; dash(y - 14);
  g.font = 'bold 22px monospace'; g.textAlign = 'left'; g.fillText(tr('TOTAL REPRODUCCIONES'), 24, y + 18); g.textAlign = 'right'; g.fillText(String(r.total), W - 24, y + 18);
  g.font = '20px monospace'; g.textAlign = 'left'; g.fillText(tr('MINUTOS'), 24, y + 48); g.textAlign = 'right'; g.fillText(String(r.minutes), W - 24, y + 48);
  g.textAlign = 'center'; g.fillText(`${tr('GRACIAS POR ESCUCHAR')} · ${r.code}`, W / 2, y + 86);
  $('#wrapExtra').innerHTML = ''; c.className = 'receipt-cv'; $('#wrapExtra').append(c);
  $('#wrapExtra').insertAdjacentHTML('beforeend', `<div class="row"><button type="button" class="btn primary" data-saveimg="receiptCv" data-name="tiquet-ritmo.png">${tr('Guardar o compartir el tiquet')}</button></div>`);
}
function showArtistCards() {
  const s = wrapData; if (!s?.artists?.length) return toast(tr('Todavía no hay música en este resumen'));
  const box = $('#wrapExtra'); box.innerHTML = '<div class="acards"></div>';
  const tot = s.artists.reduce((a, x) => a + x.n, 0);
  s.artists.slice(0, 3).forEach((a, i) => {
    const c = document.createElement('canvas'); c.width = 360; c.height = 500; c.id = `acard${i}`; c.className = 'acard-cv';
    const g = c.getContext('2d'); const pal = [['#ffcf4a', '#ff7a18'], ['#c9d6ff', '#8a9bd6'], ['#e8a36b', '#9c5b2f']][i];
    const grd = g.createLinearGradient(0, 0, 360, 500); grd.addColorStop(0, pal[0]); grd.addColorStop(1, pal[1]);
    g.fillStyle = grd; roundRect(g, 0, 0, 360, 500, 28); g.fill();
    g.fillStyle = 'rgba(20,10,40,.85)'; roundRect(g, 18, 18, 324, 464, 20); g.fill();
    g.fillStyle = pal[0]; g.font = 'bold 120px sans-serif'; g.textAlign = 'center'; g.fillText(`#${i + 1}`, 180, 170);
    g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; const nm = a.name.length > 16 ? a.name.slice(0, 15) + '…' : a.name; g.fillText(nm, 180, 250);
    g.font = '22px sans-serif'; g.fillStyle = '#ddd';
    const songsOf = s.top.filter(x => x.track.artist === a.name);
    g.fillText(`${a.n} ${tr('reproducciones')}`, 180, 305); g.fillText(`${Math.round(a.n / tot * 100)} % ${tr('de tu música')}`, 180, 340);
    g.fillText(`${songsOf.length} ${tr(songsOf.length === 1 ? 'canción distinta' : 'canciones distintas')}`, 180, 375);
    g.font = 'italic 20px sans-serif'; g.fillStyle = pal[0]; const fav = songsOf[0]?.track.title || ''; g.fillText(fav.length > 26 ? fav.slice(0, 25) + '…' : fav, 180, 420);
    g.font = 'bold 18px sans-serif'; g.fillStyle = '#fff'; g.fillText(`RITMO · ${cap1(ymName(wrapPeriod))}`, 180, 462);
    const wrap = document.createElement('div'); wrap.className = 'acard'; wrap.append(c);
    wrap.insertAdjacentHTML('beforeend', `<button type="button" class="btn small" data-saveimg="acard${i}" data-name="carta-${i + 1}-${a.name.replace(/[^\w]+/g, '-').slice(0, 20)}.png">${tr('Guardar')}</button>`);
    box.firstChild.append(wrap);
  });
}
window.__cmWrap36 = { open: openWrap, setStats(st) { statsSt = st; ls.set('cm_stats', st); }, get data() { return wrapData; }, get quiz() { return quiz; } };


// Tus canciones irresistibles (3 veces o más en el último mes)
let irrList = [];
function renderIrr() {
  irrList = irresistible(listenHist).map(x => ({ ...x.track, plays: x.plays }));
  $('#irrSec').hidden = !irrList.length || homeFilter !== 'all';
  if (irrList.length) { bindList($('#homeIrr'), irrList.slice(0, 6), 'search'); $('#homeIrr').querySelectorAll('li.track').forEach((li, i) => { const d = li.querySelector('.c-dur'); if (d) d.textContent = `${irrList[i].plays}x`; }); }
}
$('#irrPlay').onclick = () => irrList.length && playQueue(irrList.slice(), 0);

// Estilos destacados
let genreList = [];
async function renderGenres() {
  if (genreList.length) return;
  try {
    genreList = (await genres()).slice(0, 16);
    $('#homeGenres').innerHTML = genreList.map((g, i) => `<button class="genre-card" data-g="${i}" style="--g-img:url('${esc(g.picture)}')"><b>${esc(g.name)}</b></button>`).join('');
  } catch { $('#homeGenres').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
}
$('#homeGenres').onclick = async e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const g = genreList[+b.dataset.g];
  $('#artistName').textContent = g.name; $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Cargando...'))}</p>`; $('#artistDlg').showModal();
  artistNow = null;
  try { artistList = await genreTop(g.id); bindList($('#artistTracks'), artistList, 'search'); }
  catch { $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
};

// Racha infinita: cada 500 días seguidos, un regalo
let giftCfg = ls.get('cm_gifts', { got: [], fx: '' });
function applyGiftFx() { ['confeti', 'aurora', 'estrellas'].forEach(x => document.documentElement.classList.toggle('fx-' + x, giftCfg.fx === x)); }
function renderGiftLine() {
  const cur = streakAlive(streak, dayKey());
  $('#streakGift').textContent = `${tr('Regalo en')} ${daysToGift(cur)} ${tr('días')}`;
}
function giveGift(n) {
  const g = giftFor(n);
  if (!giftCfg.got.includes(g.id)) giftCfg.got.push(g.id);
  ls.set('cm_gifts', giftCfg); renderGiftFx();
  giveChips(500, 'Regalo de racha');
  $('#giftTitle').textContent = `${n * GIFT_EVERY} ${tr('días seguidos')}`;
  $('#giftText').textContent = `${tr('Te has ganado un regalo')}: ${tr(g.name)}, ${tr('un efecto para el fondo de la app')}, ${tr('y 500 fichas')}.`;
  $('#giftUse').onclick = () => { giftCfg.fx = g.id; ls.set('cm_gifts', giftCfg); applyGiftFx(); renderGiftFx(); $('#giftDlg').close(); toast('Efecto puesto. Lo puedes quitar en Ajustes'); };
  $('#giftDlg').showModal();
}
const GIFT_NAMES = { confeti: 'Lluvia de confeti', aurora: 'Luces de aurora', estrellas: 'Cielo de estrellas' };
function renderGiftFx() {
  $('#giftFxBox').hidden = !giftCfg.got.length;
  $('#giftFxRow').innerHTML = [['', 'Sin efecto'], ...giftCfg.got.map(id => [id, GIFT_NAMES[id]])].map(([id, n]) => `<button type="button" class="chip ${giftCfg.fx === id ? 'on' : ''}" data-fx="${id}">${esc(tr(n))}</button>`).join('');
}
$('#giftFxRow').onclick = e => { const c = e.target.closest('[data-fx]'); if (!c) return; giftCfg.fx = c.dataset.fx; ls.set('cm_gifts', giftCfg); applyGiftFx(); renderGiftFx(); };
applyGiftFx(); renderGiftFx();

// Compartir con código y QR (canción, lista colaborativa y gustos)
let shApply = null;
function openShare({ title, hint, qr, code, inTitle, inHint, apply }) {
  $('#shTitle').textContent = tr(title); $('#shHint').textContent = tr(hint);
  $('#shOut').value = code || qr;
  try {
    if (typeof qrcode !== 'function' || qr.length > 2900) throw new Error('grande');
    const q = qrcode(0, 'L'); q.addData(qr, 'Byte'); q.make();
    $('#shQr').innerHTML = q.createSvgTag({ cellSize: 3, margin: 3, scalable: true });
  } catch { $('#shQr').innerHTML = `<p class="hint">${esc(tr('No cabe en un QR: usa "Copiar" o "Enviar".'))}</p>`; }
  $('#shInBox').hidden = !apply; shApply = apply || null;
  if (apply) { $('#shInTitle').textContent = tr(inTitle); $('#shInHint').textContent = tr(inHint || ''); $('#shIn').value = ''; }
  $('#shareDlg').showModal();
}
$('#shCopy').onclick = async () => { const c = $('#shOut').value; window.__copiedCode = c; try { await navigator.clipboard.writeText(c); } catch { $('#shOut').select(); document.execCommand?.('copy'); } toast('Copiado'); };
$('#shSend').onclick = async () => {
  const text = $('#shOut').value, share = window.Capacitor?.Plugins?.Share; window.__lastShare = { text };
  try { if (share && isNative()) await share.share({ title: 'RITMO', text }); else if (navigator.share) await navigator.share({ title: 'RITMO', text }); else $('#shCopy').click(); } catch {}
};
$('#shApply').onclick = () => { const c = $('#shIn').value.trim(); if (!c) return toast('Pega aquí el código CM1...'); shApply?.(c); };
function scanQR(dlg, video, done) {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return toast('Este móvil no lee QR desde la app: abre la cámara del móvil o Google Lens, copia el texto y pégalo aquí');
  (async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; video.hidden = false; await video.play();
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      const stop = () => { stream.getTracks().forEach(x => x.stop()); video.hidden = true; };
      const t0 = Date.now();
      const loop = async () => {
        if (!dlg.open || Date.now() - t0 > 30000) return stop();
        try { const r = await det.detect(video); if (r[0]?.rawValue) { stop(); return done(r[0].rawValue); } } catch {}
        setTimeout(loop, 400);
      };
      loop();
    } catch { toast('No se pudo abrir la cámara'); }
  })();
}
$('#shScan').onclick = () => scanQR($('#shareDlg'), $('#shCam'), v => { $('#shIn').value = v; shApply?.(v); });

// QR de una canción: con la cámara de cualquier móvil se abre la canción; con RITMO se añade y suena
const SONG_LIST = 'Canciones que te pasan';
async function openSongQr(t) {
  if (!t) return toast('Pon una canción primero');
  const link = songLink(t);
  const code = await encodeLists([{ name: SONG_LIST, tracks: [t] }]);
  openShare({ title: 'Pasar la canción', hint: `${t.title}${t.artist ? ' - ' + t.artist : ''}. ${tr('Tu compañero escanea el QR con la cámara del móvil y se abre la canción. Si tiene RITMO, puede pegar el código en "Pasar listas" y se le añade.')}`, qr: link || code, code: link ? `${link}\n${code}` : code });
}
$('#npQr').onclick = () => openSongQr(current);
// Lo que se escanea o se pega puede ser un enlace de canción (YouTube o Deezer)
async function songFromLink(text) {
  const yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/|music\.youtube\.com\/watch\?v=)([\w-]{11})/.exec(text);
  if (yt) return { id: 'yt:' + yt[1], videoId: yt[1], title: 'YouTube', artist: '', source: 'YouTube', full: true };
  const dz = /deezer\.com\/(?:[a-z]{2}\/)?track\/(\d+)/.exec(text);
  if (dz) { try { const r = await fetch('https://api.deezer.com/track/' + dz[1]); const j = await r.json(); if (j?.id) return dzTrack(j); } catch {} }
  return null;
}

// Lista colaborativa: el código de una sola lista; lo que te devuelva tu amigo se junta sin repetir
$('#plCollab').onclick = async () => {
  const pl = openPl; if (!pl) return;
  pl.collab = true; store.save(playlists);
  const code = await encodeLists([pl]);
  openShare({
    title: 'Lista colaborativa', hint: `"${pl.name}". ${tr('Pasa este código o QR a tus amigos: lo pegan en "Pasar listas", añaden sus canciones y te devuelven su código. Al pegarlo aquí se juntan con las tuyas sin repetir.')}`,
    qr: code, code, inTitle: 'Lo que te devuelve tu amigo', inHint: 'Pega su código de esta lista o lee su QR.',
    apply: async c => {
      try {
        const inc = (await decodeLists(c)).map(x => ({ ...x, name: pl.name, kind: undefined }));
        const r = mergeLists(playlists, inc.slice(0, 1));
        store.save(playlists); openPlaylist(pl.id); $('#shIn').value = '';
        toast(`${r.songs} ${tr('canciones nuevas en')} "${pl.name}"`);
      } catch { toast('Ese código no es de RITMO'); }
    },
  });
};

// Mezcla con amigos: junta tus canciones favoritas con las de tus amigos en una lista
function myTaste() {
  const all = summary(statsSt, String(new Date().getFullYear())).top.map(x => x.track);
  const fav = playlists.filter(p => p.kind === 'fav').flatMap(p => p.tracks);
  return blendTastes([all, fav], 30);
}
async function openBlend() {
  const me = profile.name || rankCfg.name || tr('Yo');
  const mine = myTaste();
  const code = await encodeLists([{ name: `${tr('Gustos de')} ${me}`, tracks: mine }]);
  openShare({
    title: 'Mezcla con amigos', hint: mine.length ? 'Este es el código de tus gustos (tus canciones más escuchadas y favoritas). Pásaselo a tus amigos y pega aquí el suyo: se crea una lista que mezcla los gustos de todos.' : 'Escucha algunas canciones o marca favoritas para tener tus gustos. Ya puedes pegar el código de un amigo.',
    qr: code, code, inTitle: 'El código de tu amigo', inHint: 'Puedes pegar varios códigos, uno detrás de otro.',
    apply: async c => {
      try {
        const codes = c.match(/CM[01][A-Za-z0-9_-]+/g) || [];
        if (!codes.length) throw new Error();
        const friends = []; const names = [];
        for (const x of codes) { const l = (await decodeLists(x))[0]; if (l) { friends.push(l.tracks); names.push(l.name.replace(/^(Gustos de|Taste of|Gostos de|Goûts de)\s*/i, '')); } }
        const mix = blendTastes([myTaste(), ...friends], 60);
        const name = `${tr('Mezcla')}: ${me} + ${names.join(' + ')}`.slice(0, 60);
        const old = playlists.find(p => p.name === name);
        if (old) { old.tracks = mix; old.blend = true; store.save(playlists); } else { const p = createPlaylist(name, mix); p.blend = true; store.save(playlists); }
        renderPlaylists(); $('#shareDlg').close();
        toast(`${tr('Lista creada')}: ${name} (${mix.length} ${tr('canciones')})`);
        window.__lastBlend = name;
      } catch { toast('Ese código no es de RITMO'); }
    },
  });
}
$('#tileBlend').onclick = openBlend;

// Mejores álbumes, mejores playlists, cuentas a seguir y podcasts
let bestAlbumsL = [], bestPls = [], followSug = [], podL = [], podNow = null, podEps = [];
let follows = ls.get('cm_follow', []);
async function renderTops() {
  const off = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`;
  if (!bestAlbumsL.length) try { bestAlbumsL = await topAlbums(); $('#bestAlbums').innerHTML = bestAlbumsL.map((a, i) => homeCard(a.artwork, `${a.rank}. ${a.title}`, a.artist, `data-ba="${i}"`)).join('') || off; } catch { $('#bestAlbums').innerHTML = off; }
  if (!bestPls.length) try { bestPls = await topPlaylists(); $('#bestPlaylists').innerHTML = bestPls.map((p, i) => homeCard(p.picture, p.title, `${p.count} ${tr('canciones')}`, `data-bp="${i}"`)).join('') || off; } catch { $('#bestPlaylists').innerHTML = off; }
  if (!podL.length) try { podL = await topPodcasts(); paintPods(); } catch { $('#podList').innerHTML = off; }
  renderFollows();
}
function paintPods() { $('#podList').innerHTML = podL.map((p, i) => homeCard(p.picture, p.title, p.author || '', `data-pod="${i}"`)).join('') || `<p class="hint">${esc(tr('No he encontrado podcasts con ese nombre.'))}</p>`; }
$('#bestAlbums').onclick = e => { const b = e.target.closest('[data-ba]'); if (!b) return; const a = bestAlbumsL[+b.dataset.ba]; openAlbum({ albumId: a.id, album: a.title, artist: a.artist, artwork: a.artwork }).then(() => show('search')); };
$('#bestPlaylists').onclick = async e => {
  const b = e.target.closest('[data-bp]'); if (!b) return; const p = bestPls[+b.dataset.bp];
  artistNow = null; $('#artistName').textContent = p.title; $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Cargando...'))}</p>`; $('#artistDlg').showModal();
  try { artistList = await playlistTracks(p.id); bindList($('#artistTracks'), artistList, 'search'); } catch { $('#artistTracks').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
};
async function renderFollows(force) {
  const names = monthStats(listenHist).artists.map(a => a.name);
  const seed = names.length ? names : (homeData.artists || []).slice(0, 2).map(a => a.name);
  if (!seed.length) return;
  if (!followSug.length || force) { try { followSug = await suggestFollows(seed, follows); } catch { followSug = []; } }
  const list = followSug.filter(a => !follows.some(f => f.id === a.id));
  $('#followList').innerHTML = list.length ? list.map(a => `<div class="follow-card"><button class="fc-pic" data-fa="${a.id}"><img src="${esc(a.picture || 'icons/icon-192.png')}" alt="" loading="lazy" onerror="this.src='icons/icon-192.png'"></button><b>${esc(a.name)}</b><span>${esc(a.why.startsWith('Parecido a ') ? tr('Parecido a') + ' ' + a.why.slice(11) : tr(a.why))}</span><button class="btn small primary" data-follow="${a.id}">${esc(tr('Seguir'))}</button></div>`).join('') : `<p class="hint">${esc(tr('Ya sigues a todos los que te recomiendo. Escucha más música y saldrán otros.'))}</p>`;
}
$('#followList').onclick = e => {
  const f = e.target.closest('[data-follow]'), p = e.target.closest('[data-fa]');
  if (f) { const a = followSug.find(x => String(x.id) === f.dataset.follow); if (!a) return; follows.push({ id: a.id, name: a.name, picture: a.picture }); ls.set('cm_follow', follows); homeData.feedArtists = null; renderFollows(); renderFeed(); toast(`${tr('Sigues a')} ${a.name}. ${tr('Sus novedades saldrán en tu feed.')}`); }
  else if (p) { const a = followSug.find(x => String(x.id) === p.dataset.fa); if (a) openArtist(a); }
};
function renderFollowed() {
  $('#followed').innerHTML = follows.length ? follows.map(a => `<li><img src="${esc(a.picture || 'icons/icon-192.png')}" alt=""><b>${esc(a.name)}</b><button class="btn small" data-unf="${a.id}">${esc(tr('Dejar de seguir'))}</button></li>`).join('') : `<li class="hint">${esc(tr('Todavía no sigues a nadie.'))}</li>`;
}
$('#followMine').onclick = () => { renderFollowed(); $('#followDlg').showModal(); };
$('#followed').onclick = e => { const b = e.target.closest('[data-unf]'); if (!b) return; follows = follows.filter(f => String(f.id) !== b.dataset.unf); ls.set('cm_follow', follows); renderFollowed(); renderFollows(); homeData.feedArtists = null; };
$('#podForm').onsubmit = async e => {
  e.preventDefault(); const q = $('#podQ').value.trim(); if (!q) return;
  $('#podList').innerHTML = `<p class="hint">${esc(tr('Buscando...'))}</p>`;
  try { podL = await searchPodcasts(q); paintPods(); } catch { $('#podList').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
};
$('#podList').onclick = async e => {
  const b = e.target.closest('[data-pod]'); if (!b) return; podNow = podL[+b.dataset.pod];
  $('#podName').textContent = podNow.title; $('#podAuthor').textContent = podNow.author || ''; $('#podEpisodes').innerHTML = `<p class="hint">${esc(tr('Cargando...'))}</p>`; $('#podDlg').showModal();
  try {
    podEps = await podcastEpisodes(podNow);
    if (podEps.length) bindList($('#podEpisodes'), podEps, 'search'); else $('#podEpisodes').innerHTML = `<p class="hint">${esc(tr('Este podcast no tiene episodios que se puedan escuchar aquí.'))}</p>`;
  } catch { $('#podEpisodes').innerHTML = `<p class="hint">${esc(tr('Sin conexión ahora mismo. Vuelve a intentarlo con internet.'))}</p>`; }
};
$('#podPlay').onclick = () => { if (podEps.length) { $('#podDlg').close(); playQueue(podEps.slice(), 0); } };

// ---------- 2.7: diseño compacto como la imagen (barra corta, reproductor de una línea y cabecera redonda) ----------
const uiFull = () => ls.get('cm_ui', 'compacta') === 'completa';
function applyUi() {
  document.documentElement.classList.toggle('ui-compacta', !uiFull());
  $('#uiFull').checked = $('#uiFull2').checked = uiFull();
  const v = document.querySelector('.view.active')?.id?.slice(5) || 'home';
  $('#navMore').classList.toggle('active', !uiFull() && !['home', 'search', 'playlists', 'settings'].includes(v));
}
for (const id of ['#uiFull', '#uiFull2']) $(id).onchange = e => { ls.set('cm_ui', e.target.checked ? 'completa' : 'compacta'); applyUi(); toast(e.target.checked ? 'Ahora ves todos los botones abajo' : 'Diseño compacto, como la imagen'); };
$('#navMore').onclick = () => $('#moreDlg').showModal();
$('#moreDlg .more-grid').onclick = e => {
  const b = e.target.closest('[data-go]'); if (!b) return; const g = b.dataset.go; $('#moreDlg').close();
  if (g === 'wrap') return openWrap();
  if (g === 'streaks') return openStreaks();
  if (g === 'premium') return openPremium();
  if (g === 'pet') return openPet();
  if (g === 'car') return openCar();
  if (g === 'twin') return openTwin();
  if (g === 'podcasts' || g === 'live') { show('home'); homeFilter = g; applyHomeFilter(); return; }
  show(g);
};
$('#hdrAvatar').onclick = () => $('#avatarBtn').click();
function paintHdrAvatar() {
  const img = $('#hdrAvatar img'), sp = $('#hdrAvatar span');
  img.hidden = !profile.photo; if (profile.photo) img.src = profile.photo; sp.hidden = !!profile.photo; sp.textContent = (profileName()[0] || 'R').toUpperCase();
}
paintHdrAvatar();
// Al actualizar desde una versión anterior, se pone una vez el diseño nuevo (los colores guardados de antes lo tapaban)
if (ls.get('cm_design', 0) < 27) {
  const upgrade = localStorage.getItem('cm_look') || localStorage.getItem('cm_history') || localStorage.getItem('cm_buttons');
  if (upgrade) {
    Object.assign(lookCfg, { theme: 'morado', bg: '', text: '', size: 100 }); saveLook();
    Object.assign(pbCfg, { style: 'clasico', play: '', acc: '', auto: 'fijo' }); saveButtons();
    Object.assign(thumbCfg, { shape: 'onda', fill: 'color', fillColor: '' }); ls.set('cm_thumb', thumbCfg); applyThumb();
    ls.set('cm_preset', ''); npStyle = 'clasico'; ls.set('cm_npstyle', 'clasico'); applyNpStyle();
    ls.set('cm_ui', 'compacta');
    if (ls.get('cm_startview', 'home') !== 'home') ls.set('cm_startview', 'home');
    window.__designUpgraded = true;
  }
  ls.set('cm_design', 27);
}
applyUi();
var v26Ready = true;
renderGiftLine(); renderIrr(); renderGenres(); renderTops();

// Ajustes: personalizar a mano
const lookTo = sel => { openLook(); setTimeout(() => $(sel)?.scrollIntoView({ block: 'center' }), 60); };
$('#custBg').onclick = () => lookTo('#lookBgs');
$('#custIcon').onclick = () => $('#iconCard').scrollIntoView({ block: 'start', behavior: 'smooth' });
$('#custThemes').onclick = () => lookTo('#lookPresets');
$('#custCovers').onclick = () => lookTo('#coverAnim');
$('#custPlayer').onclick = () => lookTo('#npStyles');
$('#custColors').onclick = () => lookTo('#lookThemes');
$('#coversMove').checked = ls.get('cm_covermove', false);
const applyCoversMove = () => document.documentElement.classList.toggle('covers-move', !!ls.get('cm_covermove', false));
$('#coversMove').onchange = e => { ls.set('cm_covermove', e.target.checked); applyCoversMove(); if (e.target.checked && coverAnim === 'none') { coverAnim = 'flota'; ls.set('cm_coveranim', coverAnim); applyCoverAnim(); } };
applyCoversMove();

// Pantalla con la que empieza la app (Inicio por defecto)
{
  const sv = ls.get('cm_startview', 'home');
  const hasShortcut = /[?&#]ir=/.test(location.search + location.hash);
  if (!hasShortcut) {
    if (sv === 'player') { show('home'); if (current) openNowPlaying(); }
    else show(['home', 'search', 'playlists', 'downloads', 'karaoke', 'dj'].includes(sv) ? sv : 'home');
  }
}
window.__cm = { get lastResults() { return lastResults; }, playQueue: (l, i) => playQueue(l, i), mediaAction, applyUi, renderTops, renderFollows, get follows() { return follows; }, openWrap, get stats() { return statsSt; }, set stats(v) { statsSt = v; }, fuseNow, renderFuse, giveGift, openSongQr, openBlend, setVol, get volLevel() { return volLevel; }, songFromLink, renderIrr, renderGenres, get giftCfg() { return giftCfg; }, renderStats, renderLibrary, renderForYou, get profile() { return profile; }, get homeFilter() { return homeFilter; }, get history() { return listenHist; }, get streak() { return streak; }, get chips() { return chipsSt; }, playNext, startRadio, openCode, applyCode, playPad, applyPreset, get npStyle() { return npStyle; }, renderHome, homeData, trackListen, updateKeepOn, writeAutoBackup, scheduleAutoBackup, get lookCfg() { return lookCfg; }, openLook, askName, mixer, openMixer, get pbCfg() { return pbCfg; }, applyButtons, songButtons, pHandle, shareSong, songLink, notifySong, goShortcut, setLang, get books() { return books; }, applyBackground, get bgCfg() { return bgCfg; }, syncMedia, setPip, get pipActive() { return pipActive; }, get playlists() { return playlists; }, get games() { return games; }, openNowPlaying, quality, xfade, get crossing() { return crossing; }, eqState: () => eqState, get downloads() { return downloads; }, player, get queue() { return queue; }, get qi() { return qi; }, next, prev, setSleep, sleep, get battle() { return battle; }, get lyricLines() { return lyricLines; }, scorer, engine, playQueue, show };

$('#onlyDl').checked = ls.get('cm_onlydl', false);
$('#onlyDl').onchange = e => { ls.set('cm_onlydl', e.target.checked); if ($('#q').value.trim()) $('#searchForm').requestSubmit(); };

// 3.1: al escribir, el cuadro de texto se mantiene a la vista aunque se abra el teclado
document.addEventListener('focusin', e => {
  const t = e.target; if (!t.matches?.('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea')) return;
  // Solo si el teclado lo ha tapado de verdad; si se ve, no se mueve nada
  setTimeout(() => { try { const vv = window.visualViewport, r = t.getBoundingClientRect(), h = vv ? vv.height : innerHeight; if (document.activeElement === t && (r.bottom > h - 8 || r.top < 0)) t.scrollIntoView({ block: 'center' }); } catch {} }, 350);
});
window.visualViewport?.addEventListener('resize', () => {
  const vv = window.visualViewport; document.documentElement.style.setProperty('--kb', Math.max(0, innerHeight - vv.height) + 'px');
});

// ---------- 3.1: rachas y premium (de momento sin cobro: se consigue con la racha, las fichas y códigos) ----------
let premium = ls.get('cm_premium', { until: 0, log: [], used: [], claimed: 0 });
// 3.10: el usuario quita el premium: todo queda abierto para todos (temas incluidos) y no se ofrece nada de pago
const NO_PREMIUM = true;
document.documentElement.classList.add('sin-premium');
const isPremium = () => NO_PREMIUM || premiumOn(premium);
function savePremium() { ls.set('cm_premium', premium); paintPremium(); }
function grantPremium(days, why) { premium = { ...addPremium(premium, days, why), claimed: premium.claimed || 0, used: premium.used || [], promo: premium.promo }; savePremium(); toast(`Premium activado ${days} días (${why})`); }
function paintPremium() {
  const on = isPremium(); document.documentElement.classList.toggle('is-premium', on);
  $('#hdrAvatar').classList.toggle('prem', on);
  const left = premiumDaysLeft(premium);
  for (const el of document.querySelectorAll('.prem-state')) el.textContent = on ? `Premium activo: te quedan ${left} ${left === 1 ? 'día' : 'días'}` : 'Ahora tienes la versión gratis';
  if (!on && THEMES[lookCfg.theme]?.premium) { lookCfg.theme = 'morado'; saveLook?.(); }
}
function openStreaks() {
  const cur = streakAlive(streak, dayKey()), best = streak?.best || 0;
  const due = streakPrizesDue(best, premium.claimed || 0);
  $('#stkCur').textContent = cur; $('#stkBest').textContent = best; $('#stkTotal').textContent = streak?.total || 0;
  const target = (Math.floor(best / STREAK_PRIZE_EVERY) + 1) * STREAK_PRIZE_EVERY;
  $('#stkNext').textContent = due ? '¡Tienes un premio esperando!' : `Próximo premio a los ${target} días seguidos: te faltan ${Math.max(1, target - cur)} días`;
  $('#stkBar').value = (best % STREAK_PRIZE_EVERY) / STREAK_PRIZE_EVERY * 100;
  $('#stkPrize').hidden = !due; $('#stkPrizeN').textContent = due > 1 ? `${due} premios` : '1 premio';
  $('#stkChips').textContent = chipsSt.chips;
  $('#stkSwap').disabled = chipsSt.chips < CHIPS_FOR_PREMIUM;
  $('#stkSwapNote').textContent = chipsSt.chips < CHIPS_FOR_PREMIUM ? `Te faltan ${CHIPS_FOR_PREMIUM - chipsSt.chips} fichas` : `Puedes cambiar ${Math.floor(chipsSt.chips / CHIPS_FOR_PREMIUM) * CHIPS_PREMIUM_DAYS} días de premium`;
  paintPremium();
  if (!$('#streakDlg').open) $('#streakDlg').showModal();
}
function claimPrize(kind) {
  if (!streakPrizesDue(streak?.best || 0, premium.claimed || 0)) return toast('Todavía no hay premio: sigue con tu racha');
  premium.claimed = (premium.claimed || 0) + 1;
  if (kind === 'premium') grantPremium(PRIZE_PREMIUM_DAYS, `racha de ${premium.claimed * STREAK_PRIZE_EVERY} días`);
  else { ls.set('cm_premium', premium); chipsSt = award(chipsSt, PRIZE_CHIPS, 'Premio de racha'); ls.set('cm_chips', chipsSt); toast(`${PRIZE_CHIPS} fichas para ti`); }
  openStreaks(); renderStats?.();
}
$('#stkTakePrem').onclick = () => claimPrize('premium');
$('#stkTakeChips').onclick = () => claimPrize('chips');
$('#stkSwap').onclick = () => {
  if (chipsSt.chips < CHIPS_FOR_PREMIUM) return toast(`Necesitas ${CHIPS_FOR_PREMIUM} fichas`);
  chipsSt = award(chipsSt, -CHIPS_FOR_PREMIUM, 'Cambio por premium'); ls.set('cm_chips', chipsSt);
  grantPremium(CHIPS_PREMIUM_DAYS, `${CHIPS_FOR_PREMIUM} fichas`); openStreaks(); renderStats?.();
};
$('#stkPremium').onclick = () => { $('#streakDlg').close(); openPremium(); };
// El código de promoción de regalo: uno por móvil, vale 6 días de premium
function promoGift() { if (!premium.promo) { premium.promo = makePromoCode(PROMO_DAYS); ls.set('cm_premium', premium); } return premium.promo; }
function openPremium() {
  $('#promoGift').textContent = promoGift();
  $('#promoGiftUsed').hidden = !(premium.used || []).includes(readPromoCode(premium.promo)?.id);
  $('#promoIn').value = ''; paintPremium();
  if (!$('#premiumDlg').open) $('#premiumDlg').showModal();
}
function redeemCode(raw) {
  const c = readPromoCode(raw);
  if (!c) return toast('Ese código no es válido. Revisa que esté bien escrito (RITMO-XXXXXX-XXXXXX)');
  premium.used ||= [];
  if (premium.used.includes(c.id)) return toast('Ese código ya se ha usado en este móvil');
  premium.used.push(c.id); grantPremium(c.days, 'código ' + c.code); openPremium();
}
$('#promoForm').onsubmit = e => { e.preventDefault(); redeemCode($('#promoIn').value); };
$('#promoUseGift').onclick = () => redeemCode(promoGift());
$('#promoCopy').onclick = async () => { if (await copyText(promoGift())) toast('Código copiado'); };
$('#premBuy').onclick = () => toast('El pago todavía no está activo. De momento consigue premium gratis con la racha, las fichas o un código.');
$('#premToStreaks').onclick = () => { $('#premiumDlg').close(); openStreaks(); };
paintPremium();
window.__cmPrem = { get premium() { return premium; }, set premium(v) { premium = v; savePremium(); }, isPremium, grantPremium, redeemCode, openStreaks, openPremium, claimPrize, get chips() { return chipsSt; }, set chips(v) { chipsSt = v; ls.set('cm_chips', v); }, set streak(v) { streak = v; ls.set('cm_streak', v); } };


// ---------- 3.5: serenata de cumpleaños de PATRYCK ----------
const bdayCfg = () => ls.get('cm_bday', null);   // { day, month }
const bdayToInput = c => c ? `2000-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}` : '';
function setBday(v) {
  const m = String(v || '').match(/^\d{4}-(\d{2})-(\d{2})$/);
  ls.set('cm_bday', m ? { month: +m[1], day: +m[2] } : null);
  $('#profileBday').value = $('#setBday').value = bdayToInput(bdayCfg());
  if (m) toast(tr('Apuntado. Ese día PATRYCK te canta al abrir la app'));
  checkBirthday();
}
$('#profileBday').value = $('#setBday').value = bdayToInput(bdayCfg());
$('#profileBday').onchange = e => setBday(e.target.value);
$('#setBday').onchange = e => setBday(e.target.value);
let bdayAudio = null, bdayStop = null;
function confetti(box, n = 60) {
  const cols = ['#f72585', '#ffd166', '#4cc9f0', '#a855f7', '#80ed99'];
  box.innerHTML = Array.from({ length: n }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};animation-duration:${2.5 + Math.random() * 2.5}s;animation-delay:${Math.random() * 1.5}s"></i>`).join('');
}
function openBirthday(test = false) {
  const name = profile?.name || '';
  $('#bdayTitle').textContent = `${tr('¡Feliz cumpleaños')}${name ? ', ' + name : ''}!`;
  $('#bdayText').textContent = test ? tr('Así sonará el día de tu cumpleaños.') : tr('PATRYCK te ha preparado una serenata. ¿Te la canta ahora?');
  $('#bdayLyr').hidden = true; $('#bdayLater').hidden = test; $('#bdayNo').hidden = test;
  confetti($('#bdayDlg .bday-confetti'));
  if (!$('#bdayDlg').open) $('#bdayDlg').showModal();
}
async function singBirthday() {
  const name = profile?.name || '';
  const lines = birthdayLyrics(name), box = $('#bdayLyr');
  box.hidden = false; box.innerHTML = `<span>${esc(tr('Atención...'))}</span>`;
  const wasPlaying = !player.paused; if (wasPlaying) player.pause();
  pSpeak(`${tr('¡Feliz cumpleaños')}${name ? ', ' + name : ''}! ${tr('Esta va por ti')}.`);
  await new Promise(r => setTimeout(r, 2600));
  const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC(); bdayAudio = ctx;
  const beat = 0.6; let t0 = ctx.currentTime + 0.1, t = t0;
  const master = ctx.createGain(); master.gain.value = 0.22; master.connect(ctx.destination);
  const starts = [];
  BIRTHDAY_TUNE.forEach(([f, b], i) => {
    starts[i] = t - t0;
    for (const [mul, type, vol] of [[1, 'triangle', 1], [2, 'sine', 0.25]]) {
      const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.value = f * mul;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.03); gn.gain.exponentialRampToValueAtTime(0.001, t + b * beat * 0.95);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + b * beat);
    }
    t += b * beat;
  });
  const timers = BIRTHDAY_LINES_AT.map((ni, li) => setTimeout(() => { box.innerHTML = `<span>${esc(lines[li])}</span>`; }, starts[ni] * 1000 + 100));
  const end = setTimeout(() => {
    box.innerHTML = `<span>${esc(tr('¡Que cumplas muchos más!'))}</span>`; confetti($('#bdayDlg .bday-confetti'), 80);
    pSpeak(tr('¡Que cumplas muchos más! Y ahora, a celebrarlo con música.'));
    try { ctx.close(); } catch { }
    if (wasPlaying) setTimeout(() => player.play()?.catch?.(() => { }), 3500);
  }, (t - t0) * 1000 + 400);
  bdayStop = () => { timers.forEach(clearTimeout); clearTimeout(end); try { ctx.close(); } catch { } };
  window.__bdaySung = (window.__bdaySung || 0) + 1;
  const y = new Date().getFullYear(); const st = ls.get('cm_bday_state', {}); if (isBirthday(bdayCfg())) ls.set('cm_bday_state', { ...st, year: y, done: true });
}
$('#bdaySing').onclick = () => singBirthday();
$('#bdayLater').onclick = () => { ls.set('cm_bday_state', { year: new Date().getFullYear(), snoozeUntil: Date.now() + 2 * 36e5 }); $('#bdayDlg').close(); toast(tr('Vale, te la canto dentro de 2 horas')); };
$('#bdayNo').onclick = () => { ls.set('cm_bday_state', { year: new Date().getFullYear(), done: true }); $('#bdayDlg').close(); toast(tr('De acuerdo. ¡Feliz cumpleaños igualmente!')); };
$('#bdayDlg').addEventListener('close', () => bdayStop?.());
$('#bdayTry').onclick = () => openBirthday(true);
function checkBirthday() { if (serenadeDue(bdayCfg(), ls.get('cm_bday_state', {}))) setTimeout(() => { if (!document.querySelector('dialog[open]')) openBirthday(false); }, 1500); }
checkBirthday();
setInterval(() => { if (!document.hidden && !$('#bdayDlg').open) checkBirthday(); }, 10 * 60e3);
window.__cmBday = { openBirthday, singBirthday, checkBirthday };

// ---------- 3.5: mascota virtual ----------
let pet = ls.get('cm_pet', null);   // { type, name, born, fedAt, pettedAt, show }
const savePet = () => ls.set('cm_pet', pet);
let petBubbleT = 0;
function petSay(text, ms = 3500) { const b = $('#petBubble'); b.textContent = text; b.hidden = false; clearTimeout(petBubbleT); petBubbleT = setTimeout(() => { b.hidden = true; }, ms); }
function paintPet() {
  const box = $('#petBox'), playing = document.documentElement.classList.contains('is-playing');
  const mood = petMood(pet, Date.now(), playing);
  box.hidden = !pet || pet.show === false || document.body.classList.contains('np-open');
  if (pet) { box.querySelector('.pet-svg').innerHTML = petSVG(pet.type, mood); box.setAttribute('aria-label', pet.name || PETS[pet.type]?.name || 'Mascota'); }
  $('#petCardState').textContent = pet ? `${pet.name || PETS[pet.type].name} · ${PETS[pet.type].name}` : tr('Elige un animal, ponle nombre y te acompaña mientras escuchas música.');
  if ($('#petDlg').open) paintPetDlg();
}
function paintPetDlg() {
  const cur = pet?.type || 'gato';
  $('#petPick').innerHTML = Object.entries(PETS).map(([k, p]) => `<button type="button" data-pet="${k}" class="${k === cur ? 'on' : ''}"><span class="mini">${petSVG(k, 'feliz')}</span>${esc(tr(p.name))}</button>`).join('');
  $('#petBig').innerHTML = petSVG(cur, petMood(pet || { born: Date.now() }, Date.now(), true));
  if (document.activeElement !== $('#petName')) $('#petName').value = pet?.name || '';
  const hunger = pet ? petHunger(pet) : 0;
  $('#petStats').textContent = pet ? `${tr('Hambre')}: ${hunger}% · ${tr('Con contigo desde')} ${new Date(pet.born).toLocaleDateString()}` : tr('Elige un animal y escribe su nombre.');
  $('#petShow').checked = pet?.show !== false;
  $('#petRemove').hidden = !pet;
}
function openPet() { paintPetDlg(); $('#petDlg').showModal(); }
$('#petOpen').onclick = openPet;
$('#petPick').onclick = e => {
  const b = e.target.closest('[data-pet]'); if (!b) return;
  const name = $('#petName').value.trim();
  pet = { ...(pet || { born: Date.now(), fedAt: Date.now() }), type: b.dataset.pet, name: name || pet?.name || '', show: pet?.show !== false };
  savePet(); paintPet(); paintPetDlg();
  if (!pet.name) setTimeout(() => $('#petName').focus(), 50);
};
$('#petName').oninput = e => { if (!pet) pet = { type: 'gato', born: Date.now(), fedAt: Date.now(), show: true }; pet.name = e.target.value.trim().slice(0, 16); savePet(); paintPet(); };
$('#petFeed').onclick = () => { if (!pet) return toast(tr('Primero elige tu mascota')); pet.fedAt = Date.now(); pet.pettedAt = Date.now(); savePet(); paintPet(); petSay(petPhrase(pet, 'comida')); toast(`${pet.name || tr('Tu mascota')}: ${petPhrase(pet, 'comida')}`); };
$('#petPlay').onclick = () => { if (!pet) return toast(tr('Primero elige tu mascota')); $('#petDlg').close(); petJump(); petSay(petPhrase(pet, 'toque')); };
$('#petShow').onchange = e => { if (!pet) return; pet.show = e.target.checked; savePet(); paintPet(); };
$('#petRemove').onclick = () => { if (!confirm(tr('¿Seguro que quieres quitar la mascota?'))) return; pet = null; savePet(); paintPet(); paintPetDlg(); };
function petJump() { const b = $('#petBox'); b.classList.remove('jump'); void b.offsetWidth; b.classList.add('jump'); setTimeout(() => b.classList.remove('jump'), 600); }
$('#petBox').onclick = () => {
  if (!pet) return; pet.pettedAt = Date.now(); savePet(); petJump();
  const mood = petMood(pet, Date.now(), document.documentElement.classList.contains('is-playing'));
  petSay(petPhrase(pet, mood === 'hambre' ? 'hambre' : mood === 'dormido' ? 'dormido' : 'toque')); paintPet();
};
// Arrastrarla para ponerla donde quieras
(() => {
  const box = $('#petBox'); let drag = null;
  box.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, l: box.offsetLeft, t: box.offsetTop, moved: false }; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true; if (drag.moved) { box.style.left = Math.max(0, Math.min(innerWidth - 74, drag.l + dx)) + 'px'; box.style.top = Math.max(0, Math.min(innerHeight - 80, drag.t + dy)) + 'px'; box.style.bottom = 'auto'; } });
  box.addEventListener('pointerup', e => { if (drag?.moved) { e.preventDefault(); box.addEventListener('click', ev => ev.stopImmediatePropagation(), { once: true, capture: true }); } drag = null; });
})();
let petLastSong = null;
setInterval(() => {
  if (!pet || document.hidden) return; paintPet();
  if (current && current.id !== petLastSong && !player.paused) { petLastSong = current.id; if (Math.random() < 0.6) petSay(petPhrase(pet, 'cancion', current.title)); }
  else if (petHunger(pet) > 70 && Math.random() < 0.05) petSay(petPhrase(pet, 'hambre'));
}, 4000);
paintPet();
window.__cmPet = { get pet() { return pet; }, paintPet, openPet };

// ---------- 3.5: modo fiesta (votar con amigos en el mismo móvil) ----------
const party = { players: ls.get('cm_party_players', []), mode: null, q: '', options: [], votes: [], turn: 0, used: [], board: {}, tracks: [] };
function partyShow(sec) { for (const id of ['partyPlayers', 'partyVote', 'partyResult']) $('#' + id).hidden = id !== sec; }
function paintPartyPlayers() {
  $('#partyList').innerHTML = party.players.map((n, i) => `<span class="chip">${esc(n)}<button type="button" data-del="${i}" aria-label="Quitar">x</button></span>`).join('') || `<span class="hint">${esc(tr('Todavía no hay nadie'))}</span>`;
}
function openParty() { partyShow('partyPlayers'); paintPartyPlayers(); $('#partyMsg').textContent = ''; $('#partyDlg').showModal(); }
const partyAdd = () => { const n = $('#partyName').value.trim().slice(0, 16); if (!n) return; if (party.players.includes(n)) return toast(tr('Ese nombre ya está')); party.players.push(n); ls.set('cm_party_players', party.players); $('#partyName').value = ''; paintPartyPlayers(); $('#partyName').focus(); };
$('#partyAdd').onclick = partyAdd;
$('#partyName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); partyAdd(); } });
$('#partyList').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; party.players.splice(+b.dataset.del, 1); ls.set('cm_party_players', party.players); paintPartyPlayers(); };
const PARTY_GAMES = { guess: 'Adivina la canción', echo: 'Eco musical', rain: 'Lluvia de notas', pitch: 'Canta la nota', beat: 'Al ritmo' };
function partyRound(mode) {
  if (party.players.length < 2) { $('#partyMsg').textContent = tr('Hacen falta al menos 2 personas para votar.'); return; }
  party.mode = mode; party.votes = []; party.turn = 0;
  if (mode === 'who') { party.q = pickQuestion(party.used); party.used.push(party.q); party.options = [...party.players]; }
  if (mode === 'sing') { party.q = tr('¿Quién canta mejor?'); party.options = [...party.players]; }
  if (mode === 'song') {
    const pool = [...(queue || []), ...(lastResults || [])].filter(t => t && !t.missing);
    const seen = new Set(), pick = [];
    for (const t of pool.sort(() => Math.random() - 0.5)) { if (seen.has(t.id)) continue; seen.add(t.id); pick.push(t); if (pick.length === 4) break; }
    if (pick.length < 2) { $('#partyMsg').textContent = tr('Busca canciones o pon una lista antes, para tener entre qué votar.'); return; }
    party.tracks = pick; party.q = tr('¿Qué canción suena ahora?'); party.options = pick.map(t => `${t.title}${t.artist ? ' - ' + t.artist : ''}`);
  }
  if (mode === 'game') { party.q = tr('¿A qué minijuego jugamos?'); party.options = Object.values(PARTY_GAMES).map(tr); }
  partyNextTurn();
}
function partyNextTurn() {
  partyShow('partyVote'); $('#partyQ').textContent = party.q;
  $('#partyWho').textContent = party.players[party.turn]; $('#partyTurn').hidden = false; $('#partyOpts').hidden = true;
  $('#partyProg').textContent = `${tr('Votos')}: ${party.votes.length} ${tr('de')} ${party.players.length}`;
}
$('#partyReady').onclick = () => {
  $('#partyTurn').hidden = true; $('#partyOpts').hidden = false;
  const me = party.players[party.turn];
  $('#partyOpts').innerHTML = party.options.map((o, i) => ((party.mode === 'who' || party.mode === 'sing') && o === me && party.players.length > 2) ? '' : `<button type="button" class="btn" data-vote="${i}">${esc(o)}</button>`).join('');
};
$('#partyOpts').onclick = e => {
  const b = e.target.closest('[data-vote]'); if (!b) return;
  party.votes.push(+b.dataset.vote); party.turn++;
  if (party.turn < party.players.length) partyNextTurn(); else partyResults();
};
function partyResults() {
  const r = tallyVotes(party.options, party.votes);
  partyShow('partyResult'); $('#partyRQ').textContent = party.q;
  const order = party.options.map((o, i) => i).sort((a, b) => r.count[b] - r.count[a]);
  $('#partyBars').innerHTML = order.map(i => `<div class="bar ${r.winners.includes(i) ? 'win' : ''}"><i style="width:${r.pct[i]}%"></i><span><b>${esc(party.options[i])}</b><em>${r.count[i]} ${r.count[i] === 1 ? tr('voto') : tr('votos')}</em></span></div>`).join('');
  const wn = r.winners.map(i => party.options[i]);
  $('#partyWin').textContent = !wn.length ? tr('Nadie ha votado') : wn.length > 1 ? `${tr('Empate')}: ${wn.join(' y ')}` : party.mode === 'who' ? `${wn[0]}, ${tr('¡te ha tocado!')}` : party.mode === 'sing' ? `${tr('Canta mejor')}: ${wn[0]}` : `${tr('Gana')}: ${wn[0]}`;
  if (party.mode === 'who') for (const w of wn) party.board[w] = (party.board[w] || 0) + 1;
  if (party.mode === 'sing') { party.voice = party.voice || {}; for (const w of wn) party.voice[w] = (party.voice[w] || 0) + 1; }
  const board = Object.entries(party.board).sort((a, b) => b[1] - a[1]);
  const voice = Object.entries(party.voice || {}).sort((a, b) => b[1] - a[1]);
  $('#partyBoard').textContent = [board.length ? `${tr('Marcador de la fiesta')}: ${board.map(([n, c]) => `${n} ${c}`).join(' · ')}` : '', voice.length ? `${tr('Mejor voz')}: ${voice.map(([n, c]) => `${n} ${c}`).join(' · ')}` : ''].filter(Boolean).join(' | ');
  const act = $('#partyAction'); act.hidden = true;
  if (wn.length && party.mode === 'song') { act.hidden = false; act.textContent = tr('Poner la ganadora'); act.onclick = () => { const t = party.tracks[r.winners[Math.floor(Math.random() * r.winners.length)]]; playQueue([t, ...party.tracks.filter(x => x !== t)], 0); toast(`${tr('Suena')}: ${t.title}`); }; }
  if (wn.length && party.mode === 'game') { act.hidden = false; act.textContent = tr('Jugar a la ganadora'); act.onclick = () => { const key = Object.keys(PARTY_GAMES)[r.winners[0]]; $('#partyDlg').close(); show('games'); document.querySelector(`#gameMenu [data-game="${key}"]`)?.click(); }; }
  window.__partyLast = { r, winners: wn };
}
$('#partyDlg').addEventListener('click', e => { const b = e.target.closest('[data-pmode]'); if (b) partyRound(b.dataset.pmode); });
$('#partyAgain').onclick = () => partyRound(party.mode);
$('#partyBack').onclick = () => { partyShow('partyPlayers'); paintPartyPlayers(); };
window.__cmParty = { party, openParty, partyRound };
