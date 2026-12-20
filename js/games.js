// Minijuegos musicales: Adivina la canción, Eco musical, Lluvia de notas, Canta la nota y Al ritmo.
// Todos funcionan sin conexión y se pueden jugar mientras suena tu música.

let actx = null;
const ctx = () => { actx ||= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; };
export function tone(freq, dur = 0.35, type = 'sine', vol = 0.25, when = 0) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Notas y frecuencias
const NOTE_NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
export const noteName = m => `${NOTE_NAMES[((Math.round(m) % 12) + 12) % 12]}${Math.floor(Math.round(m) / 12) - 1}`;

// Detección de tono por autocorrelación (para "Canta la nota")
export function detectPitch(buf, rate) {
  let rms = 0; for (const x of buf) rms += x * x; rms = Math.sqrt(rms / buf.length);
  if (rms < 0.012) return null;
  const n = buf.length, minLag = Math.floor(rate / 1000), maxLag = Math.floor(rate / 70);
  let best = -1, bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let c = 0; for (let i = 0; i < n - lag; i++) c += buf[i] * buf[i + lag];
    c /= (n - lag);
    if (c > bestCorr) { bestCorr = c; best = lag; }
  }
  if (best < 0 || bestCorr < rms * rms * 0.35) return null;
  // Interpolación parabólica para afinar
  const corr = lag => { let c = 0; for (let i = 0; i < n - lag; i++) c += buf[i] * buf[i + lag]; return c / (n - lag); };
  const y1 = corr(best - 1), y2 = bestCorr, y3 = corr(best + 1);
  const shift = (y1 - y3) / (2 * (y1 - 2 * y2 + y3)) || 0;
  return rate / (best + shift);
}

// Puntuación de "Lluvia de notas" según la distancia al momento justo
export function judgeHit(deltaMs) {
  const d = Math.abs(deltaMs);
  if (d <= 70) return { label: 'Perfecto', points: 100 };
  if (d <= 140) return { label: 'Bien', points: 60 };
  if (d <= 220) return { label: 'Justo', points: 25 };
  return null;
}

export class Games {
  constructor({ stage, score, title, getTracks, best, musicPlaying = () => false, bassLevel = () => null }) {
    this.stage = stage; this.scoreEl = score; this.titleEl = title; this.getTracks = getTracks; this.best = best;
    this.musicPlaying = musicPlaying; this.bassLevel = bassLevel;
    this.cleanup = null;
  }
  setScore(v) { this.scoreEl.textContent = v; }
  stop() { this.cleanup?.(); this.cleanup = null; this.stage.innerHTML = ''; }
  start(name) {
    this.stop();
    const g = { guess: ['Adivina la canción', () => this.guess()], echo: ['Eco musical', () => this.echo()], rain: ['Lluvia de notas', () => this.rain()], pitch: ['Canta la nota', () => this.pitch()], beat: ['Al ritmo', () => this.beat()] }[name];
    this.titleEl.textContent = g[0]; this.setScore(0); g[1]();
  }
  finish(name, score, text) {
    const prev = this.best.get(name); const record = score > prev;
    if (record) this.best.set(name, score);
    try { window.dispatchEvent(new CustomEvent('cm-game-end', { detail: { score } })); } catch {}
    this.stage.insertAdjacentHTML('beforeend', `<div class="g-over"><h3>${record ? 'Nuevo récord' : 'Fin de la partida'}</h3><p>${esc(text)}</p><p class="hint">Récord: ${Math.max(score, prev)}</p><button class="btn primary" data-again>Jugar otra vez</button></div>`);
    this.stage.querySelector('[data-again]').onclick = () => this.start(name);
  }

  // 1. Adivina la canción: suena un fragmento y hay cuatro opciones
  async guess() {
    this.stage.innerHTML = '<p class="hint">Cargando canciones...</p>';
    let pool = [];
    try { pool = (await this.getTracks()).filter(t => t.stream || t.blobUrl); } catch {}
    const uniq = []; const seen = new Set();
    for (const t of pool) { const k = (t.title + t.artist).toLowerCase(); if (!seen.has(k)) { seen.add(k); uniq.push(t); } }
    if (uniq.length < 4) { this.stage.innerHTML = '<p class="hint">Sin conexión este juego usa tus canciones de Descargadas: guarda al menos 4 y podrás jugar sin internet. Los otros juegos funcionan siempre.</p>'; return; }
    const rounds = shuffle(uniq).slice(0, Math.min(10, uniq.length));
    const audio = new Audio(); let r = 0, score = 0, streak = 0, timer = null;
    this.cleanup = () => { audio.pause(); clearTimeout(timer); clearInterval(this._bar); };
    const round = () => {
      if (r >= rounds.length) { audio.pause(); return this.finish('guess', score, `Has acertado ${score / 10 | 0} de ${rounds.length}... ${score} puntos.`); }
      const t = rounds[r];
      const opts = shuffle([t, ...shuffle(uniq.filter(x => x !== t)).slice(0, 3)]);
      this.stage.innerHTML = `<p class="g-round">Canción ${r + 1} de ${rounds.length}${streak > 1 ? ` · racha x${streak}` : ''}</p>
        <div class="g-disc playing"><div></div></div><div class="g-bar"><i></i></div>
        <div class="g-opts">${opts.map((o, i) => `<button class="btn" data-i="${i}">${esc(o.title)}<small>${esc(o.artist)}</small></button>`).join('')}</div>`;
      audio.src = t.blobUrl || t.stream; audio.currentTime = 0;
      audio.play().catch(() => {});
      const t0 = Date.now(), limit = 10000;
      const bar = this.stage.querySelector('.g-bar i');
      clearInterval(this._bar); this._bar = setInterval(() => { bar.style.width = Math.max(0, 100 - (Date.now() - t0) / limit * 100) + '%'; }, 100);
      const answer = i => {
        clearTimeout(timer); clearInterval(this._bar); audio.pause();
        const ok = i >= 0 && opts[i] === t;
        const secs = (Date.now() - t0) / 1000;
        if (ok) { streak++; score += Math.max(10, Math.round(100 - secs * 8)) + (streak > 2 ? 20 : 0); tone(880, 0.15, 'triangle'); }
        else { streak = 0; tone(180, 0.3, 'sawtooth', 0.15); }
        this.setScore(score);
        this.stage.querySelectorAll('.g-opts button').forEach((b, j) => { b.disabled = true; if (opts[j] === t) b.classList.add('right'); else if (j === i) b.classList.add('wrong'); });
        r++; timer = setTimeout(round, 1400);
      };
      this.stage.querySelector('.g-opts').onclick = e => { const b = e.target.closest('button'); if (b) answer(+b.dataset.i); };
      timer = setTimeout(() => answer(-1), limit);
    };
    round();
  }

  // 2. Eco musical: cuatro teclas con notas; repite la secuencia que suena
  echo() {
    const pads = [{ n: 'Do', f: 261.63, c: 'p1' }, { n: 'Mi', f: 329.63, c: 'p2' }, { n: 'Sol', f: 392.0, c: 'p3' }, { n: 'Do', f: 523.25, c: 'p4' }];
    this.stage.innerHTML = `<p class="g-round" id="echoMsg">Escucha y repite</p><div class="pads">${pads.map((p, i) => `<button class="pad ${p.c}" data-i="${i}" aria-label="${p.n}">${p.n}</button>`).join('')}</div>`;
    const seq = []; let pos = 0, listening = false, level = 0; const timers = [];
    const msg = this.stage.querySelector('#echoMsg'); const btns = [...this.stage.querySelectorAll('.pad')];
    const flash = i => { btns[i].classList.add('lit'); tone(pads[i].f, 0.35, 'triangle'); timers.push(setTimeout(() => btns[i].classList.remove('lit'), 300)); };
    const play = () => {
      listening = false; seq.push(Math.floor(Math.random() * 4)); level = seq.length - 1; this.setScore(level);
      msg.textContent = `Nivel ${seq.length}: escucha`;
      const gap = Math.max(260, 620 - seq.length * 25);
      seq.forEach((n, k) => timers.push(setTimeout(() => flash(n), 500 + k * gap)));
      timers.push(setTimeout(() => { listening = true; pos = 0; msg.textContent = 'Tu turno'; }, 500 + seq.length * gap));
    };
    this.stage.querySelector('.pads').onpointerdown = e => {
      const b = e.target.closest('.pad'); if (!b || !listening) return;
      const i = +b.dataset.i; flash(i);
      if (i !== seq[pos]) { listening = false; tone(150, 0.5, 'sawtooth', 0.15); return this.finish('echo', level, `Has llegado al nivel ${seq.length}. Melodía completada: ${level} notas.`); }
      if (++pos === seq.length) { listening = false; this.setScore(seq.length); msg.textContent = 'Muy bien'; timers.push(setTimeout(play, 900)); }
    };
    this.cleanup = () => timers.forEach(clearTimeout);
    timers.push(setTimeout(play, 400));
  }

  // 3. Lluvia de notas: cuatro carriles al ritmo de una base generada
  rain() {
    this.stage.innerHTML = `<canvas id="rainCv" width="360" height="460" aria-label="Lluvia de notas"></canvas><div class="lanes">${[0, 1, 2, 3].map(i => `<button class="lane-btn l${i}" data-l="${i}">${'DFJK'[i]}</button>`).join('')}</div><p class="hint">Toca el carril cuando la nota llegue a la línea. En el ordenador, teclas D F J K.</p>`;
    const cv = this.stage.querySelector('#rainCv'), g = cv.getContext('2d');
    const W = cv.width, H = cv.height, hitY = H - 60, speed = 0.28; // px por ms
    const bpm = 112, beat = 60000 / bpm, len = 60000;
    const colors = ['#ff4f8b', '#ffb02e', '#2ed3a0', '#4fa3ff'];
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const notes = [];
    for (let t = beat * 4; t < len; t += beat / 2) if (Math.random() < (t < 20000 ? 0.45 : 0.62)) notes.push({ t, lane: Math.floor(Math.random() * 4), hit: false, miss: false });
    let score = 0, combo = 0, maxCombo = 0, feedback = '', fbT = 0, raf = 0, nextBeat = 0;
    const start = performance.now() + 1500;
    const press = lane => {
      const now = performance.now() - start;
      let target = null, bestD = 1e9;
      for (const n of notes) if (!n.hit && !n.miss && n.lane === lane) { const d = Math.abs(now - n.t); if (d < bestD) { bestD = d; target = n; } }
      const j = target && judgeHit(now - target.t);
      if (j) { target.hit = true; combo++; maxCombo = Math.max(maxCombo, combo); score += j.points + Math.min(50, combo * 2); feedback = j.label; tone(scale[lane + (combo % 3)], 0.18, 'triangle', 0.18); }
      else { combo = 0; feedback = 'Fallo'; }
      fbT = performance.now(); this.setScore(score);
      const b = this.stage.querySelector(`.l${lane}`); b?.classList.add('down'); setTimeout(() => b?.classList.remove('down'), 90);
    };
    this.stage.querySelector('.lanes').onpointerdown = e => { const b = e.target.closest('[data-l]'); if (b) press(+b.dataset.l); };
    const key = e => { const i = 'dfjk'.indexOf(e.key.toLowerCase()); if (i >= 0) press(i); };
    addEventListener('keydown', key);
    const draw = () => {
      const now = performance.now() - start;
      // Base rítmica: bombo en cada pulso
      // Si ya suena tu música, el bombo no se toca para no tapar la canción
      if (now >= nextBeat * beat && now < len) { if (!this.musicPlaying()) tone(nextBeat % 4 === 0 ? 70 : 110, 0.12, 'sine', 0.35); nextBeat++; }
      g.clearRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#1c1930' : '#211d38'; g.fillRect(i * W / 4, 0, W / 4, H); }
      g.fillStyle = '#ffffff55'; g.fillRect(0, hitY - 2, W, 4);
      for (const n of notes) {
        if (n.hit) continue;
        const y = hitY - (n.t - now) * speed;
        if (!n.miss && now - n.t > 220) { n.miss = true; combo = 0; feedback = 'Fallo'; fbT = performance.now(); }
        if (y < -30 || y > H + 30) continue;
        g.fillStyle = n.miss ? '#55506e' : colors[n.lane];
        const x = n.lane * W / 4 + 10; g.beginPath(); g.roundRect ? g.roundRect(x, y - 12, W / 4 - 20, 24, 10) : g.rect(x, y - 12, W / 4 - 20, 24); g.fill();
      }
      g.fillStyle = '#fff'; g.font = 'bold 22px system-ui'; g.textAlign = 'center';
      if (now < 0) g.fillText('Prepárate...', W / 2, H / 2);
      if (performance.now() - fbT < 500) g.fillText(feedback, W / 2, hitY - 40);
      if (combo > 2) { g.font = '16px system-ui'; g.fillText(`Combo x${combo}`, W / 2, 30); }
      if (now > len + 800) { cancelAnimationFrame(raf); removeEventListener('keydown', key); const hits = notes.filter(n => n.hit).length; return this.finish('rain', score, `${hits} de ${notes.length} notas, combo máximo ${maxCombo}. ${score} puntos.`); }
      raf = requestAnimationFrame(draw);
    };
    ctx(); raf = requestAnimationFrame(draw);
    this.cleanup = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); };
    this._rain = { press, notes, get start() { return start; } };
  }

  // 5. Al ritmo: toca el círculo cuando el anillo se cierre, siguiendo los golpes de la música que suena.
  // Sin música, marca el ritmo un metrónomo propio (100 pulsos por minuto).
  beat() {
    this.stage.innerHTML = `<p class="g-round" id="beatMsg"></p><button class="beat-pad" id="beatPad" aria-label="Tocar al ritmo"><span class="beat-ring"></span><span class="beat-core">Toca</span></button><p class="hint">Dura 30 segundos. Con tu música sonando sigue sus golpes; sin música marca el ritmo la app.</p>`;
    const pad = this.stage.querySelector('#beatPad'), ring = pad.querySelector('.beat-ring'), msg = this.stage.querySelector('#beatMsg');
    const lead = 700, len = 30000, minGap = 330;
    const withMusic = this.musicPlaying();
    msg.textContent = withMusic ? 'Siguiendo tu música' : 'Metrónomo de la app';
    const beats = []; let score = 0, combo = 0, hits = 0, raf = 0, last = -1e9, avg = 0.15, nextMet = 0;
    const t0 = performance.now() + 1200;
    const press = () => {
      const now = performance.now() - t0;
      let target = null, bestD = 1e9;
      for (const b of beats) if (!b.done) { const d = Math.abs(now - b.t); if (d < bestD) { bestD = d; target = b; } }
      const j = target && judgeHit(now - target.t);
      if (j) { target.done = true; hits++; combo++; score += j.points + Math.min(40, combo * 2); tone(660 + (combo % 4) * 110, 0.1, 'triangle', 0.15); pad.dataset.fb = j.label; }
      else { combo = 0; pad.dataset.fb = 'Fallo'; }
      this.setScore(score); pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), 120);
    };
    pad.onpointerdown = e => { e.preventDefault(); press(); };
    const key = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); } };
    addEventListener('keydown', key);
    const loop = () => {
      const now = performance.now() - t0;
      if (now < len) {
        // Detección de golpes: subida brusca de graves respecto a la media reciente
        const lvl = withMusic ? this.bassLevel() : null;
        if (lvl != null && this.musicPlaying()) {
          avg = avg * 0.95 + lvl * 0.05;
          if (lvl > Math.max(0.22, avg * 1.25) && now - last > minGap) { last = now; beats.push({ t: now + lead, done: false }); }
          // Si la canción no da golpes claros, se añade uno cada 600 ms para que el juego siga
          if (now - last > 1200) { last = now; beats.push({ t: now + lead, done: false }); }
        } else if (now >= nextMet * 600) { beats.push({ t: nextMet * 600 + lead, done: false }); nextMet++; }
        for (const b of beats) if (!b.ticked && now >= b.t) { b.ticked = true; if (!withMusic) tone(b.t / 600 % 4 < 1 ? 90 : 120, 0.1, 'sine', 0.3); }
      }
      const up = beats.find(b => !b.done && b.t >= now - 150);
      const k = up ? Math.max(0, Math.min(1, (up.t - now) / lead)) : 1;
      ring.style.transform = `scale(${1 + k * 1.4})`; ring.style.opacity = up ? String(1 - k * 0.6) : '0.15';
      msg.textContent = now < 0 ? `Prepárate... · ${withMusic ? 'Siguiendo tu música' : 'Metrónomo de la app'}` : `${withMusic ? 'Siguiendo tu música' : 'Metrónomo de la app'} · ${Math.max(0, Math.ceil((len - now) / 1000))} s${combo > 2 ? ` · combo x${combo}` : ''}`;
      if (now > len + lead + 300) { cancelAnimationFrame(raf); removeEventListener('keydown', key); return this.finish('beat', score, `${hits} de ${beats.length} golpes a tiempo. ${score} puntos.`); }
      raf = requestAnimationFrame(loop);
    };
    ctx(); raf = requestAnimationFrame(loop);
    this.cleanup = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); };
    this._beat = { press, beats, get t0() { return t0; }, withMusic };
  }

  // 4. Canta la nota: suena una nota y hay que mantenerla con la voz
  async pitch() {
    this.stage.innerHTML = `<div class="tuner"><p class="g-round" id="pRound"></p><div class="t-target" id="pTarget"></div><div class="t-meter"><div class="t-center"></div><div class="t-needle" id="pNeedle"></div></div><p id="pSung" class="t-sung">Pulsa empezar y canta</p><div class="t-hold"><i id="pHold"></i></div><button id="pStart" class="btn primary">Empezar</button><button id="pHear" class="btn">Oír la nota otra vez</button></div><p class="hint">Mantén la nota afinada 1,5 segundos. Mejor con auriculares o en un sitio tranquilo.</p>`;
    let stream = null, an = null, raf = 0, round = 0, score = 0, target = 0, held = 0, last = 0, roundStart = 0;
    const $ = s => this.stage.querySelector(s);
    const rounds = 8;
    const stopMic = () => { cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); };
    this.cleanup = stopMic;
    const newRound = () => {
      if (round >= rounds) { stopMic(); return this.finish('pitch', score, `${score} puntos en ${rounds} notas.`); }
      round++; held = 0; roundStart = performance.now();
      target = 52 + Math.floor(Math.random() * 15); // de Mi3 a Sol4, rango cómodo
      $('#pRound').textContent = `Nota ${round} de ${rounds}`;
      $('#pTarget').textContent = noteName(target);
      tone(midiToFreq(target), 1.0, 'triangle', 0.25);
    };
    $('#pHear').onclick = () => target && tone(midiToFreq(target), 1.0, 'triangle', 0.25);
    $('#pStart').onclick = async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } }); }
      catch { $('#pSung').textContent = 'Necesito el micrófono para este juego'; return; }
      const c = ctx(); const src = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.fftSize = 2048; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      $('#pStart').hidden = true; newRound(); last = performance.now();
      const loop = () => {
        const now = performance.now(), dt = now - last; last = now;
        an.getFloatTimeDomainData(buf);
        const f = detectPitch(buf, c.sampleRate);
        if (f && now - roundStart > 900) {
          let m = freqToMidi(f);
          while (m - target > 6) m -= 12; while (target - m > 6) m += 12;   // vale cualquier octava
          const cents = (m - target) * 100;
          $('#pNeedle').style.left = `${50 + Math.max(-50, Math.min(50, cents / 2))}%`;
          $('#pSung').textContent = `${noteName(m)} · ${cents > 0 ? '+' : ''}${Math.round(cents)} cents`;
          if (Math.abs(cents) < 35) held += dt; else held = Math.max(0, held - dt / 2);
        } else held = Math.max(0, held - dt / 3);
        $('#pHold').style.width = Math.min(100, held / 15) + '%';
        if (held >= 1500) { const pts = Math.max(20, 150 - Math.round((now - roundStart) / 100)); score += pts; this.setScore(score); tone(1046, 0.2, 'triangle'); held = 0; newRound(); }
        else if (now - roundStart > 12000) { tone(180, 0.3, 'sawtooth', 0.12); newRound(); }
        raf = requestAnimationFrame(loop);
      };
      loop();
    };
  }
}
