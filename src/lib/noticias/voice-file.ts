import { Mp3Encoder } from "@breezystack/lamejs";
import { MPEGDecoder } from "mpg123-decoder";

/**
 * 5.11.1 · Las voces de Don Rayo se guardan en MP3 (64 kbps, un canal) en vez de WAV: seis veces menos, sin que se note.
 * El MP3 lo escribe JavaScript puro (lamejs), así que funciona igual en Vercel, y antes de darlo por bueno se vuelve a
 * abrir (mpg123) y se compara con el original. Lógica pura, sin servidor, para poder probarla.
 */
const KBPS = 64;
/** Muestras de silencio que el MP3 añade al principio: las del codificador y las del descodificador (siempre las mismas). */
export const MP3_DELAY = 1105;

/** La voz (PCM de 16 bits, un canal) en MP3. */
export function encodeMp3(pcm: Int16Array, rate: number): Uint8Array {
  const enc = new Mp3Encoder(1, rate, KBPS);
  const parts: Uint8Array[] = [];
  const step = 1152 * 20;
  for (let i = 0; i < pcm.length; i += step) parts.push(enc.encodeBuffer(pcm.subarray(i, i + step)));
  parts.push(enc.flush());
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export type VoiceCheck = { ok: boolean; /** Parecido con el original, de 0 a 1: el total y el del peor medio segundo. */ total: number; worst: number };

/**
 * ¿Suena igual que el original? Abre el MP3 y compara la onda entera, y además cada medio segundo con voz, para que no
 * se cuele un corte o un trozo estropeado. Con las 13 voces reales de diciembre de 2026: total ≥ 0,997 y peor ≥ 0,965.
 */
export async function checkMp3(pcm: Int16Array, rate: number, mp3: Uint8Array): Promise<VoiceCheck> {
  const bad: VoiceCheck = { ok: false, total: 0, worst: 0 };
  const dec = new MPEGDecoder();
  try {
    await dec.ready;
    const r = dec.decode(mp3);
    const y = r.channelData[0];
    // Ni una muestra menos que el original, y como mucho una décima de más
    if (!y || r.errors.length || r.sampleRate !== rate || y.length < pcm.length + MP3_DELAY || y.length > pcm.length + MP3_DELAY + rate * 0.1) return bad;
    const half = Math.round(rate / 2);
    let xy = 0, xx = 0, yy = 0, worst = 1;
    for (let from = 0; from < pcm.length; from += half) {
      const to = Math.min(pcm.length, from + half);
      let a = 0, b = 0, c = 0;
      for (let i = from; i < to; i++) {
        const u = pcm[i] / 32768, v = y[i + MP3_DELAY];
        a += u * v; b += u * u; c += v * v;
      }
      xy += a; xx += b; yy += c;
      if (b / (to - from) > 1e-4) worst = Math.min(worst, c ? a / Math.sqrt(b * c) : 0); // los silencios no cuentan
    }
    if (!xx || !yy) return bad;
    const total = xy / Math.sqrt(xx * yy);
    // El volumen también tiene que ser el mismo (±10 %)
    const level = Math.sqrt(yy / xx);
    return { ok: total >= 0.98 && worst >= 0.9 && level > 0.9 && level < 1.1, total, worst };
  } catch {
    return bad;
  } finally {
    dec.free();
  }
}

/** Las muestras de un WAV de los nuestros (PCM de 16 bits, un canal), o null si no lo es. */
export function readWav(bytes: Uint8Array): { pcm: Int16Array; rate: number } | null {
  if (bytes.length < 44) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let rate = 0;
  for (let o = 12; o + 8 <= bytes.length;) {
    const size = v.getUint32(o + 4, true);
    if (tag(o) === "fmt ") {
      if (o + 24 > bytes.length || v.getUint16(o + 8, true) !== 1 || v.getUint16(o + 10, true) !== 1 || v.getUint16(o + 22, true) !== 16) return null;
      rate = v.getUint32(o + 12, true);
    } else if (tag(o) === "data") {
      const end = o + 8 + size;
      if (!rate || size < 2 || end > bytes.length) return null; // cortado: mejor no tocarlo
      return { pcm: new Int16Array(bytes.slice(o + 8, end - (size % 2)).buffer), rate };
    }
    o += 8 + size + (size % 2);
  }
  return null;
}

/** El bombo salta a mitad del audio para cantar cada cifra: sus tiempos se corren lo mismo que el silencio que añade el MP3. */
export function shiftCues<T extends { start: number; end: number }>(cues: Record<string, T>, rate: number): Record<string, T> {
  const d = MP3_DELAY / rate;
  return Object.fromEntries(Object.entries(cues).map(([k, c]) => [k, { ...c, start: +(c.start + d).toFixed(3), end: +(c.end + d).toFixed(3) }]));
}
