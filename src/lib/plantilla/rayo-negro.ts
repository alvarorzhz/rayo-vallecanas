/**
 * 5.14.0 · El Rayo Negro: el cromo secreto, negro y dorado.
 *
 * Lo gana quien, en un mismo partido oficial, marca tres goles o más, da al menos una asistencia y es el MVP,
 * con victoria del Rayo. Decisión de Alvaro (2026-12-22).
 *
 * ES UN SECRETO: cómo se consigue no se cuenta en ningún texto de la app, tampoco en Novedades ni en las notas para
 * gestores (los gestores también juegan). No añadas pistas (partido, fecha) al recuadro de la ficha.
 *
 * Es para siempre: sale de las actas de todas las temporadas, sin guardar nada aparte. El MVP se escribe al cerrar
 * la votación, así que el cromo aparece entonces, no al guardar el acta; y si se corrige el acta, se corrige solo.
 * Los amistosos no cuentan, igual que en las cifras del cromo.
 * Cálculo puro, sin dependencias de servidor, para poder probarlo.
 */
export type RayoNegroMatch = {
  goals_for: number | null;
  goals_against: number | null;
  mvp_player_id: string | null;
  goals: { scorer_id: string | null; assist_id: string | null }[];
};

const GOALS = 3;
const ASSISTS = 1;

/** Jugadores que tienen el Rayo Negro. `matches`: partidos oficiales ya jugados. */
export function rayoNegro(matches: RayoNegroMatch[]): Set<string> {
  const out = new Set<string>();
  for (const m of matches) {
    const mvp = m.mvp_player_id;
    if (!mvp || m.goals_for == null || m.goals_against == null || m.goals_for <= m.goals_against) continue;
    const goals = m.goals.filter((g) => g.scorer_id === mvp).length;
    const assists = m.goals.filter((g) => g.assist_id === mvp).length;
    if (goals >= GOALS && assists >= ASSISTS) out.add(mvp);
  }
  return out;
}
