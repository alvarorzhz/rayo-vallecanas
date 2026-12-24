import "server-only";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logDbError } from "@/lib/comun/db-result";
import { seasonOf } from "@/lib/comun/season";
import { keepSaved } from "@/lib/liga/saved-table";
import { openSession } from "@/lib/liga/league-sync";
import { parseCalendar, parseCompetitionName, parseTable } from "@/lib/liga/league-parse";
import { teamGames } from "@/lib/liga/standings";
import { remainingByTeam } from "@/lib/liga/league-outlook";
import type { LeagueRow, StandingRow } from "@/lib/liga/league-parse";
import { leagueForecast, type Forecast } from "@/lib/liga/league-forecast";

export type { StandingRow } from "@/lib/liga/league-parse";

/**
 * Clasificación de la liga (futormes · table.aspx). Se guarda en caché media hora y se refresca al sincronizar.
 * 5.32.0 · Cada lectura buena queda además en league_tables: si la web no contesta o la liga quita una competición
 * antigua, las pantallas de clasificación enseñan la última guardada (getTableOrSaved).
 */

export type LeagueTable = { competition: string | null; rows: StandingRow[]; round: string | null; fetchedAt: string; /** 4.20.0 · si se pudo leer el calendario (para «Lo que queda») */ withCalendar?: boolean; /** 4.25.0 · partidos de la liga (jugados y por jugar), para la previsión */ games?: LeagueRow[]; /** 5.32.0 · no es de ahora: es la última que se guardó */ saved?: boolean };

const TABLE_TAG = "league-table";

/** Última clasificación guardada de una liga, o null si no hay. */
async function savedTable(competition: string): Promise<LeagueTable | null> {
  const { data } = await createAdminClient().from("league_tables").select("data").eq("competition", competition).maybeSingle<{ data: LeagueTable }>();
  return data ? { ...data.data, saved: true } : null;
}

/** Lee la clasificación de la web de la liga y la guarda. */
async function load(competition: string): Promise<LeagueTable> {
  const fresh = await read(competition);
  const saved = await savedTable(competition);
  if (saved && keepSaved(saved, fresh)) return saved;
  logDbError(await createAdminClient().from("league_tables").upsert({ competition, data: fresh, saved_at: fresh.fetchedAt }), "liga (clasificación guardada)");
  return fresh;
}

/**
 * Guarda la clasificación de todas las ligas de la temporada (la llama la tarea de cada mañana): así la del Apertura
 * recoge también los partidos de otros equipos que se jueguen después de cambiar a la Clausura. Devuelve cuántas.
 */
export async function saveSeasonTables(): Promise<number> {
  const { data } = await createAdminClient().from("league_competitions").select("competition").eq("season", seasonOf()).returns<{ competition: string }[]>();
  let n = 0;
  for (const c of data ?? []) {
    try {
      if (!(await load(c.competition)).saved) n++;
    } catch (e) {
      console.error("No se ha podido guardar la clasificación:", e instanceof Error ? e.message : e);
    }
  }
  return n;
}

async function read(competition: string): Promise<LeagueTable> {
  const sess = await openSession(competition);
  const [table, calendar] = await Promise.all([sess.get("table.aspx"), sess.get("calendar.aspx").catch(() => "")]);
  const base = parseTable(table);
  if (!base.length) throw new Error("No se ha encontrado la clasificación en la web de la liga.");

  // Racha y últimos partidos de cada equipo, y última jornada jugada, desde el calendario
  const games = parseCalendar(calendar);
  const { byTeam, round } = teamGames(games);
  const left = remainingByTeam(games);
  const comp = parseCompetitionName(sess.situation);
  return {
    competition: comp,
    round,
    rows: base.map((r) => ({ ...r, form: byTeam.get(r.teamId)?.form ?? [], last: byTeam.get(r.teamId)?.last ?? [], left: left.get(r.teamId) ?? 0 })),
    fetchedAt: new Date().toISOString(),
    withCalendar: games.length > 0,
    games,
  };
}

const cached = unstable_cache(load, ["league-table-v4"], { revalidate: 1800, tags: [TABLE_TAG] });

/**
 * 4.25.0 · «¿Subimos?»: el resto de la liga simulado 10.000 veces. Se calcula en el servidor una
 * vez por clasificación (misma caché que la tabla, así que se rehace tras cada resultado).
 */
const forecastCached = unstable_cache(
  async (competition: string, team: string) => {
    const t = await cached(competition);
    return t.games?.length ? leagueForecast(t.rows, t.games, team) : null;
  },
  ["league-forecast-v1"],
  { revalidate: 1800, tags: [TABLE_TAG] },
);

/**
 * 5.21.0 · Lo que una pantalla espera a la web de la liga cuando no hay nada guardado. Antes eran 2,5 s: abrir Partidos
 * con la web de la liga caída o con la caché recién vaciada tardaba siempre eso de más. Quien no tenga prisa
 * (imágenes, crónicas) pasa su propio tiempo.
 */
const SCREEN_MS = 800;
/** Si la web de la liga acaba de fallar, durante este rato las pantallas ni la esperan. */
const DOWN_MS = 60_000;
const down = new Map<string, number>();

/** Previsión de la liga para nuestro equipo, o null si no hay datos o la web de la liga no responde. */
export async function getForecast(competition: string, team: string): Promise<Forecast | null> {
  if (!/^\d{1,9}$/.test(competition) || !/^\d{1,12}$/.test(team)) return null;
  try {
    return await forecastCached(competition, team);
  } catch (e) {
    down.set(competition, Date.now() + DOWN_MS);
    console.error("No se ha podido calcular la previsión de la liga:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Como getForecast, pero si tarda más de `ms` devuelve null. */
export function getForecastQuick(competition: string, team: string, ms = SCREEN_MS): Promise<Forecast | null> {
  return within(competition, () => getForecast(competition, team), ms);
}

/** Clasificación de la competición, o null si la web de la liga no responde. */
export async function getLeagueTable(competition: string): Promise<LeagueTable | null> {
  if (!/^\d{1,9}$/.test(competition)) return null;
  try {
    return await cached(competition);
  } catch (e) {
    down.set(competition, Date.now() + DOWN_MS);
    console.error("No se ha podido leer la clasificación:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * 5.32.0 · Para las pantallas que enseñan la tabla entera: la de la web de la liga y, si no contesta (en `ms`, si se
 * da), la última guardada, que lo dice en pantalla. Lo que compara posiciones de ahora sigue sin usar la guardada.
 */
export async function getTableOrSaved(competition: string, ms?: number): Promise<LeagueTable | null> {
  if (!/^\d{1,9}$/.test(competition)) return null;
  return (await (ms ? getLeagueTableQuick(competition, ms) : getLeagueTable(competition))) ?? savedTable(competition);
}

async function within<T>(competition: string, run: () => Promise<T | null>, ms: number): Promise<T | null> {
  if (ms <= SCREEN_MS && (down.get(competition) ?? 0) > Date.now()) return null;
  const p = run();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = Symbol("tarde");
  const first = await Promise.race([p, new Promise<typeof late>((ok) => { timer = setTimeout(() => ok(late), ms); })]);
  clearTimeout(timer);
  if (first !== late) return first as T | null;
  // La pantalla sale ya, pero la lectura termina por detrás y queda guardada para la siguiente visita
  try {
    after(() => p);
  } catch { /* fuera de una petición (pruebas) no hace falta */ }
  return null;
}

/**
 * Clasificación para enseñar junto a los partidos (posición y puntos del rival).
 * Si la web de la liga tarda más de `ms`, se sigue sin ella para no frenar la página.
 */
export async function getStandings(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ms = SCREEN_MS,
): Promise<{ table: LeagueTable; us: string; competition: string } | null> {
  const { data: l } = await supabase.from("league_sync").select("competition, team").eq("id", 1)
    .maybeSingle<{ competition: string | null; team: string | null }>();
  if (!l?.competition || !l.team) return null;
  const table = await getLeagueTableQuick(l.competition, ms);
  return table ? { table, us: l.team, competition: l.competition } : null;
}

/**
 * 4.28.0 · Clasificación de una competición concreta (la actual o una anterior de la temporada,
 * p. ej. el Apertura cuando ya se juega la Clausura), con el número de nuestro equipo en ella.
 */
export async function getCompetitionStandings(
  supabase: Pick<Awaited<ReturnType<typeof createClient>>, "from">,
  competition: string,
  ms = SCREEN_MS,
): Promise<{ table: LeagueTable; us: string; competition: string } | null> {
  if (!/^\d{1,9}$/.test(competition)) return null;
  const [{ data: cur }, { data: past }] = await Promise.all([
    supabase.from("league_sync").select("competition, team").eq("id", 1).maybeSingle<{ competition: string | null; team: string | null }>(),
    supabase.from("league_competitions").select("team").eq("competition", competition).maybeSingle<{ team: string | null }>(),
  ]);
  const us = cur?.competition === competition && cur.team ? cur.team : past?.team;
  if (!us) return null;
  // Una liga anterior ya no cambia: vale la guardada
  const table = cur?.competition === competition ? await getLeagueTableQuick(competition, ms) : await getTableOrSaved(competition, ms);
  return table ? { table, us, competition } : null;
}

/** Como getLeagueTable, pero si la web de la liga tarda más de `ms` devuelve null. */
export function getLeagueTableQuick(competition: string, ms = SCREEN_MS): Promise<LeagueTable | null> {
  return within(competition, () => getLeagueTable(competition), ms);
}
