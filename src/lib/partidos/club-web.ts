/** 5.15.0 · Web pública del club (/club): lo que devuelve club_public() y en qué momento del partido estamos. */
import { kickoffDate, type MatchRow, type Rival } from "./matches.ts";
import { matchdayPhase } from "./matchday.ts";

export type ClubMatch = Pick<MatchRow, "match_date" | "kickoff" | "is_home" | "competition" | "round" | "venue" | "maps_url" | "status" | "goals_for" | "goals_against"> & {
  rival: Pick<Rival, "name" | "short_name" | "crest_url" | "color">;
};
/** last: solo durante un día desde que acaba el partido (lo decide la base de datos). */
export type ClubWeb = { next: ClubMatch | null; last: ClubMatch | null };

export type NextMoment = "week" | "eve" | "day" | "live" | "over";
export const NEXT_TITLE: Record<NextMoment, string> = {
  week: "Próximo partido",
  eve: "Mañana jugamos",
  day: "Hoy jugamos",
  live: "En juego",
  over: "Pitido final",
};

/** Lo que damos por duración del partido desde el pitido inicial. */
const MATCH_MS = 2 * 3600_000;

/** Momento del próximo partido. «over»: ya ha acabado y todavía no hay resultado. */
export function nextMoment(m: Pick<ClubMatch, "match_date" | "kickoff" | "status">, now: Date = new Date()): NextMoment {
  const phase = matchdayPhase({ ...m, live_started_at: null }, now);
  if (phase === "live") return now.getTime() >= kickoffDate(m).getTime() + MATCH_MS ? "over" : "live";
  return phase === "eve" || phase === "day" ? phase : "week";
}
