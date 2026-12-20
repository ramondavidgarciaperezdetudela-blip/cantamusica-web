// Mezclador: dos platos (A y B) con volumen, velocidad, graves y agudos, un crossfader
// y un mix automático que encadena canciones. El resultado se puede grabar.
// Todo funciona dentro del móvil con Web Audio: sin servidor y sin conexión si las canciones están descargadas.

// Crossfader de potencia constante: en el centro suenan los dos al mismo nivel percibido
export function xfadeGains(x) {
  const v = Math.max(0, Math.min(1, x));
  return [Math.cos(v * Math.PI / 2), Math.sin(v * Math.PI / 2)];
}

// Cuándo empieza cada canción en un mix automático con "solape" segundos de mezcla.
// El solape nunca pasa de la mitad de la canción más corta de cada pareja.
export function planMix(durations, overlap) {
  const starts = [];
  let t = 0;
  durations.forEach((d, i) => {
    starts.push(t);
    const next = durations[i + 1];
    if (next === undefined) return;
    const o = Math.max(0, Math.min(overlap, d / 2, next / 2));
    t += Math.max(0, d - o);
  });
  return starts;
}

export class Deck {
  constructor(ctx, out, name) {
    this.name = name;
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');
    try { this.audio.preservesPitch = true; } catch {}
    this.src = ctx.createMediaElementSource(this.audio);
    this.low = ctx.createBiquadFilter(); this.low.type = 'lowshelf'; this.low.frequency.value = 250;
    this.high = ctx.createBiquadFilter(); this.high.type = 'highshelf'; this.high.frequency.value = 4000;
    this.vol = ctx.createGain();
    this.fader = ctx.createGain();
    this.src.connect(this.low); this.low.connect(this.high); this.high.connect(this.vol); this.vol.connect(this.fader); this.fader.connect(out);
    this.track = null;
  }
  async load(track, url) {
    this.track = track;
    this.audio.src = url;
    this.audio.currentTime = 0;
    await new Promise(res => {
      const done = () => { this.audio.removeEventListener('loadedmetadata', done); this.audio.removeEventListener('error', done); res(); };
      this.audio.addEventListener('loadedmetadata', done); this.audio.addEventListener('error', done);
      setTimeout(done, 8000);
    });
  }
  play() { return this.audio.play().catch(() => {}); }
  pause() { this.audio.pause(); }
  get playing() { return !this.audio.paused; }
  get duration() { return isFinite(this.audio.duration) ? this.audio.duration : (this.track?.duration || 0); }
  get left() { return Math.max(0, this.duration - this.audio.currentTime); }
  setVolume(v) { this.vol.gain.value = v; }
  setTempo(r) { this.audio.playbackRate = r; }
  setEq(low, high) { this.low.gain.value = low; this.high.gain.value = high; }
}

export class Mixer {
  constructor() { this.ctx = null; this.x = 0.5; this.auto = null; this.rec = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this; }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 256;
    this.master.connect(this.analyser); this.analyser.connect(this.ctx.destination);
    this.recDest = this.ctx.createMediaStreamDestination ? this.ctx.createMediaStreamDestination() : null;
    if (this.recDest) this.master.connect(this.recDest);
    this.A = new Deck(this.ctx, this.master, 'A');
    this.B = new Deck(this.ctx, this.master, 'B');
    this.setCrossfader(this.x);
    return this;
  }
  setCrossfader(x) {
    this.x = Math.max(0, Math.min(1, x));
    if (!this.ctx) return;
    const [a, b] = xfadeGains(this.x);
    this.A.fader.gain.value = a; this.B.fader.gain.value = b;
    this.onFader?.(this.x);
  }
  level() {
    if (!this.analyser) return 0;
    const buf = new Uint8Array(this.analyser.frequencyBinCount); this.analyser.getByteFrequencyData(buf);
    return buf.reduce((s, v) => s + v, 0) / buf.length / 255;
  }
  // Mueve el crossfader poco a poco hasta "to" en "secs" segundos
  glide(to, secs) {
    cancelAnimationFrame(this._glide);
    const from = this.x, t0 = performance.now();
    return new Promise(res => {
      this._glideDone = res;
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
        this.setCrossfader(from + (to - from) * k);
        if (k < 1) this._glide = requestAnimationFrame(step); else res();
      };
      step();
    });
  }
  // Mix automático: suena la primera en un plato y, cuando le quedan "overlap" segundos,
  // entra la siguiente en el otro plato mientras el crossfader cruza de uno a otro.
  async autoMix(tracks, overlap, resolveUrl, onTrack) {
    this.init(); this.stopAuto();
    const run = this.auto = { i: 0, stopped: false };
    let cur = this.A, other = this.B;
    if (!tracks.length) return;
    await cur.load(tracks[0], await resolveUrl(tracks[0]));
    this.setCrossfader(cur === this.A ? 0 : 1);
    cur.play(); onTrack?.(0, cur);
    for (let i = 1; i < tracks.length && !run.stopped; i++) {
      const next = tracks[i];
      const url = await resolveUrl(next).catch(() => null);
      if (!url) continue;
      await other.load(next, url);
      const o = Math.max(1, Math.min(overlap, cur.duration / 2 || overlap, other.duration / 2 || overlap));
      while (!run.stopped && cur.playing && cur.left > o) await new Promise(r => setTimeout(r, 200));
      if (run.stopped) return;
      other.play(); run.i = i; onTrack?.(i, other);
      await this.glide(other === this.A ? 0 : 1, o);
      cur.pause();
      [cur, other] = [other, cur];
    }
    await new Promise(r => { const w = () => (run.stopped || !cur.playing) ? r() : setTimeout(w, 300); w(); });
    if (this.auto === run) this.auto = null;
    onTrack?.(-1, null);
  }
  stopAuto() { if (this.auto) this.auto.stopped = true; this.auto = null; cancelAnimationFrame(this._glide); this._glideDone?.(); }
  stopAll() { this.stopAuto(); this.A?.pause(); this.B?.pause(); }
  // Grabar lo que sale del mezclador
  startRecording() {
    this.init();
    if (!this.recDest || typeof MediaRecorder === 'undefined') throw new Error('Este móvil no deja grabar el mix');
    const chunks = [];
    const mr = new MediaRecorder(this.recDest.stream);
    mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    this.rec = { mr, chunks, t0: Date.now() };
    mr.start(1000);
  }
  stopRecording() {
    const r = this.rec; this.rec = null;
    if (!r) return Promise.resolve(null);
    return new Promise(res => {
      r.mr.onstop = () => res(new Blob(r.chunks, { type: r.mr.mimeType || 'audio/webm' }));
      r.mr.stop();
    });
  }
}
