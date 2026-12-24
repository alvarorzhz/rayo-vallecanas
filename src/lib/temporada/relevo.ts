/**
 * 5.30.0 · El relevo entre dos ligas de la misma temporada: «Se acabó el Apertura» y «Empieza la Clausura».
 * 5.31.0 · Y otras escenas de las que se ven una vez: el primer día de un fichaje, el fin de la temporada, los 50 o 100
 * partidos y el primer gol de cada uno, la mañana de partido y el estreno de temporada en septiembre. Aquí se decide cuándo toca cada animación y se preparan sus datos. Puro, con pruebas; lo que lee está en relevo-server.ts.
 */
import { DEFAULT_UP } from "../liga/league-outlook.ts";

export type TurnGame = { /** null: copa o torneo, sin liga. */ competition: string | null; date: string; status: string };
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

// ───────────────────────── 5.31.0 · Las demás escenas ─────────────────────────

/** Lo ya visto se apunta en la cuenta, cada cosa en su casilla: ver una no hace olvidar otra. */
const SEEN_FIELDS = ["relevo", "bienvenida", "temporada", "partidos", "gol", "dia", "vuelta"] as const;
export type SeenField = (typeof SEEN_FIELDS)[number];
export type ScenesSeen = Record<SeenField, string | null>;
const FIELD: Record<string, SeenField> = { cierre: "relevo", estreno: "relevo", fichaje: "bienvenida", temporada: "temporada", partidos: "partidos", gol: "gol", dia: "dia", vuelta: "vuelta" };
/** Casilla de una marca («cierre-15868» → relevo, «partidos-50» → partidos). null si no es una marca de las nuestras. */
export function seenField(key: unknown): SeenField | null {
  const m = typeof key === "string" ? key.match(/^([a-z]+)-\d[\d-]{0,11}$/) : null;
  return m && Object.hasOwn(FIELD, m[1]) ? FIELD[m[1]] : null;
}

/** Lo que consta en la cuenta (user_metadata). */
export const readSeen = (meta: Record<string, unknown>) =>
  Object.fromEntries(SEEN_FIELDS.map((f) => [f, typeof meta[f] === "string" ? meta[f] : null])) as ScenesSeen;

/** Desde cuándo hay bienvenida: a quien ya estaba en el equipo no se le recibe como si llegara hoy. */
export const WELCOME_SINCE = "2026-12-24";
const WELCOME_DAYS = 60;
export const WELCOME_KEY = "fichaje-1";
/** ¿Es un fichaje reciente? `created`: alta de su ficha. */
export function isSigning(created: string, today: string): boolean {
  const day = created.slice(0, 10);
  return day >= WELCOME_SINCE && days(day, today) <= WELCOME_DAYS;
}

export const seasonKey = (season: string) => `temporada-${season.replace("/", "-")}`;
/**
 * ¿Se puede despedir la temporada? «auto»: ha terminado la última liga (una posterior al Apertura) y no queda ningún
 * partido oficial. «cerrada»: solo si el superadministrador la da por terminada. null: aún no hay nada que despedir.
 */
export function seasonEnd(comps: TurnComp[], games: TurnGame[], today: string): "auto" | "cerrada" | null {
  const played = games.filter((g) => g.status === "played").sort((a, b) => a.date.localeCompare(b.date));
  if (played.length < MIN_PLAYED || played[played.length - 1].date >= today) return null;
  const lastLeague = [...played].reverse().find((g) => g.competition)?.competition;
  const c = comps.find((x) => x.competition === lastLeague);
  return c && c.finished && !/apertura/i.test(c.name ?? "") && !games.some(pending) ? "auto" : "cerrada";
}

/** Con menos gente la plantilla aún se está preparando. */
const MIN_SQUAD = 7;
export const openingKey = (season: string) => `vuelta-${season.replace("/", "-")}`;
/**
 * ¿Toca «Vuelve el Rayo»? Con la plantilla nueva hecha y algún partido a la vista (aunque sea amistoso), hasta tres
 * semanas después del primero oficial. `start`: día de ese primer partido oficial, si ya hay calendario.
 */
export const seasonOpening = (o: { start: string | null; hasNext: boolean; squad: number }, today: string): boolean =>
  o.squad >= MIN_SQUAD && o.hasNext && (!o.start || days(o.start, today) <= TURN_DAYS);

export const MILESTONES = [100, 50] as const;
/**
 * ¿Está recién llegado a 50 o a 100 partidos? `total`: los que enseña su cromo entre todas las temporadas. `recent`:
 * partidos oficiales del equipo en las últimas tres semanas (como mucho ha jugado esos desde que llegó).
 */
export function milestoneOf(total: number, recent: number): number | null {
  return MILESTONES.find((s) => total >= s && total < s + recent) ?? null;
}
/**
 * Día en que llegó a la cifra. `dates`: sus partidos con acta, en orden. Si el cromo suma más (partidos de antes de las
 * actas), los que faltan van delante. null si la cifra cae en uno de esos o aún no ha llegado.
 */
export function reachedOn(dates: string[], total: number, step: number): string | null {
  return dates[step - 1 - Math.max(0, total - dates.length)] ?? null;
}
/**
 * Quién ha metido su primer gol en los últimos partidos. `recent`: goles con acta de las últimas tres semanas; `total`:
 * los que enseña su cromo entre todas las temporadas. Si son los mismos, antes no tenía ninguno.
 */
export function firstGoals(recent: { scorer_id: string; date: string }[], total: Map<string, number>): Map<string, string> {
  const by = new Map<string, string[]>();
  for (const g of recent) by.set(g.scorer_id, [...(by.get(g.scorer_id) ?? []), g.date]);
  return new Map([...by].filter(([id, list]) => (total.get(id) ?? 0) <= list.length).map(([id, list]) => [id, list.sort()[0]]));
}
export const GOAL_KEY = "gol-1";
export const dayKey = (date: string) => `dia-${date}`;

/** Desde el día siguiente al partido y durante tres semanas. */
export const milestoneTime = (day: string, today: string) => day < today && days(day, today) <= TURN_DAYS;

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
export type Shirt = { number: number | null; gk: boolean };
export type SceneMatch = NonNullable<EstrenoData["match"]>;
/** 5.31.0 · El primer día de un fichaje: su camiseta, el túnel y el equipo haciéndole el pasillo. */
export type FichajeData = {
  kind: "fichaje"; key: string; name: string; shirt: Shirt; position: string;
  mates: Shirt[]; match: SceneMatch | null; href: string;
  /** Marca de la animación de liga que toque ese día: también lleva camiseta y túnel, y dos seguidas cansan. */
  also: string | null;
};
export type Award = Star & { shirts: Shirt[] };
/** 5.31.0 · Se acabó la temporada: todos los goles del año, los premios y hasta septiembre. */
export type TemporadaData = {
  kind: "temporada"; key: string; season: string;
  W: number; D: number; L: number; gf: number; ga: number;
  leagues: { name: string; pos: number | null }[];
  reel: string[]; awards: Award[];
  mine: { name: string; text: string } | null; href: string;
};
/** 5.31.0 · Tus 50 (o 100) partidos: el primero, todos los rivales desde entonces y tus números. */
export type HitoData = {
  kind: "hito"; key: string; step: number; name: string; shirt: Shirt;
  first: { rival: TurnRival; when: string; score: string } | null;
  rivals: TurnRival[]; stats: { label: string; value: number }[]; /** El primero del club en llegar. */ pioneer: boolean; href: string;
};
/** 5.31.0 · Tu primer gol con el Rayo. */
export type GolData = {
  kind: "gol"; key: string; name: string; shirt: Shirt;
  rival: TurnRival; when: string; /** Marcador, con el local delante. */ score: string; home: boolean;
  /** De quién fue el pase. */ assist: string | null; href: string;
};
/** 5.31.0 · Mañana de partido, para quien ha dicho «Voy». Dura unos segundos y se va sola. */
export type DiaData = { kind: "dia"; key: string; name: string; shirt: Shirt; rival: TurnRival; hour: string | null; venue: string | null; locker: string | null };
/** 5.31.0 · Vuelve el Rayo: se abren las puertas y sale la plantilla de la temporada nueva, con los fichajes al final. */
export type VueltaData = {
  kind: "vuelta"; key: string; season: string; squad: (Shirt & { name: string; signing: boolean; me: boolean })[];
  match: SceneMatch | null;
};
export type TurnData = CierreData | EstrenoData | FichajeData | TemporadaData | HitoData | GolData | DiaData | VueltaData;
