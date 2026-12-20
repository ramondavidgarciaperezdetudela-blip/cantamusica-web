// Combates de karaoke: por turnos en el mismo móvil o con retos por enlace entre móviles

const enc = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

// Solo viajan los datos públicos de la canción, nunca el audio
const SONG_FIELDS = ['id', 'title', 'artist', 'album', 'duration', 'artwork', 'stream', 'source', 'full'];

export function encodeChallenge({ song, results }) {
  const s = {}; for (const k of SONG_FIELDS) if (song[k] !== undefined && song[k] !== '') s[k] = song[k];
  return enc(JSON.stringify({ v: 1, s, r: results.map(r => [String(r.name).slice(0, 24), Math.max(0, Math.min(100, Math.round(r.score)))]) }));
}

export function decodeChallenge(code) {
  try {
    const j = JSON.parse(dec(code));
    if (j.v !== 1 || !j.s?.title || !Array.isArray(j.r)) return null;
    if (j.s.stream && !/^https:\/\//.test(j.s.stream)) delete j.s.stream;
    if (j.s.artwork && !/^https:\/\//.test(j.s.artwork)) delete j.s.artwork;
    return { song: j.s, results: j.r.slice(0, 8).map(([name, score]) => ({ name: String(name).slice(0, 24), score: +score || 0 })) };
  } catch { return null; }
}

export function challengeLink(base, data) { return `${base}#reto=${encodeChallenge(data)}`; }

export function ranking(players) {
  return [...players].filter(p => p.score != null).sort((a, b) => b.score - a.score);
}

export class Battle {
  constructor(song, names, previous = []) {
    this.song = song;
    this.previous = previous;              // resultados que llegan en un reto
    this.players = names.map(n => ({ name: n, score: null }));
    this.turn = 0;
  }
  get current() { return this.players[this.turn]; }
  get finished() { return this.turn >= this.players.length; }
  record(score) { if (!this.finished) { this.current.score = score; this.turn++; } }
  get all() { return ranking([...this.previous, ...this.players]); }
}
