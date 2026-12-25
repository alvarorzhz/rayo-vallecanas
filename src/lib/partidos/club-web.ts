/** 5.15.0 · Web pública del club (/club): lo que devuelve club_public() y en qué momento del partido estamos. */
import { SITE_URL } from "../comun/site.ts";
import { COMPETITION_LABEL, kickoffDate, sides, type MatchRow, type Rival } from "./matches.ts";
import { matchdayPhase } from "./matchday.ts";

export type ClubMatch = Pick<MatchRow, "match_date" | "kickoff" | "is_home" | "competition" | "round" | "venue" | "maps_url" | "status" | "goals_for" | "goals_against"> & {
  rival: Pick<Rival, "name" | "short_name" | "crest_url" | "color">;
};
/** last: solo durante un día desde que acaba el partido (lo decide la base de datos). */
export type ClubWeb = {
  next: ClubMatch | null;
  last: ClubMatch | null;
  /** 5.40.0 · Los cinco últimos jugados, del más antiguo al más reciente. */
  recent: ClubMatch[];
  /** 5.40.0 · Quien más goles lleva esta temporada (varios si empatan): solo mote, dorsal y goles. */
  scorers: ClubScorer[];
};
export type ClubScorer = { nickname: string; number: number | null; goals: number };

/** «Jornada 11 de liga, en casa», «Copa, Semifinal, fuera»… */
export function matchMeta(m: Pick<ClubMatch, "competition" | "round" | "is_home">): string {
  const what = m.competition === "league" && m.round ? `${m.round} de liga` : [COMPETITION_LABEL[m.competition], m.round].filter(Boolean).join(", ");
  return `${what}, ${m.is_home ? "en casa" : "fuera"}`;
}

/** 5.18.0 · club_season_public(): la temporada entera y la liga de la que se lee la clasificación. */
export type ClubSeason = {
  season: string | null;
  matches: ClubMatch[];
  league: { competition: string; team: string } | null;
  rivals: (ClubMatch["rival"] & { ext_id: string })[];
};

/** Lo que viene, del más cercano al más lejano (con lo aplazado al final), y lo jugado, del último al primero. */
export function splitSeason(matches: ClubMatch[]) {
  const open = matches.filter((m) => m.status !== "played");
  return {
    coming: [...open.filter((m) => m.status !== "postponed"), ...open.filter((m) => m.status === "postponed")],
    played: matches.filter((m) => m.status === "played").reverse(),
  };
}

export type NextMoment = "week" | "eve" | "day" | "live" | "over";
export const NEXT_TITLE: Record<NextMoment, string> = {
  week: "Próximo partido",
  eve: "Mañana jugamos",
  day: "Hoy jugamos",
  live: "En juego",
  over: "Pitido final",
};

/** Lo que damos por duración del partido desde el pitido inicial. */
const MATCH_MS = 2 * 3600_000;

/** Momento del próximo partido. «over»: ya ha acabado y todavía no hay resultado. */
export function nextMoment(m: Pick<ClubMatch, "match_date" | "kickoff" | "status">, now: Date = new Date()): NextMoment {
  const phase = matchdayPhase({ ...m, live_started_at: null }, now);
  if (phase === "live") return now.getTime() >= kickoffDate(m).getTime() + MATCH_MS ? "over" : "live";
  return phase === "eve" || phase === "day" ? phase : "week";
}

/**
 * 5.17.0 · El próximo partido contado a Google (schema.org). Sin hora puesta va solo el día.
 * 5.21.1 · Sin campo puesto no se cuenta (null): Google da por erróneo un partido sin lugar. Tampoco van la hora de acabar
 * ni las entradas, que Google solo recomienda: no las sabemos y no se inventan.
 */
export function matchLd(m: ClubMatch) {
  if (!m.venue) return null;
  const [home, away] = sides(m, m.rival).map((t) => ({ "@type": "SportsTeam", name: t.name, ...(t.us ? { "@id": `${SITE_URL}/#club` } : {}) }));
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${home.name} - ${away.name}`,
    description: `Partido de fútbol 7: ${home.name} contra ${away.name}`,
    sport: "Fútbol 7",
    startDate: m.kickoff ? kickoffDate(m).toISOString() : m.match_date,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/escudo.png`,
    homeTeam: home,
    awayTeam: away,
    performer: [home, away],
    location: { "@type": "Place", name: m.venue, address: m.venue },
    ...(m.competition === "league" ? { organizer: { "@type": "Organization", name: "Fut Tormes", url: "https://www.futormes.com" } } : {}),
  };
}

/** 5.18.0 · Dónde está la página dentro de la web, para la ruta que Google pone encima del resultado. */
export function breadcrumbLd(name: string, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Rayo Vallecañas", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name, item: SITE_URL + path },
    ],
  };
}
