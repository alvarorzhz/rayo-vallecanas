/**
 * Sanciones del comité apuntadas a mano (v4.38.1). La web de la liga ya no las publica:
 * un gestor apunta cuántos partidos y la app descuenta los partidos oficiales (liga y copa)
 * jugados después de apuntarla. Cálculo puro, para poder probarlo.
 */

export type Suspension = { id: string; player_id: string; matches: number; reason: string | null; created_at: string };

/** Lo justo de un partido para saber si sirve para cumplir la sanción. */
export type ServedMatch = { match_date: string; kickoff: string | null; status: string; competition: string };

export type SuspensionState = Suspension & { served: number; left: number };

/** Los partidos amistosos y los torneos no cuentan para cumplir una sanción del comité. */
export const SERVES = new Set(["league", "cup"]);

const madrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** «AAAA-MM-DD HH:MM» en hora de Madrid. */
export const madridStamp = (iso: string) => madrid.format(new Date(iso)).replace(",", "");

/**
 * Cuenta los partidos oficiales jugados después de apuntarla. Un partido sin hora del mismo día
 * se da por jugado antes (la sanción se apunta cuando sale del comité, después del partido).
 */
export function suspensionState(s: Suspension, matches: ServedMatch[]): SuspensionState {
  const from = madridStamp(s.created_at);
  const served = matches.filter((m) =>
    m.status === "played" && SERVES.has(m.competition) && `${m.match_date} ${(m.kickoff ?? "00:00").slice(0, 5)}` > from).length;
  const done = Math.min(served, s.matches);
  return { ...s, served: done, left: s.matches - done };
}

/** Sanciones de cada jugador, de la más reciente a la más antigua, y la que tiene pendiente (si hay). */
export function suspensionsByPlayer(rows: Suspension[], matches: ServedMatch[]) {
  const out = new Map<string, { active: SuspensionState | null; all: SuspensionState[] }>();
  for (const r of [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const st = suspensionState(r, matches);
    const cur = out.get(r.player_id) ?? { active: null, all: [] };
    cur.all.push(st);
    if (st.left > 0 && !cur.active) cur.active = st;
    out.set(r.player_id, cur);
  }
  return out;
}

export const partidos = (n: number) => `${n} ${n === 1 ? "partido" : "partidos"}`;
