// Conversión a MP3 dentro del móvil (con LAME, la librería libre de siempre).
// Se usa solo con archivos que ya se pueden descargar legalmente y no vienen en MP3 (WAV, FLAC, OGG, M4A...).

// ¿Es ya un MP3? Se miran los primeros bytes: etiqueta ID3 o cabecera de trama MPEG
export function looksMp3(bytes) {
  if (bytes.length < 3) return false;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;           // "ID3"
  return bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2;                                  // MPEG capa III
}
export async function isMp3Blob(blob) {
  if (/mpeg|mp3/.test(blob.type)) return true;
  return looksMp3(new Uint8Array(await blob.slice(0, 4).arrayBuffer()));
}

// Pasa muestras de audio (Float32, uno o dos canales) a MP3
export async function encodeMp3(channels, sampleRate, kbps = 192, onProgress) {
  const Enc = (typeof lamejs !== 'undefined' && lamejs.Mp3Encoder) || globalThis.lamejs?.Mp3Encoder;
  if (!Enc) throw new Error('Falta el conversor MP3');
  const stereo = channels.length > 1;
  const enc = new Enc(stereo ? 2 : 1, sampleRate, kbps);
  const toInt16 = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 0x8000 : v * 0x7fff; } return o; };
  const L = toInt16(channels[0]), R = stereo ? toInt16(channels[1]) : null;
  const out = []; const step = 1152 * 20;
  for (let i = 0; i < L.length; i += step) {
    const buf = stereo ? enc.encodeBuffer(L.subarray(i, i + step), R.subarray(i, i + step)) : enc.encodeBuffer(L.subarray(i, i + step));
    if (buf.length) out.push(buf);
    if ((i / step) % 40 === 0) { onProgress?.(i / L.length); await new Promise(r => setTimeout(r, 0)); }   // deja respirar a la pantalla
  }
  const end = enc.flush(); if (end.length) out.push(end);
  onProgress?.(1);
  return new Blob(out, { type: 'audio/mpeg' });
}

// Convierte cualquier audio que el móvil sepa leer a MP3
export async function toMp3(blob, kbps = 192, onProgress) {
  if (await isMp3Blob(blob)) return blob.type === 'audio/mpeg' ? blob : new Blob([blob], { type: 'audio/mpeg' });
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const chans = [audio.getChannelData(0)]; if (audio.numberOfChannels > 1) chans.push(audio.getChannelData(1));
    return await encodeMp3(chans, audio.sampleRate, kbps, onProgress);
  } finally { ctx.close?.(); }
}
