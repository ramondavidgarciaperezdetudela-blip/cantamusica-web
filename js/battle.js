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

// Relevo: canta uno hasta que falla una línea; entonces sale la X roja y le toca al siguiente.
// Gana quien más líneas acierte. Cada jugador puede fallar hasta "lives" veces antes de quedar fuera.
export class RelayBattle {
  constructor(song, names, lives = 3) {
    this.mode = 'relevo';
    this.song = song;
    this.previous = [];
    this.lives = lives;
    this.players = names.map(n => ({ name: n, score: 0, fails: 0 }));
    this.turn = 0;
    this.done = false;
  }
  get alive() { return this.players.filter(p => p.fails < this.lives); }
  get current() { return this.players[this.turn % this.players.length]; }
  get finished() { return this.done; }
  hit() { if (!this.done) this.current.score++; }
  fail() {
    if (this.done) return null;
    const who = this.current; who.fails++;
    if (!this.alive.length) { this.done = true; return null; }
    // Pasa al siguiente que siga en juego
    for (let k = 1; k <= this.players.length; k++) {
      const i = (this.turn + k) % this.players.length;
      if (this.players[i].fails < this.lives) { this.turn = i; break; }
    }
    return this.current;
  }
  end() { this.done = true; }
  get all() { return [...this.players].sort((a, b) => b.score - a.score || a.fails - b.fails); }
}
