/**
 * 5.4.0 · Gala «Rayos de Oro» de fin de año. Lo que no depende del servidor (con pruebas): los premios, en qué
 * momento está la gala, los premios de las cifras y lo que dice Don Rayo (el encargo a la IA y las frases de
 * reserva para cuando la IA no contesta).
 */
import { PRESIDENT, parsePress } from "../noticias/president.ts";
import { madridDay, madridFormat } from "../comun/dates.ts";

export type AwardKey = "golazo" | "fallo" | "tercer_tiempo" | "despertador" | "companero" | "revelacion" | "rayo_oro";
export type Award = {
  key: AwardKey;
  label: string;
  emoji: string;
  /** Lo que se lee al votar. */
  ask: string;
  /** Lo que dice Don Rayo antes de abrir el sobre. */
  before: string;
  /** Lo que dice del ganador si la IA no contesta. */
  after: (names: string) => string;
};

/** En el orden en que se votan y se entregan: el gordo, el último. */
export const AWARDS: Award[] = [
  { key: "golazo", label: "Golazo del año", emoji: "🚀", ask: "Uno de los goles del Rayo que están en las actas de este año.",
    before: "Goles que en el Bernabéu salen en el telediario. Aquí los vieron cuatro y un perro.",
    after: (n) => `${n}, ese balón todavía va subiendo. Si aparece, lo pagas tú.` },
  { key: "fallo", label: "Fallo del año", emoji: "🤦", ask: "El que aún le recordáis en el vestuario. Con cariño.",
    before: "Lo difícil era no meterla. Y mira que lo consiguieron.",
    after: (n) => `${n}, fallar así no se entrena. Eso es un don.` },
  { key: "tercer_tiempo", label: "Rey del tercer tiempo", emoji: "🍻", ask: "El primero en pedir la ronda y el último en irse.",
    before: "Aquí sí que hay fondo físico. En el campo no, pero en la barra son de Champions.",
    after: (n) => `${n}, en el campo te cambio en el minuto veinte, pero en la barra eres titular indiscutible.` },
  { key: "despertador", label: "Despertador de oro", emoji: "⏰", ask: "Para el que siempre llega tarde.",
    before: "Los nominados lo saben desde hace meses, pero se han enterado hoy.",
    after: (n) => `${n}, el premio se entregaba a las doce. Te lo guardamos porque ya te conocemos.` },
  { key: "companero", label: "Compañero del año", emoji: "🤝", ask: "El que siempre está cuando hace falta.",
    before: "Ahora en serio, que uno también tiene su corazoncito. No se lo digáis a nadie.",
    after: (n) => `${n}, con gente así no hace falta fichar. Que además no hay dinero.` },
  { key: "revelacion", label: "Revelación del año", emoji: "🌱", ask: "El que más os ha sorprendido este año.",
    before: "A todos los descubrí yo. Que conste en acta.",
    after: (n) => `${n}, ya me han llamado tres clubes preguntando. Les he colgado a los tres.` },
  { key: "rayo_oro", label: "Rayo de Oro", emoji: "🏆", ask: "El gordo de la noche: el jugador del año.",
    before: "Silencio en la sala. Este es el bueno, el que vale más que el autobús del equipo.",
    after: (n) => `${n}, este es tuyo. No te subo el sueldo, pero te subo al altar.` },
];
export const AWARD = Object.fromEntries(AWARDS.map((a) => [a.key, a])) as Record<AwardKey, Award>;
export const isAward = (k: unknown): k is AwardKey => typeof k === "string" && Object.hasOwn(AWARD, k);
export const MAX_REASON = 140;

export type Edition = { year: number; season: string; closes_at: string; opens_at: string };
export type GalaStage = "voting" | "counting" | "open";
/** Se vota, está cerrada y esperando a la gala, o ya se ha abierto. */
export function galaStage(e: Pick<Edition, "closes_at" | "opens_at">, now = new Date()): GalaStage {
  if (new Date(e.opens_at) <= now) return "open";
  return new Date(e.closes_at) > now ? "voting" : "counting";
}

/** Tras la gala, la tarjeta sigue en Inicio hasta pasado Reyes. */
export const HOME_DAYS = 7;
export const onHome = (e: Pick<Edition, "opens_at">, now = new Date()) =>
  now.getTime() - new Date(e.opens_at).getTime() < HOME_DAYS * 86_400_000;

/** Recién abierta: el primer día la tarjeta va la primera en Inicio; luego, bajo el partido. */
export const justOpened = (e: Pick<Edition, "opens_at">, now = new Date()) => {
  const ms = now.getTime() - new Date(e.opens_at).getTime();
  return ms >= 0 && ms < 86_400_000;
};

/** 5.11.0 · El día de la gala (ya con la votación cerrada) y las 24 horas siguientes, la gala abre Inicio y todo lo demás va debajo. */
export const galaFirst = (e: Pick<Edition, "closes_at" | "opens_at">, now = new Date()) =>
  justOpened(e, now) || (galaStage(e, now) === "counting" && madridDay(now) === madridDay(new Date(e.opens_at)));

/** 5.15.1 · Desde que se cierra la votación hasta que la gala sale de Inicio: Don Rayo no aparece en otra tarjeta (balance). */
export const galaTime = (e: Pick<Edition, "closes_at" | "opens_at">, now = new Date()) => galaStage(e, now) !== "voting" && onHome(e, now);

/** ¿Toca tener grabada la voz de Don Rayo? Desde que se cierra la votación hasta un día después de la gala. */
export const voiceWanted = (e: Pick<Edition, "closes_at" | "opens_at">, now = new Date()) => galaStage(e, now) === "counting" || justOpened(e, now);

/**
 * 5.46.3 · Guion con las frases de reserva (la IA no contestó): ¿se vuelve a pedir? Solo antes de la gala y si el discurso no está ya
 * grabado. Con la gala abierta ya no se cambia, que hay gente viéndola.
 */
export const askAgain = (s: { reserve?: boolean; closing_url: string | null }, e: Pick<Edition, "closes_at" | "opens_at">, now = new Date()) =>
  !!s.reserve && !s.closing_url && galaStage(e, now) !== "open";
/** A partir de cuándo se graba el discurso de reserva si no hay otro: la tarea de la mañana (09:15) ya no espera más. */
export const RESERVE_HOURS = 4;
export const reserveGoes = (e: Pick<Edition, "opens_at">, now = new Date()) => new Date(e.opens_at).getTime() - now.getTime() <= RESERVE_HOURS * 3_600_000;

/** «30 de diciembre a las 23:59». Un cierre a las 00:00 se dice como el último minuto del día anterior. */
export function whenText(iso: string): string {
  let d = new Date(iso);
  const hm = madridFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (hm.format(d) === "00:00") d = new Date(d.getTime() - 60_000);
  return `${madridFormat({ day: "numeric", month: "long" }).format(d)} a las ${hm.format(d)}`;
}

/** 5.7.2 · «hoy a las 23:59», «mañana a las 23:59» o, más lejos, la fecha entera (para el recordatorio de votar). */
export function closesText(iso: string, now = new Date()): string {
  const full = whenText(iso);
  // El último minuto con la votación abierta: un cierre a las 00:00 es del día anterior
  const last = madridDay(new Date(new Date(iso).getTime() - 60_000));
  const day = last === madridDay(now) ? "hoy" : last === madridDay(new Date(now.getTime() + 86_400_000)) ? "mañana" : null;
  return day ? `${day} ${full.slice(full.indexOf("a las"))}` : `el ${full}`;
}

/** «Dani», «Dani y Javi», «Dani, Javi y Rubén». */
export const joinNames = (n: string[]) => (n.length < 2 ? n[0] ?? "" : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`);

// ───────────────────────── Goles para el golazo ─────────────────────────

export type GoalRow = { match_id: string; scorer_id: string | null; assist_id: string | null; own_goal: boolean; sort: number };
/** Un gol, con lo que lo distingue aunque se vuelva a guardar el acta: el N-ésimo de ese jugador en ese partido. */
export type GoalPick = { match: string; player: string; nth: number; assist: string | null; order: number };
export const goalId = (g: { match: string; player: string; nth: number }) => `${g.match}:${g.player}:${g.nth}`;

export function numberGoals(rows: GoalRow[]): GoalPick[] {
  const seen = new Map<string, number>();
  const byMatch = new Map<string, number>();
  return [...rows].sort((a, b) => a.match_id.localeCompare(b.match_id) || a.sort - b.sort).flatMap((g) => {
    const order = (byMatch.get(g.match_id) ?? 0) + 1;
    byMatch.set(g.match_id, order);
    if (!g.scorer_id || g.own_goal) return [];
    const k = `${g.match_id}:${g.scorer_id}`;
    const nth = (seen.get(k) ?? 0) + 1;
    seen.set(k, nth);
    return [{ match: g.match_id, player: g.scorer_id, nth, assist: g.assist_id, order }];
  });
}

// ───────────────────────── Premios de las cifras ─────────────────────────

/** `app`: los de la app (participar, notas), en su propia pantalla. `others`: premiados sin ficha de jugador. */
export type NumberAward = { label: string; emoji: string; players: string[]; value: string; app?: true; others?: string[] };
type Counted = { player_id: string; goals: number; assists: number; mvps: number; apps: number; clean_sheets: number };
const NUMBERS: { k: keyof Omit<Counted, "player_id">; label: string; emoji: string; one: string; many: string }[] = [
  { k: "goals", label: "Bota de Oro", emoji: "👟", one: "gol", many: "goles" },
  { k: "assists", label: "Pase de Oro", emoji: "🎯", one: "asistencia", many: "asistencias" },
  { k: "clean_sheets", label: "Cerrojo de Oro", emoji: "🧤", one: "portería a cero", many: "porterías a cero" },
  { k: "mvps", label: "Más veces MVP", emoji: "⭐", one: "vez", many: "veces" },
  { k: "apps", label: "El incombustible", emoji: "🔋", one: "partido", many: "partidos" },
];
const MAX_TIED = 5;
/** Los premios que da sola la app con las cifras de la temporada (con empate, compartidos; con demasiados, no sale). */
export function numberAwards(rows: Counted[]): NumberAward[] {
  return NUMBERS.flatMap(({ k, label, emoji, one, many }) => {
    const best = Math.max(0, ...rows.map((r) => r[k]));
    const players = rows.filter((r) => r[k] === best).map((r) => r.player_id);
    // El de más veces MVP sale aunque empaten unos cuantos
    return best > 0 && players.length <= (k === "mvps" ? MAX_TIED : 3) ? [{ label, emoji, players, value: `${best} ${best === 1 ? one : many}` }] : [];
  });
}

/** Lo que da gala_people(): solo los primeros de cada uno. */
export type PeopleRow = { award: "participa" | "notas_altas" | "notas_bajas"; player_id: string | null; name: string; value: number };
const mean = (v: number) => `${v.toFixed(1).replace(".", ",")} de media`;
const PEOPLE: { k: PeopleRow["award"]; label: string; emoji: string; value: (v: number) => string }[] = [
  { k: "participa", label: "El que más participa en la app", emoji: "📱", value: (v) => `${v} ${v === 1 ? "vez" : "veces"}` },
  { k: "notas_altas", label: "El que mejores notas pone", emoji: "🥰", value: mean },
  { k: "notas_bajas", label: "El que peores notas pone", emoji: "🧐", value: mean },
];
export function peopleAwards(rows: PeopleRow[]): NumberAward[] {
  return PEOPLE.flatMap(({ k, label, emoji, value }) => {
    const mine = rows.filter((r) => r.award === k);
    if (!mine.length || mine.length > MAX_TIED) return [];
    const others = mine.filter((r) => !r.player_id).map((r) => r.name);
    return [{ label, emoji, players: mine.flatMap((r) => r.player_id ?? []), value: value(Number(mine[0].value)), app: true as const, ...(others.length ? { others } : {}) }];
  });
}

// ───────────────────────── Don Rayo ─────────────────────────

export type GalaLines = { welcome: string; closing: string; winners: Partial<Record<AwardKey, string>> };

export const WELCOME = `Buenas tardes, Vallecañas. Soy ${PRESIDENT}, vuestro presidente, y hoy no se juega por tres puntos: hoy se juega por la gloria. Sentaos bien, apagad el móvil y encendedlo otra vez, que la gala es en el móvil. ¡Que se abra el telón!`;
export const closingFallback = (year: number, star: string | null) =>
  `Se acaba el año y aquí seguimos, más guapos y con más agujetas. ${star ? `Enhorabuena a ${star} y a todos los premiados. ` : "Enhorabuena a todos los premiados. "}Y hoy no se va nadie de vacío, que para eso soy el presidente. Gracias por ponernos esta camiseta cada semana. ¡Feliz ${year + 1}, Vallecañas, y aúpa Rayo!`;

/** Lo que se dice si la IA no contesta (o para lo que se deje sin escribir). */
export function fallbackLines(year: number, winners: Partial<Record<AwardKey, string[]>>): GalaLines {
  const out: GalaLines = { welcome: WELCOME, closing: closingFallback(year, winners.rayo_oro?.length ? joinNames(winners.rayo_oro) : null), winners: {} };
  for (const a of AWARDS) {
    const n = winners[a.key];
    if (n?.length) out.winners[a.key] = n.length > 1 ? `Empate y premio compartido para ${joinNames(n)}. Un trofeo, y os lo turnáis por semanas.` : a.after(n[0]);
  }
  return out;
}

/** El encargo a la IA. Solo apodos y cifras: nunca las frases del equipo (pueden llevar nombres) ni los votos. */
export function buildGalaPrompt(year: number, winners: Partial<Record<AwardKey, string[]>>, details: { golazo?: string | null; numbers: string[] }, club = "Rayo Vallecañas"): string {
  const l: string[] = [];
  l.push(`Eres ${PRESIDENT}, el presidente del ${club}, un equipo amateur de fútbol 7 de Salamanca (colores rojo, negro y dorado).`);
  l.push("Eres un presidente de los de antes: unos setenta años, castizo, chulesco y vacilón, con mucha retranca y un corazón que no enseñas.");
  l.push(`Presentas la gala «Rayos de Oro ${year}», los premios con guasa que ha votado el equipo para despedir el año.`);
  l.push("");
  l.push("PREMIADOS (son los únicos datos reales: no inventes otros):");
  for (const a of AWARDS) if (winners[a.key]?.length) l.push(`- ${a.key} = ${a.label} (${a.ask}) Ganador: ${joinNames(winners[a.key]!)}${winners[a.key]!.length > 1 ? " (premio compartido)" : ""}${a.key === "golazo" && details.golazo ? `. El gol: ${details.golazo}` : ""}.`);
  for (const n of details.numbers) l.push(`- Dato de la temporada: ${n}.`);
  l.push("");
  l.push("ESCRIBE:");
  l.push("- «winners»: para cada premio de la lista, con su clave, UNA o DOS frases (como mucho 30 palabras) al entregárselo, llamándole por su nombre: una pulla con cariño o un piropo a tu manera. Cada una distinta.");
  l.push(`- «closing»: tu discurso de fin de año, entre 5 y 6 frases y como mucho 90 palabras. Repasa la gala con guasa (también ha habido una mención de oro para cada jugador sin premio: nadie se va de vacío, así que no te metas con quien no ha ganado), ten un momento de corazón para el equipo, promete algo exagerado para ${year + 1} y acaba deseando feliz ${year + 1}. Se lee en voz alta.`);
  l.push("");
  l.push("REGLAS:");
  l.push("- Broma sana: sin insultos ni tacos, sin burlarte del físico, el origen, la familia o la vida privada de nadie, sin llamar borracho a nadie y sin mencionar rivales ni árbitros.");
  l.push("- Nombra a los jugadores solo por el nombre que aparece arriba (es su apodo). No inventes jugadas, resultados, anécdotas ni nombres.");
  l.push("- En español de España. Sin emojis, sin hashtags y sin acotaciones.");
  l.push("");
  l.push('DEVUELVE SOLO JSON, sin nada antes ni después: {"winners": {"clave": "frase"}, "closing": "discurso"}');
  return l.join("\n");
}

/** Lee la respuesta de la IA y rellena con las frases de reserva lo que falte. Null si no sirve de nada. */
export function parseGalaLines(raw: string, fallback: GalaLines): GalaLines | null {
  const from = raw.indexOf("{"), to = raw.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  let j: { winners?: Record<string, unknown>; closing?: unknown };
  try { j = JSON.parse(raw.slice(from, to + 1)); } catch { return null; }
  const closing = typeof j.closing === "string" ? parsePress(j.closing) : null;
  if (!closing) return null;
  const winners = { ...fallback.winners };
  for (const k of Object.keys(winners) as AwardKey[]) {
    const t = j.winners?.[k];
    const clean = typeof t === "string" ? parsePress(t) : null;
    if (clean && clean.length <= 300) winners[k] = clean;
  }
  return { welcome: fallback.welcome, closing, winners };
}

/** 5.7.0 · Quién ha votado y cuántos premios lleva (nunca a quién). Solo cuenta a los usuarios en activo. */
export type Turnout = { total: number; voters: number; done: string[]; partial: { name: string; n: number }[]; none: string[] };
export function turnoutOf(people: { id: string; full_name: string | null }[], votes: { user_id: string }[]): Turnout {
  const n = new Map<string, number>();
  for (const v of votes) n.set(v.user_id, (n.get(v.user_id) ?? 0) + 1);
  const rows = people.map((p) => ({ name: p.full_name?.trim() || "Sin nombre", n: n.get(p.id) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const done = rows.filter((r) => r.n >= AWARDS.length).map((r) => r.name);
  const partial = rows.filter((r) => r.n > 0 && r.n < AWARDS.length).sort((a, b) => b.n - a.n);
  return { total: rows.length, voters: done.length + partial.length, done, partial, none: rows.filter((r) => r.n === 0).map((r) => r.name) };
}
