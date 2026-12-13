/**
 * 4.41.2 · Copias en el móvil de lo que se escribe en el editor de La Voz.
 *
 * Hay dos huecos por pieza (en localStorage):
 * · `rv-voz-<id|nueva>`: lo que se está escribiendo ahora. Se guarda siempre, también con el aviso de copia
 *   en pantalla (antes, con el aviso a la vista no se guardaba nada y lo escrito se perdía si la página se recargaba).
 * · `rv-voz-<id|nueva>:aparte`: la copia que se ofrece recuperar. Al abrir el editor, la copia de la vez anterior
 *   pasa aquí, así no se pisa con lo nuevo. Al recuperar, lo que había en pantalla pasa aquí y se puede volver a ello.
 * Las copias de hace más de STALE_DAYS días se tiran: una crónica olvidada no debe salir al escribir otra cosa.
 */
import { KIND_LABEL, type NewsKind } from "./news.ts";
import { madridFormat } from "../comun/dates.ts";

export type Snap = {
  kind: NewsKind; matchId: string; playerId: string; sponsorId: string; kicker: string; title: string; summary: string;
  body: string; byline: string; notes: string; cover: string; caption: string; questions: string[];
};
export type DraftCopy = { snap: Snap; at: number };

export const STALE_DAYS = 30;
const DAY = 86_400_000;

export const draftKeyFor = (articleId: string | null | undefined) => `rv-voz-${articleId ?? "nueva"}`;
export const asideKeyFor = (key: string) => `${key}:aparte`;

/** Lee una copia guardada; null si no hay o no tiene la forma esperada. */
export function parseCopy(raw: string | null): DraftCopy | null {
  try {
    const v = JSON.parse(raw ?? "null");
    return v && typeof v.at === "number" && v.snap && typeof v.snap.body === "string" && Array.isArray(v.snap.questions) ? v : null;
  } catch {
    return null;
  }
}

export const isStale = (at: number, now = Date.now()) => now - at > STALE_DAYS * DAY;

/**
 * ¿Sobra esta copia? Sí si es igual a lo que ya hay en pantalla, si es más vieja que lo guardado en el servidor
 * o si lleva más de STALE_DAYS días olvidada.
 */
export function copyIsUseless(c: DraftCopy, currentJson: string, savedAt: number | null, now = Date.now()): boolean {
  return JSON.stringify(c.snap) === currentJson || (savedAt !== null && c.at <= savedAt) || isStale(c.at, now);
}

/** ¿Hay algo escrito en esta copia? (para no ofrecer recuperar una pantalla en blanco) */
export function hasContent(s: Snap): boolean {
  return [s.kicker, s.title, s.summary, s.body, s.notes].some((x) => x.trim() !== "") || s.questions.some((q) => q.trim() !== "");
}

/** Qué es la copia, en palabras: «una entrevista a Iván (5 preguntas)», «una crónica: «Remontada en Tejares»». */
export function describeCopy(s: Snap, playerName?: string | null): string {
  const label = KIND_LABEL[s.kind]?.toLowerCase() ?? "pieza";
  const art = s.kind === "comunicado" ? "un" : "una";
  const who = s.kind === "entrevista" && playerName ? ` a ${playerName}` : "";
  const qs = s.questions.filter((q) => q.trim()).length;
  const title = s.title.trim();
  const detail = title ? `: «${title.length > 60 ? `${title.slice(0, 57)}…` : title}»` : qs ? ` (${qs} ${qs === 1 ? "pregunta" : "preguntas"})` : "";
  return `${art} ${label}${who}${detail}`;
}

/** Fecha completa con el mes: antes ponía solo «lunes 3, 20:15» y una copia de hace semanas parecía de hoy. */
export function copyDate(at: number): string {
  return madridFormat({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(at));
}
