"use client";
import type { Line } from "@/lib/partidos/commentator";
import type { BomboVoice, ClipKey } from "@/lib/loteria/bombo-voice";
import { voiceOver } from "@/components/fx/music";
import { audioContext, crowdCheer, locutorOn, narrate, stopLocutor, voicesReady } from "@/components/matches/locutor";

/**
 * 4.64.0 · Quien canta el bombo: Don Rayo (piezas grabadas con la voz de Gemini) si su audio está listo y el
 * sonido desbloqueado; si no, la voz del móvil. Cada frase devuelve cuándo ha terminado de verdad, así el
 * bombo espera a que acabe una antes de la siguiente y la última cifra ya no se pisa con el resultado.
 */

type Loaded = { buf: AudioBuffer; cues: BomboVoice["cues"] };

let info: Promise<BomboVoice | null> | null = null;
let loaded: Promise<Loaded | null> | null = null;

/** Pregunta dónde está la voz (y, si aún no existe, el servidor la graba por detrás). Barato: sin el audio. */
export function prefetchBomboVoice(): Promise<BomboVoice | null> {
  info ??= fetch("/api/loteria/voz-bombo", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { voice?: BomboVoice | null } | null) => j?.voice ?? null)
    .catch(() => null)
    .then((v) => { if (!v) info = null; return v; }); // si no estaba, se vuelve a preguntar la próxima vez
  return info;
}

/** Descarga y prepara el audio de Don Rayo (una vez por pantalla). */
export function loadBomboVoice(): Promise<Loaded | null> {
  loaded ??= prefetchBomboVoice().then(async (v) => {
    if (!v) return null;
    const res = await fetch(v.url);
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    const decoder = audioContext() ?? new OfflineAudioContext(1, 1, 24000);
    return { buf: await decoder.decodeAudioData(bytes), cues: v.cues };
  }).catch(() => null).then((l) => { if (!l) loaded = null; return l; });
  return loaded;
}

export type BomboSpeaker = {
  who: "donrayo" | "movil";
  /** Dice una cosa: las piezas de Don Rayo o, con la voz del móvil, las frases. Resuelve al acabar. */
  say(clips: ClipKey[], lines: Line[], opts?: { cheer?: boolean }): Promise<void>;
  stop(): void;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Con el audio de Don Rayo cargado y el sonido desbloqueado, canta él; si no, la voz del móvil. */
export function bomboSpeaker(voice: Loaded | null): BomboSpeaker {
  const ctx = audioContext();
  if (voice && ctx) {
    let playing: AudioBufferSourceNode[] = [];
    return {
      who: "donrayo",
      say(clips, _lines, opts) {
        if (!locutorOn() || !clips.length) return Promise.resolve();
        if (opts?.cheer) crowdCheer();
        // Todas las piezas seguidas, con un respiro corto entre una y otra (y algo más antes del remate)
        let t = ctx.currentTime + 0.05;
        const nodes = clips.flatMap((k, i) => {
          const c = voice.cues[k];
          if (!c) return [];
          const src = ctx.createBufferSource();
          src.buffer = voice.buf;
          src.connect(ctx.destination);
          if (i > 0) t += k === "enhorabuena" || k === "novendido" ? 0.35 : 0.08;
          src.start(t, c.start, c.end - c.start);
          t += c.end - c.start;
          return [src];
        });
        playing = nodes;
        const last = nodes.at(-1);
        if (!last) return Promise.resolve();
        voiceOver("bombo", true); // la música de fondo, si la hay, se calla
        return new Promise<void>((resolve) => {
          const cap = setTimeout(resolve, (t - ctx.currentTime) * 1000 + 600); // por si el navegador no avisa
          last.onended = () => { clearTimeout(cap); resolve(); };
        }).finally(() => voiceOver("bombo", false));
      },
      stop() {
        playing.forEach((n) => { try { n.stop(); } catch { /* ya parado */ } });
        playing = [];
        stopLocutor();
      },
    };
  }
  return {
    who: "movil",
    async say(_clips, lines, opts) {
      if (!locutorOn() || !lines.length) return;
      await voicesReady();
      // Hay móviles que no avisan al acabar la frase: como mucho, lo que tardaría en decirla con calma
      const cap = lines.reduce((a, l) => a + 900 + l.text.length * 95, 0);
      await Promise.race([narrate(lines, !!opts?.cheer), sleep(cap)]);
    },
    stop: stopLocutor,
  };
}
