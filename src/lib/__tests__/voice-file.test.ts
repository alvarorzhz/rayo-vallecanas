import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMp3, encodeMp3, MP3_DELAY, readWav, shiftCues } from "../noticias/voice-file.ts";
import { wavFile } from "../noticias/president.ts";
import { backupRoom, BACKUP_LIMIT } from "../sistema/backup-room.ts";

const RATE = 24000;
/** Algo parecido a una voz: tono con armónicos que sube y baja, y silencios entre frases. */
function voice(secs: number): Int16Array {
  const out = new Int16Array(Math.round(secs * RATE));
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * (120 + 30 * Math.sin(t * 5))) / RATE;
    const on = t % 1.5 < 1.1 ? 0.5 + 0.5 * Math.sin(t * 23) : 0;
    out[i] = Math.round(9000 * on * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(5 * ph)) / 1.8);
  }
  return out;
}
const bytes = (p: Int16Array) => new Uint8Array(p.buffer, p.byteOffset, p.byteLength);

test("el MP3 ocupa seis veces menos y suena como el original", async () => {
  const pcm = voice(6);
  const mp3 = encodeMp3(pcm, RATE);
  assert.ok(mp3.length < pcm.byteLength / 5.5, `${mp3.length} de ${pcm.byteLength}`);
  const c = await checkMp3(pcm, RATE, mp3);
  assert.ok(c.ok, JSON.stringify(c));
});

test("un MP3 cortado, de otra voz o con un trozo mudo no se da por bueno", async () => {
  const pcm = voice(6);
  const mp3 = encodeMp3(pcm, RATE);
  assert.equal((await checkMp3(pcm, RATE, mp3.subarray(0, mp3.length - 2000))).ok, false);
  assert.equal((await checkMp3(voice(6).reverse(), RATE, mp3)).ok, false);
  const hole = pcm.slice();
  hole.fill(0, 2 * RATE, 2.4 * RATE);
  assert.equal((await checkMp3(pcm, RATE, encodeMp3(hole, RATE))).ok, false);
  const low = pcm.map((x) => x / 2);
  assert.equal((await checkMp3(pcm, RATE, encodeMp3(low, RATE))).ok, false);
  assert.equal((await checkMp3(pcm, RATE, new Uint8Array(500))).ok, false);
});

test("lee los WAV de la app y no toca lo que no entiende", () => {
  const pcm = voice(1);
  const wav = wavFile(bytes(pcm), RATE);
  const r = readWav(wav)!;
  assert.equal(r.rate, RATE);
  assert.deepEqual(r.pcm, pcm);
  assert.equal(readWav(wav.subarray(0, wav.length - 100)), null, "cortado");
  assert.equal(readWav(wavFile(new Uint8Array(0), RATE)), null, "vacío");
  assert.equal(readWav(new Uint8Array(100)), null);
});

test("los tiempos del bombo se corren lo que añade el MP3", () => {
  assert.deepEqual(shiftCues({ d1: { start: 0, end: 1 } }, RATE), { d1: { start: 0.046, end: 1.046 } });
  assert.equal(+(MP3_DELAY / RATE).toFixed(3), 0.046);
});

const MB = 1024 * 1024;
const copy = (day: string, mb: number, where: "supabase" | "blob" = "supabase") => ({ at: `2026-12-${day}T03:10:00Z`, size: mb * MB, where });

test("sitio de la copia: avisa por tamaño y por ritmo, con margen", () => {
  assert.equal(BACKUP_LIMIT, 50 * MB);
  assert.equal(backupRoom([]), null);
  assert.equal(backupRoom([copy("21", 40, "blob")]), null, "Vercel Blob no tiene ese tope");
  assert.deepEqual(backupRoom([copy("21", 6)]), { pct: 0.12, weeks: null, warn: false });
  // Tras comprimir baja: no hay ritmo que valga
  assert.deepEqual(backupRoom([copy("28", 6), copy("21", 20)]), { pct: 0.12, weeks: null, warn: false });
  // Pequeña y creciendo un poco: sin aviso
  assert.equal(backupRoom([copy("28", 7), copy("21", 6)])!.warn, false);
  // 20 MB, pero 6 más por semana: quedan 5
  assert.deepEqual(backupRoom([copy("21", 20), copy("14", 14)]), { pct: 0.4, weeks: 5, warn: true });
  // 30 MB aunque no crezca
  assert.equal(backupRoom([copy("21", 30), copy("14", 30)])!.warn, true);
  // Dos copias el mismo día no dan ritmo
  assert.equal(backupRoom([{ ...copy("21", 20), at: "2026-12-21T10:00:00Z" }, copy("21", 14)])!.weeks, null);
});
