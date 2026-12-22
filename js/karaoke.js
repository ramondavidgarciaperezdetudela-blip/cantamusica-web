export const EQ_BANDS = [60, 230, 910, 3600, 14000];
export const EQ_PRESETS = {
  plano: [0, 0, 0, 0, 0], graves: [7, 4, 0, -1, 1], voz: [-3, -1, 4, 3, 0], pop: [-1, 2, 4, 2, -1], rock: [5, 2, -2, 3, 5],
  electronica: [6, 3, 0, 2, 5], acustica: [3, 1, 1, 3, 2], noche: [-4, -1, 2, -2, -5], agudos: [-2, -1, 0, 4, 7],
};

// Motor de audio: reproducción, micrófono para karaoke, reducción de voz y grabación
export class AudioEngine {
  constructor(audioEl) {
    this.el = audioEl;
    this.ctx = null;
    this.songNode = null;     // fuente WebAudio de la canción (solo si el servidor permite CORS)
    this.micStream = null;
    this.micNode = null;
    this.micGain = null;
    this.analyser = null;
    this.vocalReduce = false;
    this.recorder = null;
    this.chunks = [];
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.recDest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  // Conecta la canción al grafo de audio. Si falla por CORS, la canción suena igual sin efectos.
  attachSong() {
    if (this.songNode || this.el.crossOrigin !== 'anonymous') return !!this.songNode;
    try {
      const ctx = this.ensureCtx();
      this.songNode = ctx.createMediaElementSource(this.el);
      this.direct = ctx.createGain();
      this.reduced = this.buildVocalReducer();
      // Ecualizador de 5 bandas (60 Hz, 230 Hz, 910 Hz, 3,6 kHz y 14 kHz)
      this.eq = EQ_BANDS.map((freq, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq; if (f.type === 'peaking') f.Q.value = 1.1;
        return f;
      });
      this.fade = ctx.createGain();   // para el fundido entre canciones
      this.songNode.connect(this.eq[0]);
      for (let i = 0; i < this.eq.length - 1; i++) this.eq[i].connect(this.eq[i + 1]);
      this.eq[this.eq.length - 1].connect(this.fade);
      this.fade.connect(this.direct);
      // Analizador para el espectro de bandas de la pantalla de reproducción
      this.spec = ctx.createAnalyser(); this.spec.fftSize = 2048; this.spec.smoothingTimeConstant = 0.78;
      const mute = ctx.createGain(); mute.gain.value = 0; this.fade.connect(this.spec); this.spec.connect(mute); mute.connect(ctx.destination);
      this.fade.connect(this.reduced.input);
      if (this.pendingEQ) this.setEQ(this.pendingEQ);
      this.direct.connect(this.master); this.direct.connect(this.recDest);
      this.reduced.output.connect(this.master); this.reduced.output.connect(this.recDest);
      this.setVocalReduce(this.vocalReduce);
      return true;
    } catch (e) { console.warn('Sin efectos de audio:', e); return false; }
  }

  // Suelta la canción del motor y pasa a usar otro reproductor. Un <audio> conectado al motor ya no
  // vuelve a sonar solo: si el móvil duerme el motor (pantalla bloqueada), se oye silencio aunque el tiempo avance.
  detachSong(newEl) {
    for (const n of [this.songNode, this.fade, this.direct, this.spec, ...(this.eq || [])]) { try { n?.disconnect(); } catch { } }
    try { this.reduced?.output?.disconnect(); } catch { }
    this.songNode = null; this.fade = null; this.direct = null; this.spec = null; this.eq = null; this.reduced = null;
    this.el = newEl;
  }

  // Resta el canal derecho del izquierdo: la voz, que suele ir centrada, se atenúa
  buildVocalReducer() {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const split = ctx.createChannelSplitter(2);
    const inv = ctx.createGain(); inv.gain.value = -1;
    const sum = ctx.createGain();
    const merge = ctx.createChannelMerger(2);
    const output = ctx.createGain();
    input.connect(split);
    split.connect(sum, 0);
    split.connect(inv, 1); inv.connect(sum);
    sum.connect(merge, 0, 0); sum.connect(merge, 0, 1);
    merge.connect(output);
    return { input, output };
  }

  // Ganancia de cada banda en decibelios, de -12 a +12
  setEQ(gains) {
    this.pendingEQ = [...gains];
    if (!this.eq) return false;
    this.eq.forEach((f, i) => { f.gain.value = gains[i] || 0; });
    return true;
  }

  // Sube o baja el volumen de la canción poco a poco (funciona también en iPhone)
  fadeTo(value, seconds) {
    if (!this.fade) return false;
    const g = this.fade.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(value, t + seconds);
    return true;
  }

  setVocalReduce(on) {
    this.vocalReduce = on;
    if (!this.songNode) return false;
    this.direct.gain.value = on ? 0 : 1;
    this.reduced.output.gain.value = on ? 1 : 0;
    return true;
  }

  async startMic() {
    const ctx = this.ensureCtx();
    if (!navigator.mediaDevices?.getUserMedia) { const e = new Error('Sin micrófono'); e.name = 'NotFoundError'; throw e; }
    // Primero con ganancia automática (la voz llega más fuerte en móviles); si el móvil no lo acepta, con lo básico
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true }
      });
    } catch (e) {
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    // Android a veces deja el contexto de audio parado: hay que esperar a que arranque o el micro no da nivel
    try { if (ctx.state !== 'running') await ctx.resume(); } catch {}
    this.micNode = ctx.createMediaStreamSource(this.micStream);
    this.micGain = ctx.createGain();
    this.micGain.gain.value = 0; // retorno apagado por defecto para evitar acoples
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.micNode.connect(this.analyser);
    this.micNode.connect(this.micGain);
    this.micGain.connect(this.master);
    this.micToRec = ctx.createGain();
    this.micNode.connect(this.micToRec);
    this.micToRec.connect(this.recDest);
    this.buf = new Float32Array(this.analyser.fftSize);
  }

  stopMic() {
    this.stopRecording();
    this.micStream?.getTracks().forEach(t => t.stop());
    [this.micNode, this.micGain, this.analyser, this.micToRec].forEach(n => { try { n?.disconnect(); } catch {} });
    this.micStream = this.micNode = this.micGain = this.analyser = this.micToRec = null;
  }

  get micOn() { return !!this.micStream; }

  setMonitor(v) { if (this.micGain) this.micGain.gain.value = v; }

  // Nivel de la voz entre 0 y 1
  level() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let s = 0; for (const x of this.buf) s += x * x;
    return Math.min(1, Math.sqrt(s / this.buf.length) * 6);
  }

  // true si el micro está encendido pero no entra ningún sonido (micro ocupado por otra app o silenciado)
  get micSilent() { return this.micOn && this.micStream.getAudioTracks().every(t => t.muted || t.readyState !== 'live'); }

  startRecording() {
    if (!this.micOn || typeof MediaRecorder === 'undefined') return false;
    this.chunks = [];
    const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    const mimeType = types.find(t => MediaRecorder.isTypeSupported?.(t)) || '';
    this.recorder = new MediaRecorder(this.recDest.stream, mimeType ? { mimeType } : undefined);
    this.recorder.ondataavailable = e => e.data.size && this.chunks.push(e.data);
    this.recorder.start(1000);
    return true;
  }

  stopRecording() {
    return new Promise(res => {
      if (!this.recorder || this.recorder.state === 'inactive') return res(null);
      this.recorder.onstop = () => res(new Blob(this.chunks, { type: this.recorder.mimeType || 'audio/webm' }));
      this.recorder.stop();
    });
  }
}

// Puntuación: porcentaje del tiempo con letra en el que se detecta voz.
// Aprende el ruido de fondo (la propia canción que se cuela por el micro) para no contarlo como voz.
export class Scorer {
  constructor(threshold = 0.035) { this.threshold = threshold; this.floor = 0.02; this.reset(); }
  reset() { this.singing = 0; this.total = 0; this.peak = 0; }
  limit() { return Math.max(this.threshold, this.floor * 1.6 + 0.015); }
  isVoice(level) { return level > this.limit(); }
  sample(level, lyricActive) {
    if (level > this.peak) this.peak = level;
    if (!lyricActive) {
      // Entre líneas se mide el ruido: sube despacio y baja rápido
      this.floor = level > this.floor ? this.floor * 0.98 + level * 0.02 : this.floor * 0.9 + level * 0.1;
      this.floor = Math.min(this.floor, 0.3);
      return false;
    }
    this.total++;
    const v = this.isVoice(level);
    if (v) this.singing++;
    return v;
  }
  get value() { return this.total ? Math.round((this.singing / this.total) * 100) : 0; }
}

// Decide si una línea se ha cantado: 'ok', 'fail' o null si es demasiado corta para juzgar
export function lineVerdict(samples, voiced, secs) {
  if (secs < 1.2 || samples < 8) return null;
  return voiced / samples >= 0.25 ? 'ok' : 'fail';
}
