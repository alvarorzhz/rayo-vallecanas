/**
 * 5.30.0 · El relevo entre dos ligas de la misma temporada: «Se acabó el Apertura» y «Empieza la Clausura».
 * Aquí se decide cuándo toca cada animación y se preparan sus datos. Puro, con pruebas; lo que lee está en relevo-server.ts.
 */
import { DEFAULT_UP } from "../liga/league-outlook.ts";

export type TurnGame = { competition: string; date: string; status: string };
export type TurnComp = { competition: string; name: string | null; finished: boolean };
/** cierre: se acabó el Apertura. estreno: empieza la Clausura. `key` es lo que se apunta como visto. */
export type LeagueTurn = { kind: "cierre" | "estreno"; competition: string; key: string };

/** Con menos partidos jugados no hay nada que despedir. */
const MIN_PLAYED = 5;
/** Días que se puede ver cada animación si aún no se ha entrado: desde el último partido o desde el primero. */
export const TURN_DAYS = 21;

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const pending = (g: TurnGame) => g.status === "scheduled" || g.status === "postponed";

/**
 * ¿Toca despedir el Apertura o estrenar la Clausura? El cierre, desde el día siguiente al último partido (ese día manda
 * el resultado y el acta aún puede estar a medias). El estreno, en cuanto la liga nueva tiene partidos en la app, aunque
 * falten días para el primero: es cuando se conocen los rivales. En cuanto hay estreno, el cierre ya no sale.
 */
export function leagueTurn(comps: TurnComp[], games: TurnGame[], today: string): LeagueTurn | null {
  const opening = comps.find((c) => /apertura/i.test(c.name ?? ""));
  if (!opening) return null;
  const mine = games.filter((g) => g.competition === opening.competition);
  const played = mine.filter((g) => g.status === "played").map((g) => g.date).sort();
  if (played.length < MIN_PLAYED || (!opening.finished && mine.some(pending))) return null;
  const last = played[played.length - 1];
  if (last >= today) return null;

  // La liga siguiente: la que empieza después del último partido del Apertura
  const first = (c: TurnComp) => games.filter((g) => g.competition === c.competition && g.status !== "cancelled").map((g) => g.date).sort()[0];
  const next = comps.filter((c) => c !== opening).map((c) => ({ c, start: first(c) }))
    .filter((x) => x.start && x.start > last).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (next) return days(next.start, today) > TURN_DAYS ? null : { kind: "estreno", competition: next.c.competition, key: `estreno-${next.c.competition}` };
  return days(last, today) > TURN_DAYS ? null : { kind: "cierre", competition: opening.competition, key: `cierre-${opening.competition}` };
}

/** «F7 - LIGA 4ª DIVISIÓN APERTURA | GRUPO I» → { level: 4, label: "4ª División, grupo I" } */
export function divisionOf(name: string | null | undefined): { level: number; label: string } | null {
  const m = (name ?? "").match(/(\d+)\s*[ªa]\s*DIVISI[OÓ]N/i);
  if (!m) return null;
  const g = name!.match(/GRUPO\s+([A-Z0-9]+)\b/i);
  return { level: Number(m[1]), label: `${m[1]}ª División${g ? `, grupo ${g[1].toUpperCase()}` : ""}` };
}

/** Cada gol del Rayo, en orden, con quien lo metió. "" si el acta no lo dice (o fue en propia puerta). */
export function goalReel(matches: { id: string; goals_for: number | null }[], goals: { match_id: string; scorer_id: string | null }[], nameOf: (id: string) => string): string[] {
  return matches.flatMap((m) => {
    const names = goals.filter((g) => g.match_id === m.id).map((g) => (g.scorer_id ? nameOf(g.scorer_id) : ""));
    return Array.from({ length: m.goals_for ?? 0 }, (_, i) => names[i] ?? "");
  });
}

/** Los primeros de una cuenta (goles, asistencias…): con empate, todos. null si nadie tiene nada. */
export function leaders(ids: (string | null)[]): { ids: string[]; n: number } | null {
  const count = new Map<string, number>();
  for (const id of ids) if (id) count.set(id, (count.get(id) ?? 0) + 1);
  const n = Math.max(0, ...count.values());
  return n ? { ids: [...count].filter(([, c]) => c === n).map(([id]) => id), n } : null;
}

/** «Dani», «Dani y Javi», «Dani, Javi y 2 más» */
export function namesLine(names: string[]): string {
  if (names.length <= 2) return names.join(" y ");
  return `${names[0]}, ${names[1]} y ${names.length - 2} más`;
}

/**
 * ¿Hemos subido? Solo se dice con la clasificación cerrada (todos con los mismos partidos): si a alguno le falta uno,
 * se calla, que es peor cantar un ascenso que luego no es. `up`: cuántos suben.
 */
export function promoted(rows: { pos: number; played: number }[], pos: number, up = DEFAULT_UP): boolean {
  return rows.length > up && rows.every((r) => r.played === rows[0].played) && pos <= up;
}

export type Star = { label: string; name: string; value: string };
export type CierreData = {
  kind: "cierre"; key: string; league: string; division: string | null;
  pos: { pos: number; total: number } | null; up: boolean;
  W: number; D: number; L: number; gf: number; ga: number;
  reel: string[]; stars: Star[];
  /** Lo de quien mira, si es jugador. */
  mine: { name: string; text: string } | null;
  href: string;
};
export type TurnRival = { name: string; short_name: string | null; color: string | null; crest_url: string | null };
export type EstrenoData = {
  kind: "estreno"; key: string; league: string; division: string | null; /** Categoría más alta que la del Apertura. */ higher: boolean;
  shirt: { name: string; number: number | null; gk: boolean } | null;
  rivals: TurnRival[]; /** Partidos por jugar. */ games: number;
  /** El primer partido; si ya se ha jugado, el siguiente. */
  match: { rival: TurnRival; home: boolean; when: string; venue: string | null; first: boolean } | null;
};
export type TurnData = CierreData | EstrenoData;
