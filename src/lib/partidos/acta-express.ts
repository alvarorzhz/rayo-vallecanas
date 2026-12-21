/**
 * 4.66.0 · Acta express: el acta en un minuto desde el móvil.
 *
 * Junta en un solo borrador lo que ya se sabe del partido, sin que una fuente pise a otra:
 * · la convocatoria (los «Voy» y la alineación, de donde salen los titulares),
 * · el acta en vivo (goles con asistencia y tarjetas, apuntados desde la banda),
 * · la web de la liga (quién jugó según el acta oficial, goleadores, encajados y tarjetas).
 * Cálculo puro, sin servidor, para poder probarlo con `npm test`.
 */
import { emptyApp, presetKeeper, type DraftApp, type ReportDraft } from "./reports.ts";
import { draftFromLive, liveOverAt, type LiveEvent } from "./live.ts";
import type { MatchdayPhase } from "./matchday.ts";

type CallupLike = { player_id: string; reply: string; slot: number | null };

/** Los convocados que dijeron «Voy» (o están en la alineación): titulares los de la alineación y portero el del 1. */
export function callupApps(callups: CallupLike[], pool: Set<string>, goalsAgainst: number): Record<string, DraftApp> {
  const apps: Record<string, DraftApp> = {};
  for (const c of callups) {
    if (!pool.has(c.player_id) || (c.reply !== "yes" && c.slot == null)) continue;
    apps[c.player_id] = { ...emptyApp(), started: c.slot != null, goalkeeper: c.slot === 1, conceded: c.slot === 1 ? goalsAgainst : 0 };
  }
  return apps;
}

/** Ajusta la lista de goles al marcador: rellena con huecos sin autor o recorta los que sobran. */
export function fitGoals(goals: ReportDraft["goals"], goalsFor: number): ReportDraft["goals"] {
  const out = goals.slice(0, Math.max(0, goalsFor)).map((g) => ({ ...g }));
  while (out.length < goalsFor) out.push({ scorer: "", assist: "" });
  return out;
}

/**
 * Suma lo de la liga al borrador (no lo sustituye, como hacía «Rellenar con la liga»):
 * · Si la liga dice quién jugó, manda su lista; se quedan además los que salen en un gol o tarjeta apuntados.
 *   Titulares y asistencias se conservan.
 * · Tarjetas: la más grave de las dos. Portero y encajados: los de la liga, si los da.
 * · Goles: los ya apuntados se quedan; los goleadores de la liga que falten van a los huecos sin autor.
 * · 5.1.0 · ownKeepers: se apuntó en el directo quién estuvo en la portería; eso manda sobre la liga.
 */
export function mergeLeague(draft: ReportDraft, league: ReportDraft | null, goalsFor: number, ownKeepers = false): ReportDraft {
  if (!league || !Object.keys(league.apps).length) return { apps: { ...draft.apps }, goals: fitGoals(draft.goals, goalsFor) };
  const referenced = new Set<string>();
  for (const g of draft.goals) for (const id of [g.scorer, g.assist]) if (id && id !== "own") referenced.add(id);
  for (const [id, a] of Object.entries(draft.apps)) if (a.yellows || a.red || (ownKeepers && a.goalkeeper)) referenced.add(id);

  const leagueGk = !ownKeepers && Object.values(league.apps).some((a) => a.goalkeeper);
  const apps: Record<string, DraftApp> = {};
  for (const id of new Set([...Object.keys(league.apps), ...[...referenced].filter((id) => draft.apps[id])])) {
    const ours = draft.apps[id];
    const theirs = league.apps[id];
    const base = ours ?? emptyApp();
    const keeper = leagueGk ? !!theirs?.goalkeeper : base.goalkeeper;
    const yellows = Math.max(base.yellows, theirs?.yellows ?? 0);
    apps[id] = {
      started: base.started,
      goalkeeper: keeper,
      conceded: keeper ? (leagueGk ? theirs?.conceded ?? 0 : base.conceded) : 0,
      yellows,
      red: base.red || !!theirs?.red || yellows >= 2,
    };
  }

  const goals = fitGoals(draft.goals, goalsFor).map((g) => (g.scorer && g.scorer !== "own" && !apps[g.scorer] ? { scorer: "", assist: "" } : g));
  // Goles de cada uno según la liga, menos los que ya tiene apuntados
  const owed = new Map<string, number>();
  for (const g of league.goals) if (g.scorer && g.scorer !== "own" && apps[g.scorer]) owed.set(g.scorer, (owed.get(g.scorer) ?? 0) + 1);
  for (const g of goals) if (owed.get(g.scorer)) owed.set(g.scorer, owed.get(g.scorer)! - 1);
  for (const [id, n] of owed) {
    for (let k = 0; k < n; k++) {
      const hole = goals.find((g) => !g.scorer);
      if (!hole) break;
      hole.scorer = id;
    }
  }
  for (const g of goals) if (g.assist && (!apps[g.assist] || g.assist === g.scorer)) g.assist = "";
  return { apps, goals };
}

export type ExpressSources = { callups: number; live: boolean; league: boolean };

/** El borrador del acta express: convocatoria → acta en vivo → liga → portero si solo hay uno. */
export function buildExpressDraft(o: {
  callups: CallupLike[];
  live: LiveEvent[];
  league: ReportDraft | null;
  positions: Map<string, string>; // id → posición («POR», «DFC»…) de los jugadores elegibles
  goalsFor: number;
  goalsAgainst: number;
}): { draft: ReportDraft; sources: ExpressSources } {
  const pool = new Set(o.positions.keys());
  const fromCallups = callupApps(o.callups, pool, o.goalsAgainst);
  let draft: ReportDraft = { apps: fromCallups, goals: [] };
  if (o.live.length) draft = draftFromLive(o.live, draft.apps, pool, o.goalsAgainst);
  const league = o.league && Object.keys(o.league.apps).length ? o.league : null;
  draft = mergeLeague(draft, league, o.goalsFor, o.live.some((e) => e.kind === "keeper"));
  draft = presetKeeper(draft, o.positions, o.goalsAgainst);
  return { draft, sources: { callups: Object.keys(fromCallups).length, live: o.live.length > 0, league: !!league } };
}

/** ¿Se puede hacer el acta express? Ya jugado sin acta, o pendiente de resultado el mismo día o después. */
export function canExpress(m: { status: string; report_saved_at: string | null; match_date: string }, today: string): boolean {
  if (m.report_saved_at) return false;
  if (m.status === "played") return true;
  return m.status === "scheduled" && m.match_date <= today;
}

/**
 * ¿Le toca el acta a un gestor? Tras el partido (resultado puesto, o ya pasado el tiempo de juego)
 * y mientras no se haya guardado. Es lo que sale en «Te toca» y cuenta para el número del icono.
 */
export function actaPending(
  m: { status: string; report_saved_at: string | null; match_date: string; kickoff: string | null; live_started_at?: string | null; live_second_at?: string | null },
  phase: MatchdayPhase | null,
  kickoffAt: Date | null,
  now: Date = new Date(),
): boolean {
  if (m.report_saved_at || !phase) return false;
  if (phase === "final" || phase === "post") return m.status === "played";
  if (phase !== "live") return false;
  const over = liveOverAt({ kickoff: kickoffAt?.toISOString() ?? null, started: m.live_started_at, second: m.live_second_at });
  return !!over && over.getTime() <= now.getTime();
}

/**
 * 5.3.1 · Quita a un portero (deja la portería, o no jugó): si queda uno solo, lo encajado es todo suyo.
 * Con más de uno no se adivina: la pantalla avisa de que la suma no cuadra.
 */
export function withoutKeeper(apps: Record<string, DraftApp>, id: string, goalsAgainst: number, didPlay: boolean): Record<string, DraftApp> {
  const wasKeeper = !!apps[id]?.goalkeeper;
  const next = { ...apps };
  if (didPlay) next[id] = { ...next[id], goalkeeper: false, conceded: 0 };
  else delete next[id];
  const left = Object.keys(next).filter((k) => next[k].goalkeeper);
  if (wasKeeper && left.length === 1) next[left[0]] = { ...next[left[0]], conceded: goalsAgainst };
  return next;
}

/** Tarjetas con un toque: nada → amarilla → doble amarilla (expulsado) → roja directa → nada. */
export function nextCard(a: Pick<DraftApp, "yellows" | "red">): Pick<DraftApp, "yellows" | "red"> {
  if (!a.yellows && !a.red) return { yellows: 1, red: false };
  if (a.yellows === 1 && !a.red) return { yellows: 2, red: true };
  if (a.yellows >= 2) return { yellows: 0, red: true };
  return { yellows: 0, red: false };
}
