// 5.9.1 · Compone y graba la música de la «noche de final» (public/musica/*.mp3).
//
// Es una pieza ORIGINAL del Rayo, con aire de gran final (cuerdas en arpegio, coro y metales). No usa ni copia el himno
// de la Champions: ni su grabación ni su melodía, que tienen derechos. Los instrumentos son los de FluidR3 GM (licencia MIT).
//
//   sudo apt-get install fluidsynth fluid-soundfont-gm ffmpeg
//   node scripts/musica-final.mjs
//
// Salen dos versiones con el mismo compás: «final» (completa) y «suave» (solo cuerdas, arpa y coro flojito).
// Forma: 4 compases de entrada + 20 que se repiten. El bucle se corta un compás después de empezar la vuelta, cuando ya
// solo suena lo que también suena en la vuelta siguiente: así no se nota. Los puntos del bucle (LOOP) van en
// src/components/fx/music.ts.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BPM = 72, TPQ = 480, BAR = 4, INTRO = 4, BODY = 20;
const secs = (bars) => (bars * BAR * 60) / BPM;
const SF2 = "/usr/share/sounds/sf2/FluidR3_GM.sf2";
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const n = (s) => STEP[s[0]] + (s[1] === "b" ? -1 : 0) + 12 * (Number(s.at(-1)) + 1);

// Acordes por compás: bajo y notas (mi bemol mayor)
const CH = {
  Eb: ["Eb2", ["Eb4", "G4", "Bb4"]], EbG: ["G2", ["Eb4", "G4", "Bb4"]], Ab: ["Ab2", ["Eb4", "Ab4", "C5"]],
  Bb: ["Bb2", ["D4", "F4", "Bb4"]], Cm: ["C3", ["Eb4", "G4", "C5"]], Fm: ["F2", ["Eb4", "Ab4", "C5"]],
  Gm: ["G2", ["D4", "G4", "Bb4"]], FA: ["A2", ["F4", "A4", "C5"]], Bb7: ["Bb2", ["D4", "F4", "Ab4"]], Bs: ["Bb2", ["Eb4", "F4", "Bb4"]],
};
const PROG = ["Eb", "EbG", "Ab", "Bb", "Cm", "Ab", "Fm", "Bb", "Eb", "Gm", "Ab", "EbG", "Cm", "FA", "Bb", "Bb7", "Ab", "EbG", "Fm", "Bs"];
// Melodía: [nota, pulsos]
const TEMA_A = "Eb4 1.5 F4 .5 G4 1 Bb4 1 Ab4 1.5 G4 .5 Eb4 2 C5 1.5 Bb4 .5 Ab4 1 C5 1 Bb4 3 F4 1 G4 1.5 Ab4 .5 G4 1 Eb4 1 Ab4 1.5 Bb4 .5 C5 2 Ab4 1 C5 1 Eb5 1 C5 1 Bb4 4";
const TEMA_B = "Eb5 2 D5 1 Eb5 1 D5 1.5 C5 .5 Bb4 2 C5 1 D5 1 Eb5 2 Bb4 3 Eb5 1 G5 2 F5 1 Eb5 1 F5 1.5 Eb5 .5 C5 2 D5 2 F5 2 F5 1 Ab5 1 F5 1 D5 1";
const TEMA_C = "Eb5 1.5 F5 .5 Eb5 1 C5 1 Bb4 2 G5 2 Ab5 1 G5 1 F5 1 Eb5 1 Eb5 2 D5 2";
const melody = (s) => { const w = s.split(" "); return w.flatMap((x, i) => (i % 2 ? [] : [[n(x), Number(w[i + 1])]])); };

function compose(soft) {
  const ev = []; // [tick, bytes]
  const tick = (b) => Math.round(b * TPQ);
  const note = (ch, p, at, len, vel) => { ev.push([tick(at), 1, [0x90 | ch, p, Math.max(1, Math.min(127, Math.round(vel)))]], [tick(at + len), 0, [0x80 | ch, p, 0]]); };
  const cc = (ch, c, v, at = 0) => ev.push([tick(at), 0.5, [0xb0 | ch, c, Math.round(v)]]);
  const inst = (ch, prog, vol, pan) => { ev.push([0, 0.4, [0xc0 | ch, prog]]); cc(ch, 7, vol); cc(ch, 10, pan); cc(ch, 91, soft ? 90 : 75); };
  //    canal: 0 violines (arpegio) 1 violines 2 2 colchón 3 coro 4 trompas 5 trompetas 6 graves 7 timbales 8 arpa · 9 platos
  inst(0, 48, 116, 40); inst(1, 48, 100, 88); inst(2, 49, soft ? 88 : 84, 64); inst(3, 52, soft ? 80 : 108, 64);
  inst(4, 60, 104, 48); inst(5, 56, 74, 80); inst(6, 48, soft ? 80 : 100, 70); inst(7, 47, 127, 60); inst(8, 46, 112, 84); inst(9, 0, 88, 64);

  const arp = (bar, chord, vel) => {
    const [a, b, c] = CH[chord][1].map(n);
    const up = [a, b, c, a + 12, c, b]; // sube y baja sin acentuar siempre la misma nota
    for (let i = 0; i < 16; i++) {
      const at = bar * BAR + i / 4;
      if (!soft) note(0, up[i % 6], at, 0.27, vel + (i % 4 ? 0 : 9));
      else if (i % 2 === 0) note(8, up[(i / 2) % 6], at, 0.9, vel * 0.8 + (i % 8 ? 0 : 8));
      if (!soft && i % 2 === 0) note(1, up[(i / 2 + 2) % 6] , at, 0.45, vel - 8);
    }
  };
  const pad = (bar, chord, vel) => {
    const [bass, notes] = CH[chord];
    for (const p of notes) note(2, n(p) - (soft ? 0 : 12), bar * BAR, 4.05, vel);
    note(6, n(bass), bar * BAR, 4, vel + 8);
    note(6, n(bass) - 12, bar * BAR, 4, vel);
  };
  const sing = (ch, tune, bar, vel, shift = 0, len = 0.96) => { let t = bar * BAR; for (const [p, d] of tune) { note(ch, p + shift, t, d * len, vel + (d >= 2 ? 5 : 0)); t += d; } };

  // Entrada: solo mi bemol, creciendo
  for (let b = 0; b < INTRO; b++) { arp(b, b === 3 ? "Bs" : "Eb", 42 + b * 11); pad(b, b === 3 ? "Bs" : "Eb", 36 + b * 11); }
  if (!soft) for (let i = 0; i < 16; i++) note(7, n("Bb2"), 12 + i / 4, 0.25, 34 + i * 4);

  // Dos vueltas: la segunda solo se usa para cerrar el bucle con las colas de la primera
  for (let v = 0; v < 2; v++) {
    const o = INTRO + v * BODY;
    PROG.forEach((c, i) => {
      const vel = soft ? 52 : i < 8 ? 62 : i < 16 ? 72 : 82;
      arp(o + i, c, vel); pad(o + i, c, vel);
      // El coro llena el acorde desde el tema B
      if (i >= 8 || soft) for (const p of CH[c][1]) note(3, n(p) - (i >= 8 ? 0 : 12), (o + i) * BAR, 3.95, soft ? 46 : 70);
      if (!soft) {
        const root = n(CH[c][0]);
        const kettle = root > 48 ? root - 12 : root;
        if (i === 0 || i >= 8) { note(7, kettle, (o + i) * BAR, 1, i >= 16 ? 104 : 88); if (i % 2) { note(7, kettle, (o + i) * BAR + 3, 0.5, 70); note(7, kettle, (o + i) * BAR + 3.5, 0.5, 80); } }
        if (i === 7 || i === 15 || i === 19) for (let k = 0; k < 8; k++) note(7, n("Bb2"), (o + i) * BAR + 2 + k / 4, 0.25, 50 + k * 7);
      }
    });
    if (soft) { sing(3, melody(TEMA_B), o + 8, 62); sing(3, melody(TEMA_C), o + 16, 64); sing(2, melody(TEMA_A), o, 62); continue; }
    sing(4, melody(TEMA_A), o, 88);
    sing(3, melody(TEMA_B), o + 8, 100); sing(4, melody(TEMA_B), o + 8, 78, -12);
    sing(3, melody(TEMA_C), o + 16, 108); sing(5, melody(TEMA_C), o + 16, 86); sing(4, melody(TEMA_C), o + 16, 92, -12);
    note(9, 49, o * BAR, 4, 62); note(9, 49, (o + 8) * BAR, 4, 88); note(9, 57, (o + 16) * BAR, 4, 96);
  }
  return ev;
}

function midi(ev) {
  const vlq = (x) => { const out = [x & 127]; while ((x >>= 7)) out.unshift((x & 127) | 128); return out; };
  const us = Math.round(60e6 / BPM);
  const body = [0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255];
  let last = 0;
  for (const [t, , bytes] of ev.sort((a, b) => a[0] - b[0] || a[1] - b[1])) { body.push(...vlq(t - last), ...bytes); last = t; }
  body.push(0, 0xff, 0x2f, 0);
  const head = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, TPQ >> 8, TPQ & 255, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0]);
  head.writeUInt32BE(body.length, 18);
  return Buffer.concat([head, Buffer.from(body)]);
}

/** Cierra el bucle: el último cuarto de segundo antes del corte se funde con lo que suena antes del punto de vuelta. */
function sealLoop(file, from, to) {
  const buf = readFileSync(file);
  const start = buf.indexOf("data") + 8, RATE = 44100, FRAME = 4; // estéreo de 16 bits
  const a = Math.round(from * RATE), b = Math.round(to * RATE), fade = Math.round(RATE * 0.25), extra = Math.round(RATE * 0.2);
  const src = Buffer.from(buf);
  for (let i = -fade; i < extra; i++) {
    const k = i >= 0 ? 1 : (i + fade) / fade; // 0 → 1
    const out = Math.cos((k * Math.PI) / 2), into = Math.sin((k * Math.PI) / 2);
    for (const side of [0, 2]) {
      const x = src.readInt16LE(start + (b + i) * FRAME + side), y = src.readInt16LE(start + (a + i) * FRAME + side);
      buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(k === 1 ? y : x * out + y * into))), start + (b + i) * FRAME + side);
    }
  }
  writeFileSync(file, buf);
}

const dir = mkdtempSync(join(tmpdir(), "musica-"));
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", "inherit"] });
for (const name of ["final", "suave"]) {
  const mid = join(dir, `${name}.mid`), wav = join(dir, `${name}.wav`), out = `public/musica/noche-de-final${name === "suave" ? "-suave" : ""}.mp3`;
  writeFileSync(mid, midi(compose(name === "suave")));
  run("fluidsynth", ["-ni", "-q", "-g", "0.45", "-r", "44100", "-o", "synth.reverb.room-size=0.75", "-o", "synth.reverb.level=0.7", "-o", "synth.polyphony=512", "-F", wav, SF2, mid]);
  sealLoop(wav, secs(INTRO + 1), secs(INTRO + BODY + 1));
  // Entrada + una vuelta + un compás; volumen fijo (sin compresor que se note al cerrar el bucle)
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(String(execFileSync("sh", ["-c", `ffmpeg -hide_banner -i "${wav}" -af volumedetect -f null - 2>&1`])))[1]);
  run("ffmpeg", ["-loglevel", "error", "-y", "-i", wav, "-t", String(secs(INTRO + BODY + 1) + 0.2), "-af", `volume=${(-1.5 - peak).toFixed(2)}dB`, "-b:a", "96k", out]);
  console.log(out, "bucle", secs(INTRO + 1).toFixed(4), "→", secs(INTRO + BODY + 1).toFixed(4));
}
rmSync(dir, { recursive: true, force: true });
