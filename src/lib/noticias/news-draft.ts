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

// ------------------------------------------------------------------ 5.23.0 · Con el borrador guardándose solo en la app
/** Titular provisional: la base de datos exige uno y el borrador se guarda aunque aún no lo tenga. */
export const UNTITLED = "Sin titular";

/** ¿Dicen lo mismo? El servidor guarda sin espacios al principio y al final, así que esos no cuentan. */
export function sameSnap(a: Snap, b: Snap): boolean {
  const norm = (s: Snap) => JSON.stringify([s.kind, s.matchId, s.playerId, s.sponsorId, s.kicker, s.title, s.summary, s.body, s.byline, s.notes, s.cover, s.caption, s.questions].map((x) => (Array.isArray(x) ? x.map((q) => q.trim()).filter(Boolean) : x.trim())));
  return norm(a) === norm(b);
}

/**
 * De una copia del móvil, lo que merece la pena ofrecer (null si nada).
 * Las preguntas de una entrevista no viajan a la app hasta que se mandan: si la pieza guardada es más nueva que la
 * copia (el borrador se guarda solo), el texto sobra, pero las preguntas que no estén en ella se conservan.
 */
export function copyToOffer(c: DraftCopy, current: Snap, savedAt: number | null, now = Date.now()): Snap | null {
  if (isStale(c.at, now) || !hasContent(c.snap)) return null;
  const snap = savedAt !== null && c.at <= savedAt
    ? hasUnsentQuestions(c.snap, current) ? { ...current, questions: c.snap.questions } : null
    : c.snap;
  return snap && !sameSnap(snap, current) ? snap : null;
}

export function hasUnsentQuestions(c: Snap, current: Pick<Snap, "kind" | "playerId" | "questions">): boolean {
  const qs = (x: string[]) => x.map((q) => q.trim()).filter(Boolean);
  const mine = qs(c.questions);
  return c.kind === "entrevista" && current.kind === "entrevista" && c.playerId === current.playerId && mine.length > 0 && JSON.stringify(mine) !== JSON.stringify(qs(current.questions));
}
