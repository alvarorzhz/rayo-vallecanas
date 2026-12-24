/**
 * 5.32.0 · Filtro por liga del calendario (Apertura, Clausura o todas). Sin dependencias, para poder probarlo.
 */
type LeagueMatch = { match_date: string; league_competition?: string | null };

export const ALL_LEAGUES = "todas";

/** Ligas con partidos en la temporada, por orden de su primer partido, con el día del último. */
function spans(matches: LeagueMatch[]) {
  const by = new Map<string, { first: string; last: string }>();
  for (const m of matches) {
    if (!m.league_competition) continue;
    const s = by.get(m.league_competition);
    if (!s) by.set(m.league_competition, { first: m.match_date, last: m.match_date });
    else {
      if (m.match_date < s.first) s.first = m.match_date;
      if (m.match_date > s.last) s.last = m.match_date;
    }
  }
  return [...by].map(([competition, s]) => ({ competition, ...s })).sort((a, b) => a.first.localeCompare(b.first));
}

/**
 * A qué liga va cada partido en el calendario. Los que no son de liga (amistosos, copa) van con la que se jugaba
 * ese día o, en un parón, con la siguiente: así un amistoso de enero sale con la Clausura.
 */
export function leagueOf(matches: LeagueMatch[]): (m: LeagueMatch) => string | null {
  const s = spans(matches);
  return (m) => m.league_competition ?? s.find((x) => m.match_date <= x.last)?.competition ?? s.at(-1)?.competition ?? null;
}

/**
 * Ligas entre las que se elige y la elegida (null = todas). Con una sola no hay nada que elegir. Por defecto, la que
 * está en curso (si aún no tiene partidos, la última que los tenga); en una temporada pasada, todas.
 */
export function pickLeague(matches: LeagueMatch[], o: { asked?: string; inCourse?: string | null; currentSeason: boolean }) {
  const leagues = spans(matches).map((x) => x.competition);
  if (leagues.length < 2) return { leagues: [], selected: null };
  if (o.asked === ALL_LEAGUES) return { leagues, selected: null };
  if (o.asked && leagues.includes(o.asked)) return { leagues, selected: o.asked };
  if (!o.currentSeason) return { leagues, selected: null };
  return { leagues, selected: o.inCourse && leagues.includes(o.inCourse) ? o.inCourse : leagues.at(-1)! };
}
