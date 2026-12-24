import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { must } from "@/lib/comun/db-result";
import { madridDay } from "@/lib/comun/dates";
import { HEADER_TAG } from "@/lib/sistema/header-cache";
import { firstGoals, leagueTurn, milestoneOf, seasonEnd, TURN_DAYS, type LeagueTurn, type TurnGame } from "@/lib/temporada/relevo";
import { competitionShort } from "@/lib/temporada/season-summary-queries";

export type LeagueNow = {
  /** Partidos oficiales de la temporada (los amistosos no cuentan). */
  seasonMatches: number;
  /** 4.57.0 · La liga actual (la de Partidos → Liga), si ya está terminada. */
  done: { competition: string; name: string } | null;
  /** Liga terminada hace menos de tres semanas (para el acceso a «Tu resumen»). */
  ended: { competition: string; name: string } | null;
  /** 5.30.0 · ¿Toca la animación de «Se acabó el Apertura» o la de «Empieza la Clausura»? */
  turn: LeagueTurn | null;
  /** 5.31.0 · ¿Se puede despedir la temporada? (ver seasonEnd) */
  end: "auto" | "cerrada" | null;
  /** 5.31.0 · Partidos oficiales jugados en las últimas tres semanas. */
  recentPlayed: number;
  /** 5.31.0 · Día del primer partido oficial de la temporada. */
  start: string | null;
};

/** Si algo falla, como si la liga siguiera en juego y hubiera empezado hace mucho: sin fecha de inicio salía «Vuelve el Rayo». */
const PLAYING: LeagueNow = { seasonMatches: 1, done: null, ended: null, turn: null, end: null, recentPlayed: 0, start: "2000-01-01" };
const THREE_WEEKS = 21 * 86_400_000;
const turnSince = () => madridDay(new Date(Date.now() - TURN_DAYS * 86_400_000));

async function load(season: string, today: string): Promise<LeagueNow> {
  const admin = createAdminClient();
  const [cfg, all, games] = await Promise.all([
    admin.from("league_sync").select("competition").eq("id", 1).maybeSingle<{ competition: string }>().then((r) => must(r).data),
    admin.from("league_competitions").select("competition, name, season, finished").order("created_at").returns<{ competition: string; name: string | null; season: string | null; finished: boolean }[]>().then((r) => must(r).data ?? []),
    admin.from("matches").select("competition:league_competition, date:match_date, status").eq("season", season).in("competition", ["league", "cup"]).returns<TurnGame[]>().then((r) => must(r).data ?? []),
  ]);
  const comps = all.filter((c) => c.finished);
  const count = games.length;
  // Una liga recién guardada aún no lleva temporada: cuentan las que tienen partidos en esta
  const mine = all.filter((c) => games.some((g) => g.competition === c.competition));
  const since = turnSince();
  const scenes = {
    turn: leagueTurn(mine, games, today), end: seasonEnd(mine, games, today),
    recentPlayed: games.filter((g) => g.status === "played" && g.date >= since).length,
    start: games.filter((g) => g.status !== "cancelled").map((g) => g.date).sort()[0] ?? null,
  };
  const current = comps.find((c) => c.competition === cfg?.competition);
  const done = current ? { competition: current.competition, name: current.name ?? "la liga" } : null;
  if (!comps.length) return { seasonMatches: count, done, ended: null, ...scenes };

  const recent = must(await admin.from("matches").select("league_competition, match_date")
    .in("league_competition", comps.map((c) => c.competition)).eq("status", "played").lte("match_date", today)
    .gte("match_date", madridDay(new Date(Date.now() - THREE_WEEKS)))).data ?? [];
  // La primera liga terminada (en el orden de siempre) que tenga su último partido dentro de las tres semanas
  const ended = comps.find((c) => {
    const last = recent.filter((m) => m.league_competition === c.competition).map((m) => m.match_date as string).sort().pop();
    return !!last && Date.now() - new Date(last + "T12:00:00Z").getTime() < THREE_WEEKS;
  });
  return { seasonMatches: count, done, ended: ended ? { competition: ended.competition, name: competitionShort(ended.name) } : null, ...scenes };
}

/**
 * 5.20.0 · Cómo está la liga, para Inicio. Es igual para todo el mundo y cambia muy pocas veces: se guarda 2 minutos,
 * como la cabecera, y se rehace con ella (refreshHeader) al tocar un partido o dar la liga por terminada. Antes eran
 * cuatro consultas en cada Inicio. Se lee con la clave de servicio porque la caché es común; Inicio solo la pide a
 * quien puede ver los partidos. Si una consulta falla, lanza: así el fallo no se queda guardado.
 */
const cached = unstable_cache(load, ["league-now-v3"], { revalidate: 120, tags: [HEADER_TAG] });

export async function getLeagueNow(season: string, today: string): Promise<LeagueNow> {
  try {
    return await cached(season, today);
  } catch (e) {
    console.error("Situación de la liga:", e instanceof Error ? e.message : e);
    return PLAYING;
  }
}

export type Milestone = { id: string; step: number; total: number; pioneer: boolean };
type Personal = { milestones: Milestone[]; /** Ficha → día de su primer gol. */ goals: [string, string][] };

/**
 * 5.31.0 · Quién acaba de llegar a 50 o 100 partidos y quién acaba de meter su primer gol (totales del cromo, todas las
 * temporadas). Casi siempre, nadie. Es igual para todos y solo cambia al tocar un acta: se guarda una hora y se rehace
 * con la cabecera.
 */
const cachedPersonal = unstable_cache(async (recent: number, since: string): Promise<Personal> => {
  const admin = createAdminClient();
  const [cards, goals] = await Promise.all([
    admin.from("squad_members_full").select("player_id, apps, goals").limit(5000).returns<{ player_id: string; apps: number | null; goals: number | null }[]>().then((r) => must(r).data ?? []),
    admin.from("match_goals").select("scorer_id, match:matches!inner(match_date, status, competition)").not("scorer_id", "is", null)
      .eq("match.status", "played").neq("match.competition", "friendly").gte("match.match_date", since).limit(1000)
      .returns<{ scorer_id: string; match: { match_date: string } }[]>().then((r) => must(r).data ?? []),
  ]);
  const apps = new Map<string, number>(), scored = new Map<string, number>();
  for (const r of cards) {
    apps.set(r.player_id, (apps.get(r.player_id) ?? 0) + (r.apps ?? 0));
    scored.set(r.player_id, (scored.get(r.player_id) ?? 0) + (r.goals ?? 0));
  }
  return {
    milestones: [...apps].flatMap(([id, total]) => {
      const step = milestoneOf(total, recent);
      return step ? [{ id, step, total, pioneer: ![...apps].some(([o, t]) => o !== id && t >= step) }] : [];
    }),
    goals: [...firstGoals(goals.map((g) => ({ scorer_id: g.scorer_id, date: g.match.match_date })), scored)],
  };
}, ["hitos-personales-v1"], { revalidate: 3600, tags: [HEADER_TAG] });

/** Lo suyo: la cifra redonda recién alcanzada y el día de su primer gol, si es reciente. */
export async function getPersonal(playerId: string, recentPlayed: number): Promise<{ milestone: Milestone | null; goal: string | null }> {
  const none = { milestone: null, goal: null };
  if (!recentPlayed) return none;
  try {
    const p = await cachedPersonal(recentPlayed, turnSince());
    return { milestone: p.milestones.find((c) => c.id === playerId) ?? null, goal: p.goals.find(([id]) => id === playerId)?.[1] ?? null };
  } catch (e) {
    console.error("Hitos personales:", e instanceof Error ? e.message : e);
    return none;
  }
}
