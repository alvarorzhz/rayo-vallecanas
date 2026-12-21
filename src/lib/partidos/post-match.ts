/**
 * 4.36.0 · Post partido con más chicha: «La jornada, de un vistazo» y «Hitos del partido».
 *
 * Funciones puras (sin internet ni base de datos) para poder probarlas:
 * - jornada(): cómo ha quedado la liga tras nuestra jornada (puestos que subimos o bajamos,
 *   distancia al ascenso, resultados del resto del grupo y cuánto cambia la probabilidad de subir).
 * - hitos(): los récords y cifras redondas que se han alcanzado en el partido (jugadores y equipo).
 */
import type { LeagueRow, StandingRow } from "../liga/league-parse";
import { zones } from "../liga/league-outlook.ts";
import { prettyTeam } from "../liga/league-parse.ts";

// ---------------------------------------------------------------- La jornada

export type JornadaGame = {
  home: string; away: string; gh: number | null; ga: number | null;
  /** Posición (de ahora) de cada equipo, si está en la tabla. */
  homePos: number | null; awayPos: number | null;
  /** Juega alguno de los que van cerca de nosotros. */
  near: boolean;
};

export type Jornada = {
  round: string;
  /** Resultado nuestro en la jornada, según la web de la liga. */
  gf: number; ga: number;
  pos: number; total: number; points: number;
  /** Puestos ganados (+) o perdidos (−) en la jornada. */
  move: number;
  headline: string;
  /** «En zona de ascenso · 2 pts sobre el 7º», «A 3 pts del ascenso (6º)»… */
  zoneLine: string | null;
  /** «Los de al lado: 3 de 4 no ganaron». */
  neighbours: string | null;
  /** Probabilidad de subir ahora (0-1) y cuánto ha cambiado en la jornada (puntos de %). */
  pUp: { now: number; delta: number | null; sure: boolean; gone: boolean } | null;
  others: JornadaGame[];
};

type ForecastLike = { pUp: number; delta: number | null; upSure: boolean; upGone: boolean; lastGame: { round: string } | null } | null;

const pts = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;
const places = (n: number) => `${n} ${n === 1 ? "puesto" : "puestos"}`;

type Snap = { id: string; points: number; gd: number; gf: number; pos: number };
/** Orden de la tabla con las cuentas de siempre (puntos, diferencia, goles); a igualdad, el orden oficial de ahora. */
const order = (list: Snap[]) => [...list].sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.pos - b.pos).map((t) => t.id);

/**
 * La jornada de nuestro partido `extId` (id del partido en la web de la liga, sin «futormes:»).
 * null si la liga aún no tiene nuestro resultado o no estamos en la tabla.
 */
export function jornada(rows: StandingRow[], games: LeagueRow[], us: string, extId: string, forecast: ForecastLike = null): Jornada | null {
  const me = rows.find((r) => r.teamId === us);
  const ours = games.find((g) => g.extId === extId);
  if (!me || !ours || ours.status !== "played" || ours.goalsHome == null || ours.goalsAway == null) return null;
  if (ours.homeId !== us && ours.awayId !== us) return null;
  const round = ours.round;
  const inRound = games.filter((g) => g.round === round && g.status === "played" && g.goalsHome != null && g.goalsAway != null);

  // La tabla de antes de la jornada: se deshacen los partidos de esa jornada
  const now: Snap[] = rows.map((r) => ({ id: r.teamId, points: r.points, gd: r.gd, gf: r.gf, pos: r.pos }));
  const before = now.map((t) => ({ ...t }));
  const byId = new Map(before.map((t) => [t.id, t]));
  for (const g of inRound) {
    const h = byId.get(g.homeId), a = byId.get(g.awayId);
    const gh = g.goalsHome!, ga = g.goalsAway!;
    if (h) { h.gf -= gh; h.gd -= gh - ga; h.points -= gh > ga ? 3 : gh === ga ? 1 : 0; }
    if (a) { a.gf -= ga; a.gd -= ga - gh; a.points -= ga > gh ? 3 : gh === ga ? 1 : 0; }
  }
  const posBefore = order(before).indexOf(us) + 1;
  const posAfter = order(now).indexOf(us) + 1;
  const move = posBefore - posAfter;

  const z = zones(rows);
  const total = rows.length;
  const sorted = [...rows].sort((a, b) => a.pos - b.pos);
  const upWord = z.upLabel && !/ascenso/i.test(z.upLabel) ? "la zona de arriba" : "el ascenso";
  const inUp = (p: number) => z.up > 0 && p <= z.up;
  // Si la zona de abajo empieza justo donde acaba la de arriba (este Apertura: suben 6 y bajan 6), se habla solo de subir
  const inDown = (p: number) => z.down > 0 && total - z.down > z.up && p > total - z.down;

  let headline: string;
  if (me.pos === 1 && posBefore > 1) headline = "¡Somos líderes!";
  else if (inUp(me.pos) && !inUp(posBefore)) headline = upWord === "el ascenso" ? "¡Entramos en zona de ascenso!" : "¡Entramos en la zona de arriba!";
  else if (inDown(posBefore) && !inDown(me.pos)) headline = "¡Salimos del descenso!";
  else if (move > 0) headline = `Subimos ${places(move)}`;
  else if (move < 0) headline = `Bajamos ${places(-move)}`;
  else headline = `Seguimos ${me.pos}º`;

  let zoneLine: string | null = null;
  if (z.up > 0 && z.up < total) {
    if (inUp(me.pos)) {
      const next = sorted[z.up];
      const d = me.points - next.points;
      zoneLine = d > 0 ? `${me.pos === 1 ? "Líderes" : `En zona de ${upWord === "el ascenso" ? "ascenso" : "arriba"}`} · ${pts(d)} sobre el ${z.up + 1}º` : `Empatados a puntos con el ${z.up + 1}º`;
    } else if (inDown(me.pos)) {
      const safe = sorted[total - z.down - 1];
      const d = safe.points - me.points;
      zoneLine = d > 0 ? `En descenso · a ${pts(d)} de salir` : `En descenso, empatados a puntos con el ${total - z.down}º`;
    } else {
      const last = sorted[z.up - 1];
      const d = last.points - me.points;
      zoneLine = d > 0 ? `A ${pts(d)} ${upWord === "el ascenso" ? "del ascenso" : "de la zona de arriba"} (${z.up}º)` : `Empatados a puntos con el ${z.up}º`;
    }
  }

  // Los que van cerca (a 3 puntos o menos antes de la jornada) y qué hicieron
  const mineBefore = byId.get(us)!;
  const nearIds = new Set(before.filter((t) => t.id !== us && Math.abs(t.points - mineBefore.points) <= 3).map((t) => t.id));
  let played = 0, slipped = 0;
  for (const g of inRound) {
    // Nuestro rival no cuenta: si no ganó, fue por nosotros
    if (g.homeId === us || g.awayId === us) continue;
    for (const [id, f, a] of [[g.homeId, g.goalsHome!, g.goalsAway!], [g.awayId, g.goalsAway!, g.goalsHome!]] as const) {
      // Si los dos de al lado juegan entre ellos, cuenta cada uno
      if (!nearIds.has(id)) continue;
      played++;
      if (f <= a) slipped++;
    }
  }
  let neighbours: string | null = null;
  if (played >= 2) {
    neighbours = slipped === played ? `Los de al lado: ninguno de los ${played} ganó 👌`
      : slipped === 0 ? `Los de al lado: ganaron los ${played}`
      : `Los de al lado: ${slipped} de ${played} no ganaron`;
  }

  const posOf = new Map(rows.map((r) => [r.teamId, r.pos]));
  const others: JornadaGame[] = games.filter((g) => g.round === round && g.extId !== extId && g.status !== "cancelled")
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")))
    .map((g) => ({
      home: prettyTeam(g.homeName), away: prettyTeam(g.awayName),
      gh: g.status === "played" ? g.goalsHome : null, ga: g.status === "played" ? g.goalsAway : null,
      homePos: posOf.get(g.homeId) ?? null, awayPos: posOf.get(g.awayId) ?? null,
      near: nearIds.has(g.homeId) || nearIds.has(g.awayId),
    }));

  const home = ours.homeId === us;
  const pUp = forecast && forecast.lastGame?.round === round
    ? { now: forecast.pUp, delta: forecast.delta, sure: forecast.upSure, gone: forecast.upGone }
    : null;

  return {
    round, gf: home ? ours.goalsHome : ours.goalsAway, ga: home ? ours.goalsAway : ours.goalsHome,
    pos: me.pos, total, points: me.points, move, headline, zoneLine, neighbours, pUp, others,
  };
}

// ---------------------------------------------------------------- Hitos del partido

export type Hito = { icon: string; text: string; /** Para ordenar: más alto, más arriba. */ weight: number; playerId?: string };

/** Lo que llevaba cada jugador con el Rayo (todas las temporadas, contando ya este partido) y lo que hizo hoy. */
export type HitoPlayer = {
  id: string; name: string;
  total: { apps: number; goals: number; assists: number; mvps: number; clean: number };
  today: { app: boolean; goals: number; assists: number; mvp: boolean; clean: boolean };
  /** Goles en la temporada del partido (contando los de hoy). */
  seasonGoals: number;
};

/** Un partido jugado del Rayo (para las rachas y récords del equipo), del más antiguo al más reciente. */
export type HitoGame = { id: string; season: string; gf: number; ga: number };

const STEPS = {
  apps: [1, 10, 25, 50, 75, 100, 150, 200, 250, 300],
  goals: [1, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150],
  assists: [1, 5, 10, 15, 20, 25, 30, 40, 50],
  mvps: [1, 3, 5, 10, 15, 20, 25],
  clean: [1, 3, 5, 10, 15, 20, 25, 30],
};
const CLUB_GAMES = [25, 50, 100, 150, 200, 250, 300, 400, 500];
const SEASON_GOALS = [25, 50, 75, 100, 125, 150];

/** El escalón más alto que se ha pasado hoy (antes < escalón ≤ ahora), o null. */
export function crossed(steps: number[], after: number, gained: number): number | null {
  if (gained <= 0) return null;
  const before = after - gained;
  const hit = steps.filter((s) => before < s && s <= after);
  return hit.length ? hit[hit.length - 1] : null;
}

const MULTI = ["", "", "Doblete", "Hat-trick", "Póker", "Manita"];

export function hitos(players: HitoPlayer[], history: HitoGame[], opts: { otherSeasonBest?: number } = {}): Hito[] {
  const out: Hito[] = [];
  const game = history.at(-1);

  // Jugadores
  for (const p of players) {
    const t = p.today;
    const apps = crossed(STEPS.apps, p.total.apps, t.app ? 1 : 0);
    if (apps === 1) out.push({ icon: "🏟️", text: `${p.name} debuta con el Rayo`, weight: 60, playerId: p.id });
    // 5.3.0 · A los 10, 50 y 100 se gana la cinta del cromo
    else if (apps === 10 || apps === 50 || apps === 100) out.push({ icon: "🎖️", text: `${p.name} cumple ${apps} partidos con el Rayo y entra en el Club de los ${apps}`, weight: 58 + apps / 10, playerId: p.id });
    else if (apps) out.push({ icon: "🏟️", text: `${p.name} cumple ${apps} partidos con el Rayo`, weight: 40 + Math.min(apps, 100) / 5, playerId: p.id });

    if (t.goals >= 2) out.push({ icon: "🔥", text: `${MULTI[Math.min(t.goals, 5)]} de ${p.name}${t.goals > 5 ? ` (¡${t.goals} goles!)` : ""}`, weight: 70 + t.goals, playerId: p.id });
    const goals = crossed(STEPS.goals, p.total.goals, t.goals);
    if (goals === 1) out.push({ icon: "⚽", text: `Primer gol de ${p.name} con el Rayo`, weight: 65, playerId: p.id });
    else if (goals) out.push({ icon: "⚽", text: `${p.name} llega a ${goals} goles con el Rayo`, weight: 50 + Math.min(goals, 100) / 4, playerId: p.id });

    const assists = crossed(STEPS.assists, p.total.assists, t.assists);
    if (assists === 1) out.push({ icon: "🎯", text: `Primera asistencia de ${p.name}`, weight: 45, playerId: p.id });
    else if (assists) out.push({ icon: "🎯", text: `${p.name} llega a ${assists} asistencias`, weight: 40 + assists / 2, playerId: p.id });

    const mvps = crossed(STEPS.mvps, p.total.mvps, t.mvp ? 1 : 0);
    if (mvps === 1) out.push({ icon: "⭐", text: `Primer MVP de ${p.name}`, weight: 55, playerId: p.id });
    else if (mvps) out.push({ icon: "⭐", text: `${p.name} suma su ${mvps}º MVP`, weight: 50 + mvps, playerId: p.id });

    const clean = crossed(STEPS.clean, p.total.clean, t.clean ? 1 : 0);
    if (clean === 1) out.push({ icon: "🧤", text: `Primera portería a cero de ${p.name}`, weight: 55, playerId: p.id });
    else if (clean) out.push({ icon: "🧤", text: `${p.name} llega a ${clean} porterías a cero`, weight: 45 + clean, playerId: p.id });
  }

  // Pichichi: se pone líder de goleadores de la temporada con los goles de hoy
  const scorers = players.filter((p) => p.today.goals > 0);
  for (const p of scorers) {
    const rest = Math.max(opts.otherSeasonBest ?? 0, ...players.filter((x) => x.id !== p.id).map((x) => x.seasonGoals));
    if (p.seasonGoals > rest && p.seasonGoals - p.today.goals <= rest) {
      out.push({ icon: "👑", text: `${p.name} se pone pichichi del equipo (${p.seasonGoals} ${p.seasonGoals === 1 ? "gol" : "goles"})`, weight: 62, playerId: p.id });
    }
  }

  // Equipo
  if (game) {
    const res = (g: HitoGame) => (g.gf > g.ga ? "W" : g.gf < g.ga ? "L" : "D");
    const prev = history.slice(0, -1);
    const run = (pred: (g: HitoGame) => boolean, list: HitoGame[]) => {
      let n = 0;
      for (let i = list.length - 1; i >= 0 && pred(list[i]); i--) n++;
      return n;
    };
    const best = (pred: (g: HitoGame) => boolean, list: HitoGame[]) => {
      let b = 0, n = 0;
      for (const g of list) { n = pred(g) ? n + 1 : 0; b = Math.max(b, n); }
      return b;
    };
    const win = (g: HitoGame) => res(g) === "W";
    const unbeaten = (g: HitoGame) => res(g) !== "L";
    const wins = run(win, history);
    const winsBest = best(win, prev);
    if (wins >= 3) {
      out.push(wins > winsBest && prev.length >= wins
        ? { icon: "📈", text: `${wins} victorias seguidas: ¡nunca habíamos ganado tantas!`, weight: 80 }
        : { icon: "📈", text: `${wins} victorias seguidas`, weight: 58 + wins });
    } else {
      const noLoss = run(unbeaten, history);
      if (noLoss >= 4) out.push({ icon: "🛡️", text: `${noLoss} partidos seguidos sin perder`, weight: 52 + noLoss });
    }
    if (win(game)) {
      const drought = run((g) => !win(g), prev);
      if (drought >= 3) out.push({ icon: "🌧️", text: `Se acabó la sequía: primera victoria en ${drought + 1} partidos`, weight: 66 });
    }

    const season = history.filter((g) => g.season === game.season);
    const seasonPrev = season.slice(0, -1);
    if (game.ga === 0) {
      const lastClean = [...seasonPrev].reverse().findIndex((g) => g.ga === 0);
      if (seasonPrev.length >= 2 && lastClean < 0) out.push({ icon: "🔒", text: "Primera portería a cero de la temporada", weight: 50 });
      else if (lastClean >= 4) out.push({ icon: "🔒", text: `Portería a cero, la primera en ${lastClean + 1} partidos`, weight: 46 });
    }
    if (seasonPrev.length >= 3) {
      const margin = game.gf - game.ga;
      const bestMargin = Math.max(...seasonPrev.map((g) => g.gf - g.ga));
      const bestGoals = Math.max(...seasonPrev.map((g) => g.gf));
      if (margin >= 3 && margin > bestMargin) out.push({ icon: "💥", text: `La mayor goleada de la temporada (${game.gf}-${game.ga})`, weight: 68 });
      else if (game.gf >= 4 && game.gf > bestGoals) out.push({ icon: "💥", text: `Nunca habíamos marcado tantos esta temporada: ${game.gf}`, weight: 56 });
    }
    const seasonGoals = season.reduce((n, g) => n + g.gf, 0);
    const sg = crossed(SEASON_GOALS, seasonGoals, game.gf);
    if (sg) out.push({ icon: "🥅", text: `Ya van ${sg} goles del Rayo esta temporada`, weight: 44 });
    const club = CLUB_GAMES.includes(history.length) ? history.length : null;
    if (club) out.push({ icon: "🗓️", text: `Partido número ${club} del Rayo en la app`, weight: 42 });
  }

  // Sin repetir y los más gordos primero
  const seen = new Set<string>();
  return out.filter((h) => !seen.has(h.text) && seen.add(h.text)).sort((a, b) => b.weight - a.weight);
}
