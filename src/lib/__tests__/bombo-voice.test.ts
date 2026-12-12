import test from "node:test";
import assert from "node:assert/strict";
import { bomboCalls, bomboScript, bomboSequence, readBomboCues, splitTake, TAKES } from "../lottery/bombo-voice.ts";

const RATE = 24000;
/** Audio de prueba: «frases» (un tono con pequeñas pausas dentro) separadas por silencios. */
function fakeTake(pieces: { secs: number; inner?: number }[], gap: number, lead = 0.3) {
  const out: number[] = [];
  const silence = (s: number) => { for (let i = 0; i < s * RATE; i++) out.push(Math.round((Math.random() - 0.5) * 40)); };
  const tone = (s: number) => { for (let i = 0; i < s * RATE; i++) out.push(Math.round(Math.sin(i / 6) * 9000)); };
  silence(lead);
  pieces.forEach((p, k) => {
    if (p.inner) { tone(p.secs / 2); silence(p.inner); tone(p.secs / 2); } else tone(p.secs);
    silence(k === pieces.length - 1 ? lead : gap);
  });
  return Int16Array.from(out);
}

test("corta cada toma en sus piezas por los silencios largos, aunque haya pausas cortas dentro de una frase", () => {
  const pcm = fakeTake([{ secs: 1.2, inner: 0.3 }, { secs: 0.6 }, { secs: 0.7 }, { secs: 1.4, inner: 0.35 }], 1.5);
  const cues = splitTake(pcm, RATE, 4);
  assert.ok(cues);
  assert.equal(cues.length, 4);
  // La primera empieza al acabar el silencio inicial (0,3 s) y dura lo que la frase y su pausa interna
  assert.ok(Math.abs(cues[0].start - 0.26) < 0.03, `start ${cues[0].start}`);
  assert.ok(Math.abs(cues[0].end - (0.3 + 1.5 + 0.08)) < 0.03, `end ${cues[0].end}`);
  // En orden y sin solaparse
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i].start > cues[i - 1].end);
});

test("si no salen las piezas justas, no se guarda nada", () => {
  const pcm = fakeTake([{ secs: 1 }, { secs: 1 }], 1.5);
  assert.equal(splitTake(pcm, RATE, 3), null);
  // Dos líneas pegadas (sin silencio entre medias) darían una pieza demasiado larga
  const glued = fakeTake([{ secs: 5 }, { secs: 0.5 }], 1.5);
  assert.equal(splitTake(glued, RATE, 2), null);
  assert.equal(splitTake(new Int16Array(RATE), RATE, 1), null);
});

test("el guion lleva todas las líneas de la toma, en orden", () => {
  const s = bomboScript(TAKES[1].clips.map((c) => c.text));
  assert.match(s, /TRANSCRIPCIÓN\n¡Cero!\n¡Uno!\n¡Dos!/);
  assert.match(s, /silencio largo/);
  assert.equal(TAKES.flatMap((t) => t.clips).length, 19);
});

test("las piezas guardadas valen solo si están todas", () => {
  const all = Object.fromEntries(TAKES.flatMap((t) => t.clips.map((c, i) => [c.key, { start: i, end: i + 0.5 }])));
  assert.ok(readBomboCues(all));
  const missing = { ...all };
  delete missing.d7;
  assert.equal(readBomboCues(missing), null);
  assert.equal(readBomboCues("nada"), null);
});

test("el orden: entrada, «Tercera cifra» y la cifra, y al final el número entero cifra a cifra", () => {
  const s = bomboSequence(7, 300, true);
  assert.deepEqual(s.start, ["start"]);
  assert.deepEqual(s.digits, [{ ord: "ord0", digit: "d0" }, { ord: "ord1", digit: "d0" }, { ord: "ord2", digit: "d7" }]);
  assert.deepEqual(s.end, ["ganador", "d0", "d0", "d7", "enhorabuena"]);
  const one = bomboSequence(3, 9, false);
  assert.equal(one.digits.length, 0);
  assert.deepEqual(one.end, ["ganador", "d3", "novendido"]);
});

test("con la voz del móvil: frases enteras, sin forzar el tono", () => {
  const c = bomboCalls(7, 300, true);
  assert.deepEqual(c.digits.map((l) => `${l.ord.text} ${l.digit.text}`), ["Primera cifra… ¡cero!", "Segunda cifra… ¡cero!", "Tercera cifra… ¡siete!"]);
  assert.deepEqual(c.end.map((l) => l.text), ["¡El número ganador es el 7!", "¡Enhorabuena!"]);
  assert.ok([...c.start, ...c.end].every((l) => l.pitch === 1));
  assert.equal(bomboCalls(3, 9, false).end[1].text, "Este número no se vendió.");
});
