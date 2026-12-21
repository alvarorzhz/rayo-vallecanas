/**
 * 5.3.0 · Cinta de los 10, 50 y 100 partidos con el Rayo.
 *
 * Decisión de Alvaro (2026-12-21): cada jugador luce la cinta desde el partido en que llega a la cifra
 * hasta que otros tres compañeros llegan a esa misma cifra después que él. Así todos tienen su momento
 * y nunca la llevan muchos a la vez.
 *
 * Los partidos salen de las actas (match_appearances) y los amistosos no cuentan, igual que el PJ del cromo.
 * Cálculo puro, sin dependencias de servidor, para poder probarlo.
 */

export const RIBBON_STEPS = [10, 50, 100] as const;
export type RibbonStep = (typeof RIBBON_STEPS)[number];
/** Compañeros que tienen que llegar después para que la cinta se quite. */
export const RIBBON_KEEP = 3;

/** Un partido oficial jugado por un jugador. `at`: momento del partido, ordenable como texto («2026-11-08 18:30»). */
export type RibbonApp = { playerId: string; matchId: string; at: string };

export type Ribbon = {
  step: RibbonStep;
  /** Puesto en que llegó a la cifra (1 = el primero del club). Los que llegan en el mismo partido comparten puesto. */
  rank: number;
  /** Compañeros que tienen que llegar todavía para que la cinta se quite (1 a 3). */
  left: number;
  /** Partido en que llegó. */
  matchId: string;
  at: string;
};

/** Momento en que cada jugador llegó a cada cifra. */
function reached(apps: RibbonApp[]) {
  const byPlayer = new Map<string, RibbonApp[]>();
  for (const a of apps) {
    const l = byPlayer.get(a.playerId);
    if (l) l.push(a);
    else byPlayer.set(a.playerId, [a]);
  }
  const out = new Map<RibbonStep, { playerId: string; matchId: string; at: string }[]>(RIBBON_STEPS.map((s) => [s, []]));
  for (const [playerId, list] of byPlayer) {
    // Un partido cuenta una vez aunque el acta lo repitiera
    const uniq = [...new Map(list.map((a) => [a.matchId, a])).values()].sort((a, b) => a.at.localeCompare(b.at) || a.matchId.localeCompare(b.matchId));
    for (const step of RIBBON_STEPS) {
      const hit = uniq[step - 1];
      if (hit) out.get(step)!.push({ playerId, matchId: hit.matchId, at: hit.at });
    }
  }
  return out;
}

/**
 * La cinta que luce cada jugador ahora mismo (la de la cifra más alta que siga puesta).
 *
 * `totals`: partidos que enseña su cromo (todas las temporadas). Si son más que los de las actas (temporadas
 * o partidos de antes de la app, sacados de la web de la liga), los que faltan cuentan como jugados antes del
 * primer acta: así la cinta sale con la misma cifra que se ve en el cromo.
 */
export function ribbons(apps: RibbonApp[], totals?: Map<string, number>): Map<string, Ribbon> {
  const res = new Map<string, Ribbon>();
  const withOld = [...apps];
  if (totals) {
    const inActas = new Map<string, Set<string>>();
    for (const a of apps) (inActas.get(a.playerId) ?? inActas.set(a.playerId, new Set()).get(a.playerId)!).add(a.matchId);
    for (const [playerId, total] of totals) {
      const missing = total - (inActas.get(playerId)?.size ?? 0);
      for (let i = 0; i < missing; i++) withOld.push({ playerId, matchId: `antes-${String(i).padStart(4, "0")}`, at: `0000-00-00 ${String(i).padStart(4, "0")}` });
    }
  }
  const all = reached(withOld);
  for (const step of RIBBON_STEPS) {
    const list = all.get(step)!;
    for (const r of list) {
      // «Después que él»: en un partido posterior (los que llegan en el mismo partido llegan a la vez)
      const after = list.filter((o) => o.at > r.at).length;
      if (after >= RIBBON_KEEP) continue;
      const rank = 1 + list.filter((o) => o.at < r.at).length;
      res.set(r.playerId, { step, rank, left: RIBBON_KEEP - after, matchId: r.matchId, at: r.at }); // la cifra más alta pisa a la anterior
    }
  }
  return res;
}

/** Texto corto para la ficha: «3º del club en llegar a 10 partidos · la luce hasta que lleguen 2 compañeros más». */
export function ribbonText(r: Ribbon): { title: string; detail: string } {
  const title = r.step === 100 ? "Club de los 100" : r.step === 50 ? "Club de los 50" : "Club de los 10";
  const who = r.rank === 1 ? "El primero del Rayo" : `${r.rank}º del Rayo`;
  const more = r.left === 1 ? "llegue 1 compañero más" : `lleguen ${r.left} compañeros más`;
  return { title, detail: `${who} en llegar a ${r.step} partidos. La luce hasta que ${more}.` };
}
