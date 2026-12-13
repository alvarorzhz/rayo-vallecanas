/**
 * 4.64.0 · La voz del bombo de la rifa. Don Rayo (la voz de Gemini de las ruedas de prensa) graba UNA vez
 * todas las piezas que hacen falta para cantar cualquier número: la entrada, «Primera cifra», «Segunda
 * cifra»…, las diez cifras, «Y el número ganador es el» y el remate. Luego el bombo las va encadenando
 * según el número que sale, y cada pieza espera a que acabe la anterior: nada se pisa.
 *
 * Puro (sin servidor ni navegador) para poder probarlo: el guion para Gemini, el corte del audio por
 * los silencios y el orden en que suenan las piezas.
 */
import type { Line } from "../partidos/commentator.ts";

export const CIFRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const ORDINAL = ["Primera", "Segunda", "Tercera", "Cuarta", "Quinta"];

export type ClipKey =
  | "start" | `ord${0 | 1 | 2 | 3 | 4}` | `d${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`
  | "ganador" | "enhorabuena" | "novendido";

/**
 * Las dos tomas que se graban (una llamada a Gemini cada una, así cada audio tiene pocas piezas que cortar).
 * Frases cortas y sin pausas por dentro: el corte se hace en los silencios largos entre línea y línea.
 */
export const TAKES: { name: string; clips: { key: ClipKey; text: string }[] }[] = [
  {
    name: "frases",
    clips: [
      { key: "start", text: "¡Atención, que sale la bola!" },
      ...ORDINAL.map((o, i) => ({ key: `ord${i}` as ClipKey, text: `${o} cifra` })),
      { key: "ganador", text: "¡Y el número ganador es el" },
      { key: "enhorabuena", text: "¡Enhorabuena!" },
      { key: "novendido", text: "Este número no se vendió." },
    ],
  },
  {
    name: "cifras",
    clips: CIFRAS.map((c, i) => ({ key: `d${i}` as ClipKey, text: `¡${c[0].toUpperCase()}${c.slice(1)}!` })),
  },
];

/** El guion de una toma para la voz de Gemini (Don Rayo cantando el sorteo). */
export function bomboScript(lines: string[]): string {
  return [
    "# PERFIL DE AUDIO: Don Rayo, presidente de un club de fútbol 7 de barrio, setenta años, cantando el sorteo de la rifa del club.",
    "## ESCENA: el bar del club lleno de gente, el bombo girando y todos pendientes del número.",
    "### NOTAS DE DIRECCIÓN",
    "Acento: español de España, castizo.",
    "Estilo: voz grave y cálida de presentador de sorteo, con emoción y alegría, muy clara: cada palabra se tiene que entender en un bar con ruido.",
    "Ritmo: pausado y vocalizando. Lee cada línea UNA sola vez, en orden y sin añadir nada.",
    "Pausas: después de cada línea, deja un silencio largo de dos segundos antes de la siguiente.",
    "",
    "#### TRANSCRIPCIÓN",
    ...lines,
  ].join("\n");
}

export type Cue = { start: number; end: number };

/**
 * Corta el audio de una toma en `n` piezas por sus silencios más largos (PCM de 16 bits, un canal).
 * Devuelve null si no salen `n` piezas limpias: entonces no se guarda y el bombo usa la voz del móvil.
 */
export function splitTake(pcm: Int16Array, rate: number, n: number): Cue[] | null {
  const FPS = 100;
  const per = Math.max(1, Math.round(rate / FPS));
  const rms: number[] = [];
  for (let i = 0; i < pcm.length; i += per) {
    let sum = 0;
    const end = Math.min(pcm.length, i + per);
    for (let j = i; j < end; j++) sum += pcm[j] * pcm[j];
    rms.push(Math.sqrt(sum / (end - i)));
  }
  const loud = rms.filter((x) => x > 0).sort((a, b) => a - b);
  if (!loud.length || n < 1) return null;
  const ref = loud[Math.min(loud.length - 1, Math.floor(loud.length * 0.95))];
  const quiet = (x: number) => x < ref * 0.06;
  const first = rms.findIndex((x) => !quiet(x));
  let last = rms.length - 1;
  while (last > first && quiet(rms[last])) last--;
  if (first < 0) return null;

  // Silencios de al menos 0,25 s entre el primer y el último sonido
  const gaps: { from: number; to: number; len: number }[] = [];
  let run = -1;
  for (let i = first; i <= last; i++) {
    if (quiet(rms[i])) { if (run < 0) run = i; }
    else if (run >= 0) {
      if (i - run >= 25) gaps.push({ from: run, to: i, len: i - run });
      run = -1;
    }
  }
  if (gaps.length < n - 1) return null;
  const chosen = [...gaps].sort((a, b) => b.len - a.len).slice(0, n - 1).sort((a, b) => a.from - b.from);
  const dur = pcm.length / rate;
  const r2 = (x: number) => Math.round(x * 1000) / 1000;
  const cues = Array.from({ length: n }, (_, i) => ({
    start: r2(Math.max(0, (i === 0 ? first : chosen[i - 1].to) / FPS - 0.04)),
    end: r2(Math.min(dur, (i === n - 1 ? last + 1 : chosen[i].from) / FPS + 0.08)),
  }));
  // Cada pieza es una frase corta: ni un chasquido suelto ni dos líneas pegadas
  if (cues.some((c) => c.end - c.start < 0.2 || c.end - c.start > 4.5)) return null;
  return cues;
}

/** Las piezas de la voz guardada: dónde empieza y acaba cada una dentro del audio. */
export type BomboVoice = { url: string; cues: Partial<Record<ClipKey, Cue>> };

const ALL_KEYS = TAKES.flatMap((t) => t.clips.map((c) => c.key));

/** Lee lo guardado (puede venir de otra versión o a medias): o están todas las piezas o nada. */
export function readBomboCues(raw: unknown): BomboVoice["cues"] | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: BomboVoice["cues"] = {};
  for (const k of ALL_KEYS) {
    const c = r[k] as Partial<Cue> | undefined;
    if (!c || typeof c.start !== "number" || typeof c.end !== "number" || !(c.end > c.start)) return null;
    out[k] = { start: c.start, end: c.end };
  }
  return out;
}

/**
 * El orden en que suena todo para un número: al caer la bola, en cada cifra (primero «Tercera cifra»
 * mientras gira y luego la cifra justo cuando se queda fija) y al final, el número entero cifra a cifra.
 */
export function bomboSequence(number: number, total: number, sold: boolean) {
  const digits = String(number).padStart(String(total).length, "0").split("").map(Number);
  const many = digits.length > 1;
  return {
    start: ["start"] as ClipKey[],
    digits: many ? digits.map((d, i) => ({ ord: `ord${Math.min(i, 4)}` as ClipKey, digit: `d${d}` as ClipKey })) : [],
    end: ["ganador", ...digits.map((d) => `d${d}` as ClipKey), sold ? "enhorabuena" : "novendido"] as ClipKey[],
  };
}

// ── Sin la voz de Don Rayo: la voz del móvil, con frases enteras y sin forzar el tono ──
const say = (text: string): Line => ({ text, rate: 0.95, pitch: 1 });

/** Lo que dice la voz del móvil en cada momento (se espera a que acabe una frase antes de la siguiente). */
export function bomboCalls(number: number, total: number, sold: boolean): { start: Line[]; digits: { ord: Line; digit: Line }[]; end: Line[] } {
  const digits = String(number).padStart(String(total).length, "0").split("").map(Number);
  return {
    start: [say("¡Atención, que sale la bola!")],
    // Con una sola cifra no hay «primera cifra»: se canta el número al final
    digits: digits.length > 1 ? digits.map((d, i) => ({ ord: say(`${ORDINAL[i] ?? "Siguiente"} cifra…`), digit: say(`¡${CIFRAS[d]}!`) })) : [],
    end: [
      say(`¡El número ganador es el ${number}!`),
      sold ? say("¡Enhorabuena!") : say("Este número no se vendió."),
    ],
  };
}
