/**
 * 4.46.0 · El número del icono de la app: cuántas cosas de «Te toca» esperan tu respuesta.
 * Aquí solo la elección de partidos (sin servidor, para poder probarla); es la misma regla que usa Inicio.
 */
import type { MatchdayPhase } from "../partidos/matchday.ts";

type M = { id: string; callup_published_at: string | null; status: string };
const callupOpen = (m: M) => !!m.callup_published_at && (m.status === "scheduled" || m.status === "postponed");

/**
 * De qué partido van la convocatoria, la porra y el MVP que te tocan.
 * · Víspera y día del partido: el de la portada.
 * · Final y post partido: el MVP del que se acaba de jugar; convocatoria y porra, del siguiente.
 * · Semana normal: el siguiente.
 */
export function pendingTargets<T extends M>(focus: { m: T; phase: MatchdayPhase } | null, next: T | null) {
  const final = !!focus && (focus.phase === "final" || focus.phase === "post");
  const afterMatch = final && next?.id !== focus!.m.id;
  const ahead = !!focus && !afterMatch && (focus.phase === "eve" || focus.phase === "day");
  const callup = ahead ? (callupOpen(focus!.m) ? focus!.m : null) : (!focus || afterMatch) && next && callupOpen(next) ? next : null;
  const porra = ahead ? focus!.m : (!focus || afterMatch) ? next : null;
  return { callup, porra, mvp: final ? focus!.m : null };
}

/** Lo que cabe en el icono: a partir de 99, 99. */
export const badgeNumber = (n: number) => Math.max(0, Math.min(99, Math.floor(n || 0)));
