/**
 * 5.45.0 · La Voz fuera de La Voz: qué enseña de un partido y de un jugador, y qué pasa con la previa cuando ya se ha
 * jugado (sin servidor, con pruebas).
 */
import { madridDay } from "../comun/dates.ts";
import { quotesOf, shirtOf, who } from "./news-layout.ts";

// ------------------------------------------------------------------ La previa caduca
type Match = { id: string; match_date: string; status: string; goals_for: number | null; goals_against: number | null; is_home: boolean; round: string | null };
type Item = { kind: string; published_at: string | null; match?: Match | null };
const DAY = 86_400_000;
/** Lo que aguanta en portada el resultado de un partido del que nadie ha escrito la crónica. */
export const RESULT_DAYS = 7;

export const isPlayed = (m: Pick<Match, "status" | "goals_for" | "goals_against"> | null | undefined) => m?.status === "played" && m.goals_for != null && m.goals_against != null;
export const isExpired = (a: Item) => a.kind === "previa" && isPlayed(a.match);
/** El marcador, con el de casa delante. */
export const scoreOf = (m: Pick<Match, "is_home" | "goals_for" | "goals_against">) => (m.is_home ? `${m.goals_for}-${m.goals_against}` : `${m.goals_against}-${m.goals_for}`);

/**
 * Aparta de la portada las previas de partidos ya jugados. Si del último aún no hay crónica ni se ha publicado nada
 * después de ese día, su previa vuelve como `result`: la portada abre con el resultado.
 */
export function splitExpired<T extends Item>(items: T[], now = Date.now()): { fresh: T[]; expired: T[]; result: T | null } {
  const expired = items.filter(isExpired);
  const fresh = items.filter((a) => !isExpired(a));
  const last = [...expired].sort((a, b) => b.match!.match_date.localeCompare(a.match!.match_date))[0];
  const m = last?.match;
  const result = m
    && now - Date.parse(`${m.match_date}T12:00:00Z`) < RESULT_DAYS * DAY
    && !items.some((a) => a.kind === "cronica" && a.match?.id === m.id)
    && !fresh.some((a) => a.published_at && madridDay(new Date(a.published_at)) > m.match_date)
    ? last : null;
  // Una portada solo con previas viejas es mejor que una portada vacía
  if (!result && !fresh.length) return { fresh: items, expired: [], result: null };
  return { fresh, expired: expired.filter((a) => a !== result), result };
}

/** «El Rayo gana al líder», «El Rayo empata con Los Troncos», «El Rayo cae ante el líder». */
export function resultTitle(m: Pick<Match, "goals_for" | "goals_against">, rival: string, leader = false): string {
  const d = (m.goals_for ?? 0) - (m.goals_against ?? 0);
  if (d > 0) return leader ? "El Rayo gana al líder" : `El Rayo gana a ${rival}`;
  return `El Rayo ${d ? "cae ante" : "empata con"} ${leader ? "el líder" : rival}`;
}

export type ResultGoal = { name: string | null; own: boolean };
/** «Goles de Dani (2) y Fuentes.» Solo los nuestros; sin acta, nada. */
export function goalsLine(goals: ResultGoal[]): string {
  const count = new Map<string, number>();
  for (const g of goals) if (g.name && !g.own) count.set(g.name, (count.get(g.name) ?? 0) + 1);
  const names = [...count].sort((a, b) => b[1] - a[1]).map(([n, k]) => (k > 1 ? `${n} (${k})` : n));
  if (!names.length) return "";
  const own = goals.some((g) => g.own);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} ${/^h?i(?!e)/i.test(names[names.length - 1]) ? "e" : "y"} ${names[names.length - 1]}` : names[0];
  return `${goals.length > 1 ? "Goles" : "Gol"} de ${list}${own ? ", y otro en propia puerta" : ""}.`;
}

// ------------------------------------------------------------------ Lo que ha dicho un jugador
export type Said = { id: string; text: string; /** «Zona mixta», «Crónica»… */ where: string; round: string | null; href: string; at: string };
type Piece = { id: string; title: string; body: string; published_at: string | null; match?: { round: string | null } | null };

/**
 * Las citas de un jugador en unas piezas. Se le reconoce por el nombre con el que sale en la camiseta; si la cita lleva
 * dorsal, tiene que ser uno de los suyos (por si hubo otro con el mismo mote).
 */
export function quotesBy<T extends Piece>(items: T[], name: string, numbers: (number | null)[], where: (a: T) => string): Said[] {
  const me = name.trim().toLowerCase();
  return items.flatMap((a) => quotesOf(a.body).flatMap((q, i) => {
    if (!q.by || who(q.by) !== me || q.text.length > 180) return [];
    const shirt = shirtOf(q.by);
    if (shirt != null && !numbers.includes(shirt)) return [];
    return [{ id: `${a.id}-${i}`, text: q.text, where: where(a), round: a.match?.round ?? null, href: `/la-voz/${a.id}`, at: a.published_at ?? "" }];
  }));
}

/** Las frases que se enseñan: la más reciente primero, sin repetir y sin las que ya son el titular de una entrevista. */
export function pickSaid(said: Said[], titles: string[] = [], max = 3): Said[] {
  const plain = (s: string) => s.toLowerCase().replace(/[«»"“”.,¡!¿?]/g, "").trim();
  const seen = new Set<string>();
  const heads = titles.map(plain);
  return [...said].sort((a, b) => b.at.localeCompare(a.at)).filter((q) => {
    const t = plain(q.text);
    if (seen.has(t) || heads.some((h) => h.includes(t))) return false;
    seen.add(t);
    return true;
  }).slice(0, max);
}
