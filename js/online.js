// Karaoke en línea con gente nueva: salas en tiempo real con Supabase Realtime.
// Sin registro: cada jugador tiene un id al azar y un apodo. Solo viajan el apodo, la canción
// (datos públicos, nunca el audio) y los puntos. La voz no sale nunca del móvil.

export const SUPABASE_URL = 'https://zauxawnjfinhqikseztw.supabase.co';
// Clave publicable: está pensada para ir dentro de la app (no da permisos de administración)
export const SUPABASE_KEY = 'sb_publishable_f617RMn1gyT4sSCvkDsSpg_y-TOJpg5';
export const ROOM_MAX = 8;

// ---------- Ayudas puras (probadas en las pruebas unitarias) ----------
const BAD = ['puta', 'puto', 'mierda', 'polla', 'coño', 'cabron', 'cabrón', 'gilipollas', 'subnormal', 'maricon', 'maricón', 'zorra', 'nazi', 'hitler', 'follar', 'pene', 'sexo', 'porno', 'fuck', 'shit', 'bitch', 'dick', 'pussy', 'nigger', 'whore'];
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's');
export function checkNick(n) {
  const nick = String(n || '').replace(/\s+/g, ' ').trim();
  if (nick.length < 2) return { ok: false, why: 'El apodo tiene que tener al menos 2 letras' };
  if (nick.length > 16) return { ok: false, why: 'El apodo puede tener como mucho 16 letras' };
  if (/https?:|www\.|@|\d{6,}/i.test(nick)) return { ok: false, why: 'No pongas enlaces, correos ni teléfonos en el apodo' };
  const f = fold(nick).replace(/[^a-zñ]/g, '');
  if (BAD.some(w => f.includes(fold(w).replace(/[^a-zñ]/g, '')))) return { ok: false, why: 'Ese apodo no está permitido' };
  return { ok: true, nick };
}
export function roomCode(rnd = Math.random) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => A[Math.floor(rnd() * A.length)]).join('');
}
export const randomId = (rnd = Math.random) => Array.from({ length: 12 }, () => Math.floor(rnd() * 36).toString(36)).join('');
// Lista de presencia de Supabase ({ key: { metas: [...] } }) a una lista de jugadores sin bloqueados
export function presenceList(state, blocked = []) {
  const out = [];
  for (const [key, v] of Object.entries(state || {})) {
    const m = (v.metas || v)[0] || {};
    if (blocked.includes(m.id || key)) continue;
    out.push({ ...m, id: m.id || key });
  }
  return out;
}
export function openRooms(players) {
  return players.filter(p => p.room && p.host && (p.count || 1) < ROOM_MAX).map(p => ({ code: p.room, host: p.name, hostId: p.id, song: p.song || null, count: p.count || 1 }));
}
export function onlineRanking(scores, blocked = []) {
  return Object.values(scores || {}).filter(s => !blocked.includes(s.id)).sort((a, b) => b.score - a.score).map((s, i) => ({ ...s, pos: i + 1 }));
}
// Solo los datos públicos de la canción, nunca el audio
const SONG_FIELDS = ['id', 'title', 'artist', 'album', 'duration', 'artwork', 'stream', 'source', 'full', 'videoId'];
export function publicSong(t) { const s = {}; for (const k of SONG_FIELDS) if (t?.[k] !== undefined && t[k] !== '') s[k] = t[k]; if (s.stream && !/^https:\/\//.test(s.stream)) delete s.stream; if (s.artwork && !/^https:\/\//.test(s.artwork)) delete s.artwork; return s; }

// ---------- Cliente mínimo de Supabase Realtime (protocolo Phoenix, sin librerías) ----------
export class Realtime {
  constructor(url = SUPABASE_URL, key = SUPABASE_KEY, WS = globalThis.WebSocket) {
    this.url = url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`;
    this.WS = WS; this.ref = 0; this.channels = new Map(); this.queue = []; this.ws = null; this.hb = 0; this.closed = false;
    this.onstatus = () => {};
  }
  connect() {
    if (this.ws && this.ws.readyState <= 1) return;
    this.closed = false;
    const ws = this.ws = new this.WS(this.url);
    ws.onopen = () => { this.onstatus('open'); for (const m of this.queue.splice(0)) ws.send(m); for (const ch of this.channels.values()) if (ch.joined === false) ch.join(); clearInterval(this.hb); this.hb = setInterval(() => this.push('phoenix', 'heartbeat', {}), 25000); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.channels.get(m.topic)?.handle(m); };
    ws.onclose = () => { clearInterval(this.hb); this.onstatus('closed'); for (const ch of this.channels.values()) ch.joined = false; if (!this.closed) setTimeout(() => this.connect(), 3000); };
    ws.onerror = () => this.onstatus('error');
  }
  push(topic, event, payload) {
    const msg = JSON.stringify({ topic, event, payload, ref: String(++this.ref) });
    if (this.ws?.readyState === 1) this.ws.send(msg); else this.queue.push(msg);
  }
  channel(name, presenceKey) { const ch = new Channel(this, `realtime:${name}`, presenceKey); this.channels.set(ch.topic, ch); return ch; }
  remove(ch) { if (!ch) return; this.push(ch.topic, 'phx_leave', {}); this.channels.delete(ch.topic); }
  close() { this.closed = true; clearInterval(this.hb); try { this.ws?.close(); } catch {} this.channels.clear(); }
}
class Channel {
  constructor(rt, topic, key) { this.rt = rt; this.topic = topic; this.key = key; this.state = {}; this.handlers = {}; this.joined = false; this.meta = null; }
  on(event, fn) { (this.handlers[event] ||= []).push(fn); return this; }
  emit(event, data) { for (const fn of this.handlers[event] || []) try { fn(data); } catch (e) { console.error(e); } }
  join() {
    this.rt.connect();
    this.rt.push(this.topic, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: this.key || '' }, private: false } });
    this.joined = true;
    if (this.meta) setTimeout(() => this.track(this.meta), 50);
    return this;
  }
  track(meta) { this.meta = meta; this.rt.push(this.topic, 'presence', { type: 'presence', event: 'track', payload: meta }); }
  send(event, payload) { this.rt.push(this.topic, 'broadcast', { type: 'broadcast', event, payload }); }
  handle(m) {
    if (m.event === 'presence_state') { this.state = { ...m.payload }; this.emit('presence', this.state); }
    else if (m.event === 'presence_diff') {
      const { joins = {}, leaves = {} } = m.payload || {};
      for (const k of Object.keys(leaves)) delete this.state[k];
      for (const [k, v] of Object.entries(joins)) this.state[k] = v;
      this.emit('presence', this.state);
    } else if (m.event === 'broadcast') this.emit('b:' + m.payload?.event, m.payload?.payload || {});
    else if (m.event === 'phx_reply' && m.payload?.status === 'error') this.emit('error', m.payload?.response);
    else if (m.event === 'system' && m.payload?.status === 'error') this.emit('error', m.payload);
  }
}

// Denuncias: se guardan en la tabla "denuncias" de Supabase (solo se puede añadir, no leer)
export async function sendReport(rep, fetchFn = fetch, url = SUPABASE_URL, key = SUPABASE_KEY) {
  const r = await fetchFn(`${url}/rest/v1/denuncias`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(rep) });
  return r.ok;
}
