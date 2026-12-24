import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { must } from "@/lib/comun/db-result";
import { madridDay } from "@/lib/comun/dates";
import { HEADER_TAG } from "@/lib/sistema/header-cache";
import { leagueTurn, type LeagueTurn, type TurnGame } from "@/lib/temporada/relevo";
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
};

/** Si algo falla, como si la liga siguiera en juego. */
const PLAYING: LeagueNow = { seasonMatches: 1, done: null, ended: null, turn: null };
const THREE_WEEKS = 21 * 86_400_000;

async function load(season: string, today: string): Promise<LeagueNow> {
  const admin = createAdminClient();
  const [count, cfg, all, games] = await Promise.all([
    admin.from("matches").select("id", { count: "exact", head: true }).eq("season", season).in("competition", ["league", "cup"]).then((r) => must(r).count ?? 1),
    admin.from("league_sync").select("competition").eq("id", 1).maybeSingle<{ competition: string }>().then((r) => must(r).data),
    admin.from("league_competitions").select("competition, name, season, finished").order("created_at").returns<{ competition: string; name: string | null; season: string | null; finished: boolean }[]>().then((r) => must(r).data ?? []),
    admin.from("matches").select("competition:league_competition, date:match_date, status").eq("season", season).eq("competition", "league").not("league_competition", "is", null).returns<TurnGame[]>().then((r) => must(r).data ?? []),
  ]);
  const comps = all.filter((c) => c.finished);
  // Una liga recién guardada aún no lleva temporada: cuentan las que tienen partidos en esta
  const turn = leagueTurn(all.filter((c) => games.some((g) => g.competition === c.competition)), games, today);
  const current = comps.find((c) => c.competition === cfg?.competition);
  const done = current ? { competition: current.competition, name: current.name ?? "la liga" } : null;
  if (!comps.length) return { seasonMatches: count, done, ended: null, turn };

  const recent = must(await admin.from("matches").select("league_competition, match_date")
    .in("league_competition", comps.map((c) => c.competition)).eq("status", "played").lte("match_date", today)
    .gte("match_date", madridDay(new Date(Date.now() - THREE_WEEKS)))).data ?? [];
  // La primera liga terminada (en el orden de siempre) que tenga su último partido dentro de las tres semanas
  const ended = comps.find((c) => {
    const last = recent.filter((m) => m.league_competition === c.competition).map((m) => m.match_date as string).sort().pop();
    return !!last && Date.now() - new Date(last + "T12:00:00Z").getTime() < THREE_WEEKS;
  });
  return { seasonMatches: count, done, ended: ended ? { competition: ended.competition, name: competitionShort(ended.name) } : null, turn };
}

/**
 * 5.20.0 · Cómo está la liga, para Inicio. Es igual para todo el mundo y cambia muy pocas veces: se guarda 2 minutos,
 * como la cabecera, y se rehace con ella (refreshHeader) al tocar un partido o dar la liga por terminada. Antes eran
 * cuatro consultas en cada Inicio. Se lee con la clave de servicio porque la caché es común; Inicio solo la pide a
 * quien puede ver los partidos. Si una consulta falla, lanza: así el fallo no se queda guardado.
 */
const cached = unstable_cache(load, ["league-now-v2"], { revalidate: 120, tags: [HEADER_TAG] });

export async function getLeagueNow(season: string, today: string): Promise<LeagueNow> {
  try {
    return await cached(season, today);
  } catch (e) {
    console.error("Situación de la liga:", e instanceof Error ? e.message : e);
    return PLAYING;
  }
}
