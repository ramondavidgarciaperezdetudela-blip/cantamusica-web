// Analizador de letras sincronizadas en formato LRC ([mm:ss.xx] texto)
export function parseLRC(text) {
  if (!text) return [];
  const lines = [];
  const tagRe = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  let offset = 0;
  for (const raw of text.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
    if (off) { offset = parseInt(off[1], 10) / 1000; continue; }
    const times = [];
    let m;
    tagRe.lastIndex = 0;
    let lastIndex = 0;
    while ((m = tagRe.exec(raw)) !== null) {
      if (m.index !== lastIndex) break;
      const frac = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0;
      times.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
      lastIndex = tagRe.lastIndex;
    }
    if (!times.length) continue;
    const words = raw.slice(lastIndex).trim();
    for (const t of times) lines.push({ time: Math.max(0, t - offset), text: words });
  }
  return lines.sort((a, b) => a.time - b.time);
}

// Devuelve el índice de la línea activa para un instante dado (búsqueda binaria)
export function activeLineIndex(lines, t) {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

// Letra sin tiempos: se reparte por la canción para que avance sola (sincronización aproximada)
export function approxLRC(plain, duration) {
  const rows = (plain || '').split(/\r?\n/).map(s => s.trim());
  const text = rows.filter(Boolean);
  if (!text.length || !(duration > 0)) return [];
  const start = Math.min(18, duration * 0.08), end = duration * 0.94;
  const step = (end - start) / text.length;
  return text.map((t, i) => ({ time: +(start + i * step).toFixed(2), text: t }));
}

// Cuánto se ha cantado de la línea activa (0 a 1), para ir coloreándola como en un karaoke
export function lineProgress(lines, i, t) {
  if (i < 0 || !lines[i]) return 0;
  const a = lines[i].time, nx = lines.slice(i + 1).find(l => l.time > a);
  const b = nx ? nx.time : a + 5;
  const len = Math.min(b - a, Math.max(2, (lines[i].text || '').length * 0.28));
  return Math.max(0, Math.min(1, (t - a) / (len || 1)));
}
