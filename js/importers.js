// Importación de playlists: texto libre, CSV (Exportify, TuneMyMusic, Soundiiz), YouTube y Spotify

export function splitArtistTitle(s) {
  const clean = s
    .replace(/\((official|oficial)[^)]*\)|\[(official|oficial)[^\]]*\]/gi, '')
    .replace(/\((lyrics?|letra|audio|video|videoclip|hd|4k)[^)]*\)|\[(lyrics?|letra|audio|video|hd|4k)[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ').trim();
  const m = clean.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (m) return { artist: m[1].trim(), title: m[2].trim() };
  return { artist: '', title: clean };
}

export function parseTextList(text) {
  return text.split(/\r?\n/).map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean).map(splitArtistTitle);
}

export function parseCSVRows(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  const sep = detectSeparator(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

function detectSeparator(text) {
  const first = text.split(/\r?\n/)[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let q = false;
  for (const c of first) { if (c === '"') q = !q; else if (!q && c in counts) counts[c]++; }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ',';
}

const TITLE_KEYS = ['track name', 'track', 'title', 'titulo', 'título', 'song', 'cancion', 'canción', 'name', 'nombre'];
const ARTIST_KEYS = ['artist name(s)', 'artist name', 'artist', 'artists', 'artista', 'artistas', 'interprete', 'intérprete'];

export function parseCSV(text) {
  const rows = parseCSVRows(text);
  if (!rows.length) return [];
  const header = rows[0].map(h => h.trim().toLowerCase());
  const find = keys => { for (const k of keys) { const i = header.indexOf(k); if (i >= 0) return i; } return -1; };
  const ti = find(TITLE_KEYS), ai = find(ARTIST_KEYS);
  if (ti < 0) return parseTextList(rows.map(r => r.join(' - ')).join('\n'));
  return rows.slice(1).map(r => ({
    title: (r[ti] || '').trim(),
    artist: ai >= 0 ? (r[ai] || '').split(/[;,]/)[0].trim() : ''
  })).filter(x => x.title);
}

export function extractYouTubePlaylistId(input) {
  const m = String(input).match(/[?&]list=([\w-]+)/);
  if (m) return m[1];
  return /^[\w-]{12,}$/.test(input.trim()) ? input.trim() : null;
}

export function extractSpotifyPlaylistId(input) {
  const m = String(input).match(/playlist[/:]([A-Za-z0-9]{22})/);
  if (m) return m[1];
  return /^[A-Za-z0-9]{22}$/.test(input.trim()) ? input.trim() : null;
}

export async function importYouTube(playlistUrl, apiKey, fetchFn = fetch) {
  const id = extractYouTubePlaylistId(playlistUrl);
  if (!id) throw new Error('No reconozco el enlace de la playlist de YouTube.');
  if (!apiKey) throw new Error('Falta la clave de la API de YouTube (Ajustes).');
  const out = []; let page = '';
  do {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${id}&key=${encodeURIComponent(apiKey)}${page ? '&pageToken=' + page : ''}`;
    const r = await fetchFn(url);
    if (!r.ok) throw new Error('YouTube respondió con error ' + r.status);
    const j = await r.json();
    for (const it of j.items || []) {
      const t = it.snippet?.title;
      if (!t || t === 'Deleted video' || t === 'Private video') continue;
      const parsed = splitArtistTitle(t);
      if (!parsed.artist) parsed.artist = (it.snippet.videoOwnerChannelTitle || '').replace(/\s*-\s*Topic$/, '');
      out.push(parsed);
    }
    page = j.nextPageToken || '';
  } while (page && out.length < 1000);
  return out;
}

// Spotify con el flujo oficial PKCE (no necesita servidor)
function b64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function spotifyLogin(clientId) {
  if (!clientId) throw new Error('Falta el Client ID de Spotify (Ajustes).');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem('sp_verifier', verifier);
  const redirect = location.origin + location.pathname;
  const p = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect,
    code_challenge_method: 'S256', code_challenge: challenge, scope: 'playlist-read-private playlist-read-collaborative' });
  location.href = 'https://accounts.spotify.com/authorize?' + p;
}
export async function spotifyHandleRedirect(clientId) {
  const code = new URLSearchParams(location.search).get('code');
  if (!code || !clientId) return false;
  const body = new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code,
    redirect_uri: location.origin + location.pathname, code_verifier: localStorage.getItem('sp_verifier') || '' });
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  history.replaceState(null, '', location.pathname);
  if (!r.ok) throw new Error('Spotify no aceptó el inicio de sesión.');
  const j = await r.json();
  localStorage.setItem('sp_token', j.access_token);
  localStorage.setItem('sp_expires', String(Date.now() + j.expires_in * 1000));
  return true;
}
export async function importSpotify(playlistUrl, fetchFn = fetch) {
  const id = extractSpotifyPlaylistId(playlistUrl);
  if (!id) throw new Error('No reconozco el enlace de la playlist de Spotify.');
  const token = localStorage.getItem('sp_token');
  if (!token || Date.now() > +localStorage.getItem('sp_expires')) throw new Error('Inicia sesión en Spotify primero.');
  const out = [];
  let url = `https://api.spotify.com/v1/playlists/${id}/tracks?limit=100&fields=items(track(name,artists(name),duration_ms)),next`;
  while (url) {
    const r = await fetchFn(url, { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error('Spotify respondió con error ' + r.status);
    const j = await r.json();
    for (const it of j.items || []) if (it.track) out.push({ title: it.track.name, artist: it.track.artists?.[0]?.name || '' });
    url = j.next;
  }
  return out;
}

// ---------- 3.1: importar con el enlace de la playlist de cualquier app de música ----------
// Solo se leen los títulos y artistas de la lista (datos públicos); el audio se busca después en fuentes legales.
export function detectMusicLink(input) {
  const u = String(input || '').trim();
  let m;
  if ((m = u.match(/open\.spotify\.com\/(?:intl-\w+\/)?(?:embed\/)?(playlist|album|track|artist)\/([A-Za-z0-9]{22})/)) || (m = u.match(/spotify:(playlist|album|track|artist):([A-Za-z0-9]{22})/))) return { service: 'Spotify', kind: m[1], id: m[2] };
  if (/spotify\.link\//.test(u)) return { service: 'Spotify', kind: 'short', url: u };
  if ((m = u.match(/[?&]list=([\w-]{10,})/)) && /youtu/.test(u)) return { service: /music\.youtube/.test(u) ? 'YouTube Music' : 'YouTube', kind: 'playlist', id: m[1] };
  if ((m = u.match(/deezer\.com\/(?:\w{2}\/)?(playlist|album|track|artist)\/(\d+)/))) return { service: 'Deezer', kind: m[1], id: m[2] };
  if (/deezer\.page\.link|link\.deezer\.com/.test(u)) return { service: 'Deezer', kind: 'short', url: u };
  if ((m = u.match(/music\.apple\.com\/.*\/album\/[^/]*\/?(\d+)/))) return { service: 'Apple Music', kind: 'album', id: m[1], url: u };
  if (/music\.apple\.com\/.*\/playlist\//.test(u)) return { service: 'Apple Music', kind: 'playlist', url: u };
  if (/music\.amazon\.|amazon\.[a-z.]+\/music/.test(u)) return { service: 'Amazon Music', kind: 'page', url: u };
  if (/tidal\.com\//.test(u)) return { service: 'Tidal', kind: 'page', url: u };
  if (/soundcloud\.com\//.test(u)) return { service: 'SoundCloud', kind: 'page', url: u };
  if (/^https?:\/\//.test(u)) return { service: 'Web', kind: 'page', url: u };
  return null;
}

const strip = s => String(s || '').replace(/\s+/g, ' ').trim();
const decodeHtml = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// Spotify: la página de "insertar" trae la lista en un JSON (__NEXT_DATA__) sin necesidad de clave
export function parseSpotifyEmbed(html) {
  const m = String(html).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const j = JSON.parse(m[1]);
  const e = j?.props?.pageProps?.state?.data?.entity;
  if (!e) return null;
  const list = (e.trackList || []).map(t => ({ title: strip(t.title), artist: strip(t.subtitle).replace(/\s*,\s*/g, ', '), duration: t.duration ? Math.round(t.duration / 1000) : 0 }));
  if (!list.length && e.title) list.push({ title: strip(e.title), artist: strip((e.artists || []).map(a => a.name).join(', ')), duration: e.duration ? Math.round(e.duration / 1000) : 0 });
  return { name: strip(e.name || e.title || 'Spotify'), items: list.filter(t => t.title) };
}

// Cualquier web: datos estructurados (JSON-LD) de tipo lista de música o álbum
export function parseJsonLdPlaylist(html) {
  const out = []; let name = '';
  for (const m of String(html).matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch { continue; }
    for (const node of [].concat(j['@graph'] || j)) {
      const type = [].concat(node['@type'] || []).join(' ');
      if (!/MusicPlaylist|MusicAlbum|MusicRecording/.test(type)) continue;
      name ||= decodeHtml(node.name || '');
      const byArtist = a => decodeHtml(strip([].concat(a || []).map(x => x?.name || x).join(', ')));
      const tracks = [].concat(node.track?.itemListElement?.map(x => x.item || x) || node.track || (/MusicRecording/.test(type) ? [node] : []));
      for (const t of tracks) if (t?.name) out.push({ title: decodeHtml(strip(t.name)), artist: byArtist(t.byArtist) || byArtist(node.byArtist), duration: 0 });
    }
  }
  return out.length ? { name: name || 'Importada', items: out } : null;
}

// Lee el enlace y devuelve { name, items } con título y artista de cada canción.
// io.text(url) -> texto de una web (en la app usa la conexión del móvil); io.json(url) -> JSON; io.jsonp(url) -> JSON por JSONP
export async function importFromLink(input, io) {
  let link = detectMusicLink(input);
  if (!link) throw new Error('Pega el enlace de la playlist (empieza por https://)');
  if (link.kind === 'short') {
    const final = await io.resolve?.(link.url).catch(() => null);
    link = final && detectMusicLink(final);
    if (!link || link.kind === 'short') throw new Error('No pude abrir ese enlace corto. Copia el enlace largo de la playlist (Compartir > Copiar enlace).');
  }
  const svc = link.service;
  try {
    if (svc === 'Spotify') {
      if (link.kind === 'artist') throw Object.assign(new Error('Ese enlace es de un artista. Pega el de una playlist o un álbum.'), { user: true });
      const r = parseSpotifyEmbed(await io.text(`https://open.spotify.com/embed/${link.kind}/${link.id}`));
      if (r?.items.length) return { ...r, service: svc };
    }
    if (svc === 'Deezer') {
      const kind = link.kind === 'artist' ? 'artist' : link.kind;
      const url = kind === 'artist' ? `https://api.deezer.com/artist/${link.id}/top?limit=50` : kind === 'track' ? `https://api.deezer.com/track/${link.id}` : `https://api.deezer.com/${kind}/${link.id}`;
      const j = await (io.jsonp ? io.jsonp(url + (url.includes('?') ? '&' : '?') + 'output=jsonp') : io.json(url));
      if (j?.error) throw Object.assign(new Error('Deezer dice que esa lista no existe o es privada.'), { user: true });
      const tracks = j.tracks?.data || j.data || (j.title ? [j] : []);
      const items = tracks.map(t => ({ title: t.title_short || t.title, artist: t.artist?.name || j.artist?.name || '', duration: t.duration || 0 }));
      if (items.length) return { name: j.title || j.name || 'Deezer', items, service: svc };
    }
    if (svc === 'YouTube' || svc === 'YouTube Music') {
      const r = await io.ytPlaylist(link.id);
      if (r?.items.length) return { ...r, service: svc };
    }
    if (svc === 'Apple Music' && link.kind === 'album') {
      const j = await io.json(`https://itunes.apple.com/lookup?id=${link.id}&entity=song&limit=200`);
      const res = j?.results || [];
      const items = res.filter(x => x.wrapperType === 'track').map(x => ({ title: x.trackName, artist: x.artistName, duration: Math.round((x.trackTimeMillis || 0) / 1000) }));
      if (items.length) return { name: res[0]?.collectionName || 'Apple Music', items, service: svc };
    }
    // Apple Music (playlists), Amazon Music, Tidal, SoundCloud y otras webs: datos estructurados de la página
    if (link.url) {
      const html = await io.text(link.url);
      const r = parseJsonLdPlaylist(html);
      if (r?.items.length) return { ...r, service: svc };
    }
  } catch (e) { if (e.user) throw e; if (e.cors) throw e; }
  throw new Error(`No he podido leer la lista de ${svc}. Comprueba que es pública. Si sigue sin ir, expórtala con TuneMyMusic o Soundiiz y sube el CSV aquí abajo.`);
}

// ---------- 3.3: importar archivos de listas de cualquier app ----------
const xmlText = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? xmlText(m[1]) : ''; };

// XSPF (VLC, Rhythmbox, Clementine...)
export function parseXSPF(text) {
  const name = tag(text.split(/<trackList/i)[0], 'title');
  const items = [...text.matchAll(/<track>([\s\S]*?)<\/track>/gi)].map(m => ({ title: tag(m[1], 'title'), artist: tag(m[1], 'creator'), album: tag(m[1], 'album') })).filter(t => t.title);
  return [{ name, items }];
}
// PLS (Winamp y reproductores antiguos)
export function parsePLS(text) {
  const items = [];
  for (const m of text.matchAll(/^Title(\d+)=(.+)$/gim)) items.push(splitArtistTitle(m[2].trim()));
  if (!items.length) for (const m of text.matchAll(/^File\d+=(.+)$/gim)) items.push(splitArtistTitle(decodeURIComponent(m[1].split(/[\\/]/).pop()).replace(/\.\w+$/, '')));
  return [{ name: '', items }];
}
// iTunes / Apple Music: Archivo > Biblioteca > Exportar biblioteca o lista (XML). Puede traer varias listas.
export function parseITunesXML(text) {
  const dictVal = (d, k) => { const m = d.match(new RegExp(`<key>${k}</key>\\s*<(string|integer)>([\\s\\S]*?)</\\1>`)); return m ? xmlText(m[2]) : ''; };
  const tracks = {};
  const tpart = text.split(/<key>Playlists<\/key>/)[0];
  for (const m of tpart.matchAll(/<key>(\d+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/g)) tracks[m[1]] = { title: dictVal(m[2], 'Name'), artist: dictVal(m[2], 'Artist'), album: dictVal(m[2], 'Album') };
  const out = [];
  const ppart = text.split(/<key>Playlists<\/key>/)[1] || '';
  for (const m of ppart.matchAll(/<dict>\s*([\s\S]*?)<key>Playlist Items<\/key>\s*<array>([\s\S]*?)<\/array>/g)) {
    const name = dictVal(m[1], 'Name');
    if (/^(Library|Biblioteca|Music|Música|Downloaded|Descargad)/i.test(name) && /<key>(Master|Distinguished Kind)<\/key>/.test(m[1])) continue;
    const items = [...m[2].matchAll(/<integer>(\d+)<\/integer>/g)].map(x => tracks[x[1]]).filter(t => t?.title);
    if (items.length) out.push({ name, items });
  }
  if (!out.length) { const all = Object.values(tracks).filter(t => t.title); if (all.length) out.push({ name: 'iTunes', items: all }); }
  return out;
}
// Spotify: "Descargar tus datos" (Playlist1.json) trae todas tus listas a la vez
export function parseSpotifyDataJSON(data) {
  const lists = data?.playlists || (Array.isArray(data) ? data : null);
  if (!Array.isArray(lists)) return [];
  return lists.map(p => ({
    name: p.name || 'Spotify',
    items: (p.items || p.tracks || []).map(i => { const t = i.track || i; return { title: t.trackName || t.name || t.title || '', artist: t.artistName || t.artist || (t.artists?.[0]?.name) || '', album: t.albumName || '' }; }).filter(t => t.title)
  })).filter(p => p.items.length);
}
// YouTube / YouTube Music: Google Takeout da un CSV por lista con la columna "Video ID" (sin títulos)
export function parseYouTubeTakeoutCSV(text) {
  const rows = parseCSVRows(text); if (!rows.length) return null;
  const head = rows[0].map(h => h.trim().toLowerCase());
  const vi = head.findIndex(h => h === 'video id' || h === 'id del vídeo' || h === 'id del video' || h === 'videoid');
  if (vi < 0) return null;
  return rows.slice(1).map(r => (r[vi] || '').trim()).filter(id => /^[\w-]{11}$/.test(id)).map(videoId => ({ videoId, title: '', artist: '' }));
}
// Un archivo cualquiera: devuelve una o varias listas [{ name, items }]
export function parsePlaylistFile(fileName, text) {
  const ext = (fileName.toLowerCase().match(/\.(\w+)$/) || [])[1] || '';
  const base = fileName.replace(/\.\w+$/, '');
  const one = items => [{ name: base, items }];
  const t = text.replace(/^\uFEFF/, '');
  if (ext === 'xspf' || /<playlist[^>]+xspf/i.test(t)) return parseXSPF(t).map(p => ({ ...p, name: p.name || base }));
  if (ext === 'pls' || /^\[playlist\]/im.test(t)) return parsePLS(t).map(p => ({ ...p, name: base }));
  if (ext === 'xml' || /<plist/i.test(t)) return parseITunesXML(t);
  if (ext === 'json') { try { const d = JSON.parse(t); const r = parseSpotifyDataJSON(d); if (r.length) return r; } catch { } return null; }
  if (ext === 'm3u' || ext === 'm3u8' || /^#EXTM3U/.test(t)) return null;   // lo lee parseM3U en la app
  if (ext === 'csv' || ext === 'tsv') { const yt = parseYouTubeTakeoutCSV(t); if (yt && yt.length) return one(yt); return one(parseCSV(t)); }
  return one(parseTextList(t));
}
