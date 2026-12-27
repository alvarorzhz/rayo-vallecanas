/**
 * 5.41.0 · Cómo se monta la noticia y la portada a partir del texto y de los datos (sin servidor, con pruebas).
 * No hay marcas nuevas que aprender: una foto con una cita detrás se convierte en la cita grande, y dos citas seguidas
 * con nombre, en un cara a cara.
 */
import { parseBody, type Block } from "./news.ts";
import type { StandingRow } from "../liga/league-parse.ts";

export type QuoteBlock = Extract<Block, { t: "quote" }> & { /** Su número entre las citas de la pieza (para compartirla). */ n: number };
export type Piece =
  | Exclude<Block, { t: "quote" } | { t: "key" }>
  | QuoteBlock
  | { t: "keys"; items: { title: string; detail: string }[] }
  | { t: "big"; quote: QuoteBlock; url: string; caption: string }
  | { t: "duel"; a: QuoteBlock; b: QuoteBlock };

/** «El palo y la chilena: a centímetros del empate» → titular y detalle. */
export function splitKey(text: string): { title: string; detail: string } {
  const bare = text.replace(/\*\*/g, "").trim();
  const m = bare.match(/^([^:]{2,70}):\s+(.+)$/);
  return m ? { title: m[1].trim(), detail: m[2][0].toUpperCase() + m[2].slice(1) } : { title: bare, detail: "" };
}

export function layoutBody(body: string): Piece[] {
  const out: Piece[] = [];
  let n = 0;
  for (const b of parseBody(body)) {
    const last = out[out.length - 1];
    if (b.t === "key") {
      if (last?.t === "keys") last.items.push(splitKey(b.text));
      else out.push({ t: "keys", items: [splitKey(b.text)] });
    } else if (b.t === "quote") {
      const q: QuoteBlock = { ...b, n: n++ };
      if (last?.t === "img") out[out.length - 1] = { t: "big", quote: q, url: last.url, caption: last.text };
      else if (last?.t === "quote" && last.by && q.by && who(last.by) !== who(q.by)) out[out.length - 1] = { t: "duel", a: last, b: q };
      else out.push(q);
    } else out.push(b);
  }
  return out;
}

/** Todas las citas de una pieza, con la foto que llevan justo delante (si la hay). */
export function quotesOf(body: string): { text: string; by: string | null; photo: string | null }[] {
  const blocks = parseBody(body);
  return blocks.flatMap((b, i) => {
    if (b.t !== "quote") return [];
    const prev = blocks[i - 1];
    return [{ text: b.text.replace(/\*\*/g, ""), by: b.by ?? null, photo: prev?.t === "img" ? prev.url : null }];
  });
}

/** El nombre a secas de quien habla, para buscarlo en la plantilla: «Iván, dorsal 14» → «iván». */
export const who = (by: string) => by.split(",")[0].trim().toLowerCase();
/** El dorsal, si lo lleva escrito. */
export const shirtOf = (by: string): number | null => {
  const m = by.match(/dorsal\s+(\d{1,2})\b/i);
  return m ? Number(m[1]) : null;
};
/** Quien habla, con su foto y su dorsal (solo dentro de la app, para quien ve la plantilla). */
export type Speaker = { photo: string | null; number: number | null };
export type Speakers = Record<string, Speaker>;

// ------------------------------------------------------------------ Portada
type FrontItem = { kind: string; title: string; body: string; published_at: string | null; match?: { round: string | null } | null };
const DAY = 86_400_000;
export const QUOTE_DAYS = 21;
/** Lo que se dijo en la zona mixta de una pieza (el nombre ya con su dorsal). */
type ZoneOf<T> = (item: T) => { text: string; by: string }[];

/** Las piezas de las que puede salir la frase de la portada: las tres crónicas, previas o entrevistas más recientes, aunque
 * delante haya un comunicado o una promoción. La portada pide el texto y la zona mixta justo de estas (5.42.1). */
export function quoteItems<T extends FrontItem>(items: T[], now = Date.now()): T[] {
  return items.filter((a) => ["cronica", "previa", "entrevista"].includes(a.kind) && a.published_at && now - Date.parse(a.published_at) < QUOTE_DAYS * DAY).slice(0, 3);
}

/**
 * La frase de la portada: la primera cita de las piezas recientes; mejor una con nombre.
 * 5.42.0 · Si en esa pieza hay zona mixta, la frase sale de ahí: es lo que han dicho de verdad. La más corta, que se lee más grande.
 */
export function frontQuote<T extends FrontItem>(items: T[], now = Date.now(), zone: ZoneOf<T> = () => []): { item: T; text: string; by: string | null; label: string; zone: boolean } | null {
  const all = quoteItems(items, now).flatMap((item) => [
    ...zone(item).map((q) => ({ item, ...q, zone: true })).sort((a, b) => a.text.length - b.text.length),
    ...quotesOf(item.body).map((q) => ({ item, text: q.text, by: q.by, zone: false })),
  ])
    .filter((q) => q.text.length <= 140 && !q.item.title.toLowerCase().includes(q.text.toLowerCase()));
  // Dentro de la pieza más reciente que tenga alguna
  const first = all[0] && all.filter((q) => q.item === all[0].item);
  const pick = first?.find((q) => q.by) ?? first?.[0];
  if (!pick) return null;
  const round = pick.item.match?.round?.match(/^jornada\s+(\d+)$/i)?.[1];
  return { ...pick, label: round ? `La frase de la jornada ${round}` : "La frase" };
}

/** Un gol del Rayo: quién lo metió (null si fue en propia puerta o no se apuntó). */
export type FrontGoal = string | null;
export type FrontNumber = { big: string; text: string; note: string | null; bars: boolean[] | null };

/**
 * El número de la portada. Si alguien lleva la mitad o más de los últimos goles, eso; si no, los puntos que hay con el
 * equipo de encima. `matches`: los goles de los últimos partidos, del más reciente al más antiguo.
 */
export function frontNumber(matches: FrontGoal[][], table: { rows: Pick<StandingRow, "teamId" | "name" | "points">[]; us: string } | null): FrontNumber | null {
  let best: { name: string; mine: number; goals: FrontGoal[] } | null = null;
  for (let k = 2; k <= matches.length; k++) {
    const goals = matches.slice(0, k).reverse().flat();
    if (goals.length < 5 || goals.length > 12) continue;
    const count = new Map<string, number>();
    for (const g of goals) if (g) count.set(g, (count.get(g) ?? 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1]);
    if (!top[0] || top[0][1] < 3 || top[0][1] === top[1]?.[1] || top[0][1] / goals.length < 0.5) continue;
    if (!best || top[0][1] / goals.length >= best.mine / best.goals.length) best = { name: top[0][0], mine: top[0][1], goals };
  }
  if (best) {
    const { name, mine, goals } = best;
    const others = new Map<string, number>();
    for (const g of goals) if (g && g !== name) others.set(g, (others.get(g) ?? 0) + 1);
    const rest = [...others].map(([x, n]) => (n > 1 ? `${x} (${n})` : x));
    return {
      big: `${mine}/${goals.length}`,
      text: mine === goals.length ? `Los últimos ${mine} goles del Rayo son de ${name}` : `${name} ha marcado ${mine} de los últimos ${goals.length} goles del Rayo`,
      note: rest.length ? `Los demás: ${rest.length > 1 ? `${rest.slice(0, -1).join(", ")} y ${rest[rest.length - 1]}` : rest[0]}.` : null,
      bars: goals.map((g) => g === name),
    };
  }
  const at = table ? table.rows.findIndex((r) => r.teamId === table.us) : -1;
  if (!table || at < 0 || table.rows.length < 2) return null;
  const up = at > 0, other = table.rows[up ? at - 1 : 1];
  const gap = Math.abs(other.points - table.rows[at].points);
  if (!gap || gap > 6) return null;
  return {
    big: String(gap),
    text: `${gap === 1 ? "punto" : "puntos"} ${up ? `nos separan del ${other.name}, el equipo que tenemos encima` : `le sacamos al ${other.name}, el segundo`}`.replace(/^punto nos separan/, "punto nos separa"),
    note: null,
    bars: null,
  };
}

/** Lo que dice Don Rayo, como una columna: la primera frase, si es corta, hace de titular. */
export function pressColumn(sentences: string[], max = Infinity): { title: string; text: string } {
  const [first = "", ...rest] = sentences;
  const short = first.length <= 70 && rest.length > 0;
  return { title: short ? first.replace(/\.$/, "") : "Don Rayo ha hablado", text: (short ? rest : sentences).slice(0, max).join(" ") };
}

const NTH = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo", "undécimo", "duodécimo"];
export const nth = (n: number) => NTH[n] ?? `${n}º`;

/** El titular del próximo partido: «RL Redux llega cuarto, con 19 puntos». */
export const fixtureTitle = (rival: string, row: Pick<StandingRow, "pos" | "points"> | null) =>
  row ? `${rival} llega ${nth(row.pos)}, con ${row.points} ${row.points === 1 ? "punto" : "puntos"}` : `Toca ${rival}`;

/**
 * Reparte las piezas de la portada: la grande, dos titulares, hasta cuatro con foto, las crónicas por partido y el resto.
 * 5.45.0 · `result`: abre el resultado de un partido, así que ninguna va de grande. `expired`: previas ya jugadas, al final.
 */
export function planFront<T extends { kind: string; cover_url: string | null; match?: { goals_for: number | null } | null }>(items: T[], { result = false, expired = [] }: { result?: boolean; expired?: T[] } = {}) {
  const lead = result ? null : items[0];
  const rest = result ? items : items.slice(1);
  const heads = rest.slice(0, 2);
  const left = rest.slice(2);
  const report = (a: T) => a.kind === "cronica" && a.match?.goals_for != null;
  const cards = left.filter((a) => a.cover_url || !report(a)).slice(0, 4);
  const others = left.filter((a) => !cards.includes(a));
  return { lead: lead ?? null, heads, cards, reports: others.filter(report), lines: [...others.filter((a) => !report(a)), ...expired] };
}
