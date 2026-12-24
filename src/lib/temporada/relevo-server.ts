import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { getCompetitionStandings } from "@/lib/liga/league-table";
import { zones } from "@/lib/liga/league-outlook";
import { must } from "@/lib/comun/db-result";
import { byKickoff, hhmm, longDay, record, type MatchRow } from "@/lib/partidos/matches";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { lineOf, shirtName } from "@/lib/plantilla/squad";
import { competitionShort, fetchSummaryData } from "@/lib/temporada/season-summary-queries";
import {
  divisionOf, goalReel, leaders, namesLine, promoted,
  type CierreData, type EstrenoData, type LeagueTurn, type Star, type TurnData, type TurnRival,
} from "@/lib/temporada/relevo";

type DB = Awaited<ReturnType<typeof createClient>>;
const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;

/** Los datos de la animación que toca. Solo se piden si quien entra aún no la ha visto. */
export async function fetchTurnData(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<TurnData | null> {
  return turn.kind === "cierre" ? fetchCierre(supabase, turn, season, userId) : fetchEstreno(supabase, turn, season, userId);
}

async function compNames(supabase: DB) {
  const rows = must(await supabase.from("league_competitions").select("competition, name").returns<{ competition: string; name: string | null }[]>()).data ?? [];
  return new Map(rows.map((r) => [r.competition, r.name]));
}

async function fetchCierre(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<CierreData | null> {
  const [names, d, roster, st] = await Promise.all([
    compNames(supabase),
    fetchSummaryData(supabase, { kind: "competition", competition: turn.competition, name: "", season, finished: true }),
    fetchRoster(supabase, season),
    getCompetitionStandings(supabase, turn.competition, 2500).catch(() => null),
  ]);
  if (!d.matches.length) return null;
  const name = names.get(turn.competition);
  const byId = new Map(roster.map((r) => [r.player_id, r]));
  const nameOf = (id: string) => { const r = byId.get(id); return r ? shirtName(r.player) : "Un excompañero"; };

  const stars: Star[] = [];
  const add = (label: string, ids: (string | null)[], one: string, many: string) => {
    const top = leaders(ids);
    if (top) stars.push({ label, name: namesLine(top.ids.map(nameOf)), value: n(top.n, one, many) });
  };
  add("Más goles", d.goals.map((g) => g.scorer_id), "gol", "goles");
  add("Más asistencias", d.goals.map((g) => g.assist_id), "asistencia", "asistencias");
  add("Más veces MVP", d.matches.map((m) => m.mvp_player_id), "vez", "veces");

  const me = roster.find((r) => r.player.user_id === userId) ?? null;
  const myApps = me ? d.apps.filter((a) => a.player_id === me.player_id) : [];
  const parts = me ? [
    n(myApps.length, "partido", "partidos"),
    ...(lineOf(me.position) === "GK" ? [n(myApps.filter((a) => a.goalkeeper && a.conceded === 0).length, "portería a cero", "porterías a cero")] : []),
    ...([["scorer_id", "gol", "goles"], ["assist_id", "asistencia", "asistencias"]] as const)
      .map(([k, one, many]) => ({ c: d.goals.filter((g) => g[k] === me.player_id).length, one, many }))
      .filter((x) => x.c || lineOf(me.position) !== "GK").map((x) => n(x.c, x.one, x.many)),
  ] : [];

  const rows = st?.table.rows ?? [];
  const us = rows.find((r) => r.teamId === st?.us);
  const { W, D, L, gf, ga } = record(d.matches as Parameters<typeof record>[0]);
  return {
    kind: "cierre", key: turn.key, league: competitionShort(name), division: divisionOf(name)?.label ?? null,
    pos: us ? { pos: us.pos, total: rows.length } : null,
    up: !!us && promoted(rows, us.pos, zones(rows).up),
    W, D, L, gf, ga,
    reel: goalReel(d.matches, d.goals, nameOf), stars,
    mine: me && myApps.length ? { name: shirtName(me.player), text: parts.join(", ") } : null,
    href: me ? `/partidos/resumen/historias?de=c${turn.competition}` : `/partidos/resumen?de=c${turn.competition}`,
  };
}

const slim = (r: MatchRow["rival"]): TurnRival => ({ name: r.name, short_name: r.short_name, color: r.color, crest_url: r.crest_url });

async function fetchEstreno(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<EstrenoData | null> {
  const [names, res, roster] = await Promise.all([
    compNames(supabase),
    supabase.from("matches").select("*, rival:rivals!inner(*)").eq("league_competition", turn.competition).neq("status", "cancelled").returns<MatchRow[]>(),
    fetchRoster(supabase, season),
  ]);
  const games = (must(res).data ?? []).sort(byKickoff);
  if (!games.length) return null;
  const name = names.get(turn.competition);
  const div = divisionOf(name);
  const before = divisionOf([...names.values()].find((x) => /apertura/i.test(x ?? "")));
  const me = roster.find((r) => r.player.user_id === userId && r.status !== "left") ?? null;
  const m = games.find((g) => g.status === "scheduled") ?? null;
  return {
    kind: "estreno", key: turn.key, league: competitionShort(name), division: div?.label ?? null,
    higher: !!div && !!before && div.level < before.level,
    shirt: me ? { name: shirtName(me.player), number: me.number, gk: lineOf(me.position) === "GK" } : null,
    rivals: [...new Map(games.map((g) => [g.rival_id, slim(g.rival)])).values()], games: games.filter((g) => g.status !== "played").length,
    match: m ? { rival: slim(m.rival), home: m.is_home, when: `${longDay(m.match_date)}${m.kickoff ? `, a las ${hhmm(m.kickoff)}` : ""}`, venue: m.venue, first: !games.some((g) => g.status === "played") } : null,
  };
}

/**
 * Ensayo (Gestión → Control → Ensayo): el cierre, con lo que lleva la liga de verdad hasta hoy; el estreno, como si los
 * mismos rivales y el próximo partido fueran los de la Clausura. No apunta nada.
 */
export async function rehearseTurnData(supabase: DB, kind: LeagueTurn["kind"], season: string, userId: string): Promise<TurnData | null> {
  const cfg = must(await supabase.from("league_sync").select("competition").eq("id", 1).maybeSingle<{ competition: string | null }>()).data;
  if (!cfg?.competition) return null;
  const d = await fetchTurnData(supabase, { kind, competition: cfg.competition, key: "ensayo" }, season, userId);
  return d?.kind === "estreno" ? { ...d, league: "Clausura" } : d;
}
