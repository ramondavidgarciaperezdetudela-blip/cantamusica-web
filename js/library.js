// Exportar e importar la biblioteca: copias completas, listas en CSV / M3U / texto y etiquetas de tus MP3

const csvCell = v => /[",;\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');

// CSV con las mismas columnas que entienden TuneMyMusic y Soundiiz para pasarla a Spotify, Amazon, etc.
export function playlistToCSV(p) {
  const rows = [['Track name', 'Artist name', 'Album', 'Duration (s)']];
  for (const t of p.tracks) rows.push([t.title, t.artist, t.album || '', t.duration || '']);
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function playlistToTXT(p) { return p.tracks.map(t => `${t.artist ? t.artist + ' - ' : ''}${t.title}`).join('\n') + '\n'; }

// M3U: lo abren VLC, Winamp, reproductores de Android y la propia RITMO
export function playlistToM3U(p) {
  const lines = ['#EXTM3U', `#PLAYLIST:${p.name}`];
  for (const t of p.tracks) {
    lines.push(`#EXTINF:${Math.round(t.duration || -1)},${t.artist ? t.artist + ' - ' : ''}${t.title}`);
    lines.push(t.local ? `${(t.artist ? t.artist + ' - ' : '') + t.title}.mp3` : (t.stream || t.videoId && `https://www.youtube.com/watch?v=${t.videoId}` || ''));
  }
  return lines.join('\n') + '\n';
}

export function parseM3U(text) {
  const out = []; let pending = null;
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const inf = l.match(/^#EXTINF:(-?\d+)[^,]*,(.*)$/);
    if (inf) {
      const name = inf[2].trim(); const m = name.match(/^(.+?)\s+-\s+(.+)$/);
      pending = { artist: m ? m[1] : '', title: m ? m[2] : name, duration: Math.max(0, +inf[1]) };
      continue;
    }
    if (l.startsWith('#')) continue;
    if (!pending) {
      const base = decodeURIComponent(l.split(/[\\/]/).pop()).replace(/\.\w+$/, '').replace(/_/g, ' ');
      const m = base.match(/^(?:\d+\s*[-.]\s*)?(.+?)\s+-\s+(.+)$/);
      pending = { artist: m ? m[1] : '', title: m ? m[2] : base };
    }
    out.push({ ...pending, ...(/^https:\/\//.test(l) ? { url: l } : {}) });
    pending = null;
  }
  return out;
}

// Copia completa de la biblioteca. Con includeAudio, tu música va dentro del archivo.
export const BACKUP_FORMAT = 'cantamusica-backup';
export function buildBackup({ playlists, downloads, recordings, customArt, settings }, audio = {}) {
  return {
    format: BACKUP_FORMAT, version: 1, created: new Date().toISOString(),
    playlists, downloads, recordings: recordings || [], customArt: customArt || {},
    settings: { shuffle: settings?.shuffle, repeat: settings?.repeat },
    audio,   // id -> data:audio/...;base64,...
  };
}

// Junta una copia con lo que ya hay sin duplicar listas ni canciones
export function mergeBackup(state, backup) {
  if (!backup || backup.format !== BACKUP_FORMAT) throw new Error('Este archivo no es una copia de RITMO');
  const stats = { playlists: 0, songs: 0, files: 0 };
  const playlists = state.playlists.map(p => ({ ...p, tracks: [...p.tracks] }));
  for (const bp of backup.playlists || []) {
    const same = playlists.find(p => p.name === bp.name && (p.kind || 'normal') === (bp.kind || 'normal'));
    if (same) {
      for (const t of bp.tracks) if (!same.tracks.some(x => x.id === t.id)) { same.tracks.push(t); stats.songs++; }
    } else { playlists.push({ ...bp, id: bp.id + '-' + Date.now().toString(36) }); stats.playlists++; stats.songs += bp.tracks.length; }
  }
  const downloads = [...state.downloads];
  for (const d of backup.downloads || []) if (!downloads.some(x => x.id === d.id) && (backup.audio?.[d.id] || !d.local)) { downloads.push(d); }
  stats.files = Object.keys(backup.audio || {}).length;
  const recordings = [...state.recordings];
  for (const r of backup.recordings || []) if (backup.audio?.[r.id] && !recordings.some(x => x.id === r.id)) recordings.push(r);
  return { playlists, downloads, recordings, customArt: { ...backup.customArt, ...state.customArt }, stats };
}

// Lee título, artista, álbum y carátula de un MP3 (etiquetas ID3v2.3 / 2.4)
export function readID3(buf) {
  const b = new Uint8Array(buf);
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;
  const ver = b[3];
  const syncsafe = (i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const size = syncsafe(6);
  const out = {};
  let p = 10;
  if (b[5] & 0x40) p += ver === 4 ? syncsafe(10) : ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13]) + 4;
  const decText = (arr) => {
    const enc = arr[0], data = arr.subarray(1);
    let s;
    if (enc === 1 || enc === 2) s = new TextDecoder(enc === 2 ? 'utf-16be' : 'utf-16').decode(data);
    else s = new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(data);
    return s.replace(/\u0000+$/, '').replace(/^﻿/, '').trim();
  };
  while (p + 10 <= Math.min(b.length, size + 10)) {
    const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const len = ver === 4 ? syncsafe(p + 4) : ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]);
    const body = b.subarray(p + 10, p + 10 + len);
    if (id === 'TIT2') out.title = decText(body);
    if (id === 'TPE1') out.artist = decText(body);
    if (id === 'TALB') out.album = decText(body);
    if (id === 'APIC' && !out.picture) {
      const enc = body[0]; let i = 1;
      while (body[i] !== 0 && i < body.length) i++;
      const mime = new TextDecoder('latin1').decode(body.subarray(1, i)) || 'image/jpeg';
      i += 2; // fin del tipo MIME y tipo de imagen
      if (enc === 1 || enc === 2) { while (i + 1 < body.length && !(body[i] === 0 && body[i + 1] === 0)) i += 2; i += 2; }
      else { while (i < body.length && body[i] !== 0) i++; i++; }
      out.picture = { mime: mime.includes('/') ? mime : 'image/' + mime.toLowerCase(), data: body.slice(i) };
    }
    p += 10 + len;
  }
  return out;
}

// ---------- 3.3: más formatos para llevarte las listas a otras apps ----------
const xmlEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// XSPF: lo abren VLC, Rhythmbox, Clementine, Strawberry...
export function playlistToXSPF(p) {
  const tr = p.tracks.map(t => `    <track>${t.title ? `<title>${xmlEsc(t.title)}</title>` : ''}${t.artist ? `<creator>${xmlEsc(t.artist)}</creator>` : ''}${t.album ? `<album>${xmlEsc(t.album)}</album>` : ''}${t.duration ? `<duration>${Math.round(t.duration * 1000)}</duration>` : ''}${t.videoId ? `<location>https://www.youtube.com/watch?v=${t.videoId}</location>` : t.stream ? `<location>${xmlEsc(t.stream)}</location>` : ''}</track>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <title>${xmlEsc(p.name)}</title>\n  <trackList>\n${tr.join('\n')}\n  </trackList>\n</playlist>\n`;
}
// Todas las listas en un solo CSV con la columna "Playlist name": TuneMyMusic y Soundiiz las separan solas
export function playlistsToCSV(pls) {
  const cell = v => /[",;\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
  const rows = [['Playlist name', 'Track name', 'Artist name', 'Album', 'Duration (s)']];
  for (const p of pls) for (const t of p.tracks) rows.push([p.name, t.title, t.artist, t.album || '', t.duration || '']);
  return rows.map(r => r.map(cell).join(',')).join('\n') + '\n';
}
// YouTube deja abrir una lista sin cuenta con hasta 50 vídeos: luego se guarda con "Guardar" en la app de YouTube
export function youTubeListUrls(p, max = 50) {
  const ids = p.tracks.map(t => t.videoId).filter(Boolean);
  const out = []; for (let i = 0; i < ids.length; i += max) out.push('https://www.youtube.com/watch_videos?video_ids=' + ids.slice(i, i + max).join(','));
  return out;
}
