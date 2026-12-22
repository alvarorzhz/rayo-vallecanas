"use client";

/**
 * 5.9.1 · Música de fondo de la app (Web Audio): una pista en bucle sin corte, con fundidos, que se calla sola mientras
 * habla alguien (locutor, Don Rayo…). Las piezas son originales nuestras y las graba scripts/musica-final.mjs.
 *
 *   const m = createMusic("final");
 *   m.start();          // dentro de un toque: si no, el móvil no deja sonar nada
 *   m.fade(0.2, 1.5);   // volumen (0 a 1) y segundos del fundido
 *   m.stop(2);          // se apaga en 2 segundos y suelta la memoria
 *
 * El mp3 (1 MB) solo se descarga al empezar, o antes con preloadMusic(). En el iPhone, el interruptor de silencio la calla.
 */
const TRACKS = {
  /** Completa: cuerdas, coro, metales y timbales. */
  final: "/musica/noche-de-final.mp3",
  /** Suave: cuerdas, arpa y coro flojito, para fondo. */
  suave: "/musica/noche-de-final-suave.mp3",
} as const;
export type Track = keyof typeof TRACKS;

// Compases 6 a 25 a 72 pulsos por minuto (lo dice scripts/musica-final.mjs): los 5 primeros solo suenan al empezar
const LOOP = { start: 50 / 3, end: 250 / 3 };

const files = new Map<Track, Promise<ArrayBuffer>>();
export function preloadMusic(track: Track): Promise<ArrayBuffer> {
  let f = files.get(track);
  if (!f) {
    f = fetch(TRACKS[track]).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); });
    files.set(track, f);
    f.catch(() => files.delete(track)); // sin red: la próxima vez se vuelve a pedir
  }
  return f;
}

// ── Voces: mientras alguien habla, la música se calla ──
const voices = new Set<string>();
const VOICE_EVENT = "rv-voz";
/** Avisa de que una voz grabada empieza (true) o acaba (false). La voz del móvil no hace falta: se detecta sola. */
export function voiceOver(who: string, on: boolean) {
  if (on === voices.has(who)) return;
  if (on) voices.add(who); else voices.delete(who);
  window.dispatchEvent(new Event(VOICE_EVENT));
}
const someoneTalks = () => {
  if (voices.size) return true;
  try { return window.speechSynthesis?.speaking ?? false; } catch { return false; }
};

export type Music = {
  /** Empieza a sonar. Hay que llamarla dentro de un toque. Repetirla no hace nada. */
  start(): void;
  /** Lleva el volumen (0 a 1) a ese punto en esos segundos. */
  fade(volume: number, seconds?: number): void;
  /** Se apaga con un fundido y libera la memoria. Se puede volver a empezar con start(), al volumen inicial. */
  stop(seconds?: number): void;
};

/** `duck: false` si quien la usa ya baja el volumen por su cuenta cuando hay voz. */
export function createMusic(track: Track, { volume = 0.5, fadeIn = 1.5, duck = true }: { volume?: number; fadeIn?: number; duck?: boolean } = {}): Music {
  let ctx: AudioContext | null = null;
  let level: GainNode | null = null;
  let voice: GainNode | null = null;
  let quiet = false;
  let poll: ReturnType<typeof setInterval> | undefined;
  let target = volume;

  const ramp = (g: GainNode | null, to: number, secs: number) => {
    if (!ctx || !g) return;
    const t = ctx.currentTime;
    const now = g.gain.value;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(now, t);
    g.gain.linearRampToValueAtTime(to, t + Math.max(0.02, secs));
  };
  const listen = () => {
    const q = someoneTalks();
    if (q === quiet) return;
    quiet = q;
    ramp(voice, q ? 0 : 1, q ? 0.25 : 1.2);
  };
  // Con la app en segundo plano no suena; al volver, sigue por donde iba
  const onVisible = () => {
    if (!ctx) return;
    (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  };
  const unlisten = () => {
    clearInterval(poll);
    window.removeEventListener(VOICE_EVENT, listen);
    document.removeEventListener("visibilitychange", onVisible);
  };

  return {
    start() {
      if (ctx) return;
      let c: AudioContext;
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        c = ctx = new AC();
        void c.resume().catch(() => {});
        // 5.11.0 · Una llamada u otra app pueden cortarla con la pantalla a la vista: en cuanto se puede, sigue
        c.onstatechange = () => { if (ctx === c && c.state !== "running" && c.state !== "closed" && !document.hidden) c.resume().catch(() => {}); };
      } catch { return; }
      const lv = level = c.createGain();
      const vo = voice = c.createGain();
      lv.gain.value = 0;
      quiet = duck && someoneTalks();
      vo.gain.value = quiet ? 0 : 1;
      lv.connect(vo).connect(c.destination);
      if (duck) {
        window.addEventListener(VOICE_EVENT, listen);
        poll = setInterval(listen, 250);
      }
      document.addEventListener("visibilitychange", onVisible);
      preloadMusic(track).then((bytes) => c.decodeAudioData(bytes.slice(0))).then((buf) => {
        if (ctx !== c) return; // se paró mientras se descargaba
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopStart = LOOP.start;
        src.loopEnd = LOOP.end;
        src.connect(lv);
        src.start();
        ramp(lv, target, fadeIn);
      }).catch(() => {
        // Sin red o sin poder leerla: la app sigue igual, en silencio
        if (ctx !== c) return;
        unlisten();
        ctx = level = voice = null;
        c.close().catch(() => {});
      });
    },
    fade(v, seconds = 1) {
      target = Math.min(1, Math.max(0, v));
      ramp(level, target, seconds);
    },
    stop(seconds = 0.6) {
      const c = ctx;
      if (!c) return;
      ramp(level, 0, seconds);
      unlisten();
      ctx = level = voice = null;
      target = volume;
      setTimeout(() => { c.close().catch(() => {}); }, seconds * 1000 + 100);
    },
  };
}
