/** Especial Matchday (v3.5.0, ampliado en v3.6.0): la portada de Inicio según el momento del partido. Sin dependencias del servidor. */
import { kickoffDate, todayMadrid, type MatchRow } from "./matches.ts";
import { liveOverAt } from "./live.ts";

/**
 * - eve: la víspera («Mañana jugamos»).
 * - day: el día del partido, antes del pitido inicial.
 * - live: ya ha empezado y aún no hay resultado.
 * - final: el partido de hoy ya tiene resultado.
 * - post: post partido, el resultado se queda en portada hasta 24 horas después de acabar el partido.
 * - week: semana normal, falta más de un día para el próximo partido (no la devuelve matchdayPhase).
 */
export type MatchdayPhase = "eve" | "day" | "live" | "final" | "post" | "week";

/** Días hacia atrás en los que puede caer un post partido (para la consulta). */
export const POST_DAYS = 2;
/** 4.37.1 · Horas que el post partido sigue en portada después de cerrarse la votación del MVP, para ver la gala. */
const AFTER_MVP_HOURS = 12;
/** Horas que el resultado se queda en portada después de acabar el partido (v3.24.0). */
const POST_HOURS = 24;
/** Lo que damos por duración del partido, desde el pitido inicial, para saber cuándo acabó. */
const MATCH_MS = 2 * 3600_000;

/**
 * Hasta cuándo se queda el resultado en portada: 24 horas después de acabar (sin hora, se cuenta desde las 14:00).
 * 4.37.1 · Si la votación del MVP cierra más tarde (acta de última hora), hasta 12 horas después de que cierre,
 * para que la gala del ganador salga en Inicio.
 */
function postUntil(m: Pick<MatchRow, "match_date" | "kickoff">, mvpCloses?: string | null): Date {
  const base = kickoffDate(m).getTime() + MATCH_MS + POST_HOURS * 3600_000;
  const mvp = mvpCloses ? new Date(mvpCloses).getTime() + AFTER_MVP_HOURS * 3600_000 : 0;
  return new Date(Math.max(base, mvp));
}

/** "2026-11-08" + n días */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function matchdayPhase(m: Pick<MatchRow, "match_date" | "kickoff" | "status" | "live_started_at"> & { competition?: MatchRow["competition"] }, now: Date = new Date(), mvpCloses: string | null = null): MatchdayPhase | null {
  const today = todayMadrid(now);
  if (m.status === "played") {
    if (m.match_date === today) return "final";
    // 4.57.1 · El resultado de un amistoso solo se queda en portada ese mismo día (sin post partido al día siguiente)
    if (m.competition === "friendly") return null;
    return m.match_date < today && now.getTime() < postUntil(m, mvpCloses).getTime() ? "post" : null;
  }
  if (m.status !== "scheduled") return null;
  if (m.match_date === addDays(today, 1)) return "eve";
  if (m.match_date !== today) return null;
  // Si quien lleva el directo ya ha dado el pitido inicial, está en juego aunque no sea la hora
  if (m.live_started_at) return "live";
  return m.kickoff && kickoffDate(m).getTime() <= now.getTime() ? "live" : "day";
}

/**
 * 4.37.1 · En juego, a partir de cuándo damos el partido por acabado aunque no haya resultado todavía
 * (la portada pasa a «Pitido final» y espera el acta). Ver liveOverAt.
 */
export function matchOverAt(m: Pick<MatchRow, "match_date" | "kickoff" | "live_started_at" | "live_second_at">): Date | null {
  return liveOverAt({ kickoff: m.kickoff ? kickoffDate(m).toISOString() : null, started: m.live_started_at, second: m.live_second_at });
}

/** Título de la portada cuando ya ha pasado el tiempo del partido y aún no hay resultado. */
export const OVER_TITLE = "Pitido final";

export const PHASE_TITLE: Record<MatchdayPhase, string> = {
  eve: "Mañana jugamos",
  day: "Matchday",
  live: "En juego",
  final: "Final",
  post: "Post partido",
  week: "Próximo partido",
};
