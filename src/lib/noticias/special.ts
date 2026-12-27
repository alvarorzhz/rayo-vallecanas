/**
 * 5.46.0 · El número especial de La Voz al acabar una liga: cuándo sale y qué cuenta (sin servidor, con pruebas).
 * Todo sale de las actas, de las crónicas y de lo que se ha dicho en ellas: nadie tiene que escribirlo.
 */
import type { LeagueGame } from "../temporada/balance.ts";
import type { SumGoal, SumMatch, TeamSummary } from "../temporada/season-summary.ts";
import { nth } from "./news-layout.ts";

/** Con menos partidos no hay nada que contar. */
const MIN_PLAYED = 5;
/** Días que se deja al acta y a la votación del MVP del último partido. */
const WAIT_DAYS = 2;
/** Días que abre la portada; después queda enlazado al final. */
const FRONT_DAYS = 21;
/** Partidos por jugar con los que el superadministrador ya puede ver cómo va quedando. */
const PREVIEW_LEFT = 3;

export type Special = {
  competition: string; season: string;
  /** Partidos por jugar. */
  left: number;
  /** Ya ha salido. */
  out: boolean;
  /** Ahora mismo abre la portada. */
  front: boolean;
  /** Aún no ha salido, pero ya se puede ensayar. */
  preview: boolean;
  /** La del balance de Don Rayo (balance.ts): así se encuentra lo que dijo. */
  key: string;
  last: string;
};

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const isPlayed = (g: LeagueGame) => g.status === "played" && g.gf != null && g.ga != null;

/** Las ligas que tienen (o van a tener) número especial, la más reciente primero. */
export function specialsOf(games: LeagueGame[], today: string): Special[] {
  const by = new Map<string, LeagueGame[]>();
  for (const g of games) by.set(g.competition, [...(by.get(g.competition) ?? []), g]);
  return [...by].flatMap(([competition, list]) => {
    const played = list.filter(isPlayed);
    if (played.length < MIN_PLAYED) return [];
    const left = list.filter((g) => !isPlayed(g) && g.status !== "cancelled").length;
    const last = played.map((g) => g.date).sort().pop()!;
    const since = days(last, today);
    const out = !left && since >= WAIT_DAYS;
    const sum = (f: (g: LeagueGame) => number) => played.reduce((n, g) => n + f(g), 0);
    return [{
      competition, season: played[0].season, left, out, front: out && since <= FRONT_DAYS, preview: !out && left <= PREVIEW_LEFT, last,
      key: `c${competition}-${played.length}-${sum((g) => g.gf!)}-${sum((g) => g.ga!)}`,
    }];
  }).sort((a, b) => b.last.localeCompare(a.last));
}

const isHalf = (league: string) => /^(apertura|clausura)$/i.test(league);
/** «Así fue el Apertura». */
export const specialTitle = (league: string) => `Así fue ${isHalf(league) ? `el ${league}` : "la liga"}`;
export const ofLeague = (league: string) => (isHalf(league) ? `del ${league}` : "de la liga");
export const nextTitle = (league: string) => (/^apertura$/i.test(league) ? "Y ahora, el Clausura" : "Y ahora, a por la siguiente");

const WORDS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
const word = (n: number, one = "uno") => (n === 1 ? one : WORDS[n] ?? String(n));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const listOf = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${/^h?i(?!e)/i.test(xs[xs.length - 1]) ? "e" : "y"} ${xs[xs.length - 1]}` : xs[0] ?? "");

/** «Ocho partidos, cuatro victorias y 17 goles.» */
export const specialDeck = (t: TeamSummary) => cap(`${word(t.played, "un")} ${t.played === 1 ? "partido" : "partidos"}, ${t.W ? `${word(t.W, "una")} ${t.W === 1 ? "victoria" : "victorias"}` : "ninguna victoria"} y ${t.gf} ${t.gf === 1 ? "gol" : "goles"}.`);

/** Los puntos y el puesto: «puntos. Quintos, en puesto de ascenso». Sin la clasificación, solo los puntos. */
export function pointsText(points: number, row: { pos: number; zone?: { label: string } | null } | null): string {
  const p = points === 1 ? "punto" : "puntos";
  if (!row) return `${p} en la liga`;
  const place = row.pos <= 12 ? `${cap(nth(row.pos))}s` : `Puesto ${row.pos}`;
  return `${p}. ${place}${/ascenso/i.test(row.zone?.label ?? "") ? ", en puesto de ascenso" : ""}`;
}

export type Step = { id: string; label: string; score: string; outcome: "W" | "D" | "L"; rival: string; date: string };
/** Partido a partido, con nuestros goles siempre delante. */
export const stepsOf = (matches: (SumMatch & { round?: string | null })[]): Step[] =>
  matches.filter((m) => m.goals_for != null && m.goals_against != null).map((m) => {
    const j = m.round?.match(/(\d+)/)?.[1];
    return {
      id: m.id, rival: m.rival, date: m.match_date, label: j ? `J${j}` : `${Number(m.match_date.slice(8))}/${Number(m.match_date.slice(5, 7))}`, score: `${m.goals_for}-${m.goals_against}`,
      outcome: m.goals_for! > m.goals_against! ? "W" : m.goals_for === m.goals_against ? "D" : "L",
    };
  });

export type Tally = { name: string; n: number };
function tally(ids: (string | null)[], nameOf: (id: string) => string): Tally[] {
  const m = new Map<string, number>();
  for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
  return [...m].map(([id, n]) => ({ name: nameOf(id), n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "es"));
}

/**
 * Los primeros de una cuenta y los demás. Un empate en el corte no se parte: o entran todos los de esa cifra o ninguno
 * (salvo que se quede sin nadie: entonces van en la lista de los demás).
 */
function cut(all: Tally[], max: number): { top: Tally[]; rest: Tally[] } {
  if (all.length <= max) return { top: all, rest: [] };
  const limit = all[max].n;
  const top = all.filter((x) => x.n > limit);
  return { top, rest: all.slice(top.length) };
}
export const scorersOf = (goals: SumGoal[], nameOf: (id: string) => string) => cut(tally(goals.map((g) => g.scorer_id), nameOf), 7);
export const mvpsOf = (matches: SumMatch[], nameOf: (id: string) => string) => cut(tally(matches.map((m) => m.mvp_player_id), nameOf), 3);

export type SaidQuote = { text: string; name: string; number: number | null; photo: string | null; round: string | null; href: string; date: string; /** Lo dijo en la zona mixta. */ zone: boolean };
/** Hasta cuatro frases, una por jugador (mejor de la zona mixta y, si no, la más corta, que se lee más grande), de la más reciente a la más antigua. */
export function pickQuotes(all: SaidQuote[], max = 4): SaidQuote[] {
  const by = new Map<string, SaidQuote>();
  for (const q of all) {
    if (q.text.length < 8 || q.text.length > 140) continue;
    const k = q.name.toLowerCase();
    const old = by.get(k);
    if (!old || (q.zone === old.zone ? q.text.length < old.text.length : q.zone)) by.set(k, q);
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}

/** Las dos fotos: la de portada (la victoria más amplia) y la de la crónica con más reacciones. Con una sola, a la portada. */
export function pickPhotos<T extends { id: string; cover_url: string | null; published_at: string | null; match?: { goals_for: number | null; goals_against: number | null } | null }>(items: T[], reactions: Map<string, number>): { hero: T | null; loved: T | null; } {
  const withPhoto = items.filter((a) => a.cover_url);
  const newest = (a: T, b: T) => (b.published_at ?? "").localeCompare(a.published_at ?? "");
  const margin = (a: T) => (a.match?.goals_for ?? 0) - (a.match?.goals_against ?? 0);
  const loved = [...withPhoto].filter((a) => reactions.get(a.id)).sort((a, b) => reactions.get(b.id)! - reactions.get(a.id)! || newest(a, b))[0] ?? null;
  const hero = [...withPhoto].filter((a) => a !== loved).sort((a, b) => margin(b) - margin(a) || newest(a, b))[0] ?? null;
  return hero ? { hero, loved } : { hero: loved, loved: null };
}
/** «Notable por decreto». */
export const decreeOf = (verdict: string) => (/decreto|matrícula/i.test(verdict) ? verdict : `${verdict} por decreto`);
