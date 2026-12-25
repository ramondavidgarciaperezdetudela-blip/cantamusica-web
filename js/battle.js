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

// ---------- 3.5: torneo de karaoke por equipos (hasta 8 contra 8) con eliminación ----------
// Rondas 1, 2 y 3: en cada equipo caen los 2 que menos puntúan (8 → 6 → 4 → 2). Ronda 4: final.
// win: 'equipo' (suma de la final) o 'persona' (mejor de la final). Desempate por puntos totales.
export class Tournament {
  constructor(song, teamA, teamB, { win = 'equipo', remote = false, names = ['Equipo A', 'Equipo B'], id } = {}) {
    this.mode = 'torneo'; this.song = song; this.previous = []; this.win = win; this.remote = remote;
    this.teamNames = names; this.id = id || Math.random().toString(36).slice(2, 8);
    this.players = [...teamA.map(n => ({ name: n, team: 0 })), ...teamB.map(n => ({ name: n, team: 1 }))]
      .map(p => ({ ...p, score: null, total: 0, out: 0, rounds: [] }));
    this.round = 1; this.done = false; this.lastOut = []; this.toFinal(); this.startRound();
  }
  get roundName() { return this.round >= 4 ? 'Final' : `Ronda ${this.round}`; }
  alive(team) { return this.players.filter(p => !p.out && (team == null || p.team === team)); }
  startRound() {
    // Se alternan los equipos: A1, B1, A2, B2...
    const a = this.alive(0), b = this.alive(1), order = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) order.push(a[i]); if (b[i]) order.push(b[i]); }
    this.order = order; this.pos = 0;
    for (const p of order) p.score = null;
  }
  get current() { return this.order[this.pos]; }
  get turn() { return this.pos; }
  get finished() { return this.done; }
  record(score) {
    if (this.done) return;
    const p = this.current; p.score = Math.max(0, Math.min(100, Math.round(+score || 0))); p.total += p.score; p.rounds[this.round - 1] = p.score;
    this.pos++;
    if (this.pos < this.order.length) return;
    // Fin de ronda: eliminaciones o final
    this.lastOut = [];
    if (this.round >= 4) { this.done = true; return; }
    for (const t of [0, 1]) {
      const al = this.alive(t).sort((x, y) => x.score - y.score || x.total - y.total);
      const drop = Math.max(0, Math.min(2, al.length - 2));
      for (const p of al.slice(0, drop)) { p.out = this.round; this.lastOut.push(p); }
    }
    this.round++; this.toFinal();
    this.startRound();
  }
  // Cuando ya solo quedan 2 (o menos) por equipo, la siguiente ronda es la final
  toFinal() { if (this.alive(0).length <= 2 && this.alive(1).length <= 2) this.round = 4; }
  get finalists() { return this.players.filter(p => !p.out); }
  get teamFinal() { return [0, 1].map(t => this.finalists.filter(p => p.team === t).reduce((s, p) => s + (p.score || 0), 0)); }
  get teamTotal() { return [0, 1].map(t => this.players.filter(p => p.team === t).reduce((s, p) => s + p.total, 0)); }
  get winner() {
    if (!this.done) return null;
    if (this.win === 'persona') {
      const f = [...this.finalists].sort((a, b) => (b.score || 0) - (a.score || 0) || b.total - a.total);
      return { kind: 'persona', name: f[0]?.name, team: f[0]?.team, tie: f.length > 1 && f[0].score === f[1].score && f[0].total === f[1].total };
    }
    const tf = this.teamFinal, tt = this.teamTotal;
    const w = tf[0] !== tf[1] ? (tf[0] > tf[1] ? 0 : 1) : tt[0] !== tt[1] ? (tt[0] > tt[1] ? 0 : 1) : -1;
    return { kind: 'equipo', team: w, name: w >= 0 ? this.teamNames[w] : '', tie: w < 0 };
  }
  // Clasificación: finalistas primero, luego por la ronda en que cayeron
  get all() { return [...this.players].sort((a, b) => (b.out || 9) - (a.out || 9) || (b.score || 0) - (a.score || 0) || b.total - a.total); }
}
// Cada uno en su móvil: el organizador manda la canción y el jugador le devuelve un código con su puntuación
const sum = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 997;
export function encodeTourTurn({ song, id, round, name }) {
  const s = {}; for (const k of SONG_FIELDS) if (song[k] !== undefined && song[k] !== '') s[k] = song[k];
  return enc(JSON.stringify({ v: 1, s, id, r: round, n: String(name).slice(0, 24) }));
}
export function decodeTourTurn(code) {
  try { const j = JSON.parse(dec(code)); if (j.v !== 1 || !j.s?.title || !j.id) return null; if (j.s.stream && !/^https:\/\//.test(j.s.stream)) delete j.s.stream; if (j.s.artwork && !/^https:\/\//.test(j.s.artwork)) delete j.s.artwork; return { song: j.s, id: String(j.id), round: +j.r || 1, name: String(j.n || '').slice(0, 24) }; } catch { return null; }
}
export function encodeTourScore({ id, round, name, score }) {
  const body = `${id}.${round}.${Math.round(score)}.${enc(String(name).slice(0, 24))}`;
  return `RT-${body}.${sum(body)}`;
}
export function decodeTourScore(code) {
  const m = String(code || '').trim().match(/^RT-([a-z0-9]+)\.(\d)\.(\d{1,3})\.([\w-]+)\.(\d+)$/i); if (!m) return null;
  const body = `${m[1]}.${m[2]}.${m[3]}.${m[4]}`; if (sum(body) !== +m[5]) return null;
  try { return { id: m[1], round: +m[2], score: Math.min(100, +m[3]), name: dec(m[4]) }; } catch { return null; }
}
