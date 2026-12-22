/**
 * 4.69.0 · Cuentas de Gestión → Uso que van más allá de «qué pantalla se abre»: quién se descuelga, cómo va
 * cada semana, el día de partido frente al resto, cómo se contestan las convocatorias, qué avisos se abren y a
 * qué horas entra el equipo. Puro y sin base de datos, para poder probarlo.
 * Las fechas sin hora (AAAA-MM-DD) se calculan a mediodía UTC.
 */
import { AREA_BY_KEY, type UsageRow } from "./usage.ts";

const DAY_MS = 86_400_000;
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
const addDays = (d: string, n: number) => new Date(at(d) + n * DAY_MS).toISOString().slice(0, 10);
/** Lunes de la semana de esa fecha. */
export const mondayOf = (d: string) => addDays(d, -((new Date(at(d)).getUTCDay() + 6) % 7));
const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY_MS);

// ───────────────────────── Semanas y quién se descuelga ─────────────────────────

export type WeekRow = { user_id: string; week: string; days: number };

export type WeekStat = { week: string; active: number; nuevos: number; habituales: number; vuelven: number; perdidos: number };

/**
 * Las últimas `n` semanas (la actual incluida) contando solo a `people` (los que tienen acceso):
 * activos, nuevos (su primera semana), habituales (también entraron la semana anterior), vuelven
 * (no entraron la anterior pero sí antes) y perdidos (entraron la anterior y esta no).
 */
export function weeklyStats(rows: WeekRow[], today: string, n: number, people: Set<string>): WeekStat[] {
  const byWeek = new Map<string, Set<string>>();
  const first = new Map<string, string>();
  for (const r of rows) {
    if (!people.has(r.user_id) || r.days <= 0) continue;
    if (!byWeek.has(r.week)) byWeek.set(r.week, new Set());
    byWeek.get(r.week)!.add(r.user_id);
    const f = first.get(r.user_id);
    if (!f || r.week < f) first.set(r.user_id, r.week);
  }
  const thisWeek = mondayOf(today);
  const out: WeekStat[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const week = addDays(thisWeek, -7 * i);
    const prev = addDays(week, -7);
    const now = byWeek.get(week) ?? new Set<string>();
    const before = byWeek.get(prev) ?? new Set<string>();
    let nuevos = 0, habituales = 0, vuelven = 0, perdidos = 0;
    for (const u of now) {
      if (first.get(u) === week) nuevos++;
      else if (before.has(u)) habituales++;
      else vuelven++;
    }
    for (const u of before) if (!now.has(u)) perdidos++;
    out.push({ week, active: now.size, nuevos, habituales, vuelven, perdidos });
  }
  return out;
}

export type Drifter = { user_id: string; daysBefore: number; lastWeek: string };

/**
 * Se están descolgando: entraron al menos `minDays` días en las 6 semanas anteriores y no han entrado ni la
 * semana pasada ni esta. Primero los que más entraban.
 */
export function driftingAway(rows: WeekRow[], today: string, people: Set<string>, minDays = 3): Drifter[] {
  const thisWeek = mondayOf(today);
  const recentFrom = addDays(thisWeek, -7);
  const beforeFrom = addDays(recentFrom, -42);
  const recent = new Set<string>();
  const before = new Map<string, { days: number; last: string }>();
  for (const r of rows) {
    if (!people.has(r.user_id) || r.days <= 0) continue;
    if (r.week >= recentFrom) recent.add(r.user_id);
    else if (r.week >= beforeFrom) {
      const b = before.get(r.user_id) ?? { days: 0, last: r.week };
      b.days += r.days;
      if (r.week > b.last) b.last = r.week;
      before.set(r.user_id, b);
    }
  }
  return [...before]
    .filter(([u, b]) => !recent.has(u) && b.days >= minDays)
    .map(([user_id, b]) => ({ user_id, daysBefore: b.days, lastWeek: b.last }))
    .sort((a, b) => b.daysBefore - a.daysBefore || b.lastWeek.localeCompare(a.lastWeek));
}

// ───────────────────────── Día de partido ─────────────────────────

export type DayKind = "partido" | "despues" | "vispera" | "resto";
export const DAY_KIND_LABEL: Record<DayKind, string> = {
  vispera: "Víspera",
  partido: "Día de partido",
  despues: "Día siguiente",
  resto: "Resto de días",
};

/** Qué es cada día respecto a los partidos (si coincide, gana el día de partido, luego el siguiente). */
export function dayKind(day: string, matchDays: Set<string>): DayKind {
  if (matchDays.has(day)) return "partido";
  if (matchDays.has(addDays(day, -1))) return "despues";
  if (matchDays.has(addDays(day, 1))) return "vispera";
  return "resto";
}

export type DayKindStat = { kind: DayKind; days: number; avgPeople: number; top: { key: string; label: string; people: number }[] };

/**
 * Para cada tipo de día del periodo (de `from` a `today`): cuántos días hubo, personas distintas de media y las
 * 3 pantallas que más personas abrieron esos días (sin Inicio).
 */
export function matchdayStats(rows: UsageRow[], matchDays: Set<string>, from: string, today: string): DayKindStat[] {
  const kinds: DayKind[] = ["vispera", "partido", "despues", "resto"];
  const daysOf = new Map<DayKind, number>(kinds.map((k) => [k, 0]));
  for (let d = from; d <= today; d = addDays(d, 1)) daysOf.set(dayKind(d, matchDays), daysOf.get(dayKind(d, matchDays))! + 1);
  const people = new Map<string, Set<string>>(); // día → personas
  const areaPeople = new Map<DayKind, Map<string, Set<string>>>(kinds.map((k) => [k, new Map()]));
  for (const r of rows) {
    if (r.day < from || r.day > today || !AREA_BY_KEY.has(r.area)) continue;
    if (!people.has(r.day)) people.set(r.day, new Set());
    people.get(r.day)!.add(r.user_id);
    if (r.area === "inicio") continue;
    const m = areaPeople.get(dayKind(r.day, matchDays))!;
    if (!m.has(r.area)) m.set(r.area, new Set());
    m.get(r.area)!.add(`${r.day}|${r.user_id}`);
  }
  const sum = new Map<DayKind, number>(kinds.map((k) => [k, 0]));
  for (const [d, set] of people) sum.set(dayKind(d, matchDays), sum.get(dayKind(d, matchDays))! + set.size);
  return kinds.map((kind) => {
    const days = daysOf.get(kind)!;
    const top = [...areaPeople.get(kind)!]
      .map(([key, s]) => ({ key, label: AREA_BY_KEY.get(key)?.label ?? key, people: s.size }))
      .sort((a, b) => b.people - a.people || a.label.localeCompare(b.label, "es"))
      .slice(0, 3);
    return { kind, days, avgPeople: days ? sum.get(kind)! / days : 0, top };
  });
}

// ───────────────────────── Convocatorias ─────────────────────────

export type CallupRow = {
  match_id: string;
  player_id: string;
  reply: "pending" | "yes" | "no" | "maybe";
  replied_at: string | null;
  replied_by: string | null;
  created_at: string;
};
export type CallupMatch = { id: string; match_date: string; callup_published_at: string | null };

/** Cuándo llegó la respuesta, contado en días antes del partido (los recordatorios salen 2 días antes, la víspera y el día). */
export type ReplyWhen = "pronto" | "dos_dias" | "vispera" | "dia" | "tarde";
export const REPLY_WHEN_LABEL: Record<ReplyWhen, string> = {
  pronto: "Más de 2 días antes",
  dos_dias: "2 días antes",
  vispera: "La víspera",
  dia: "El día del partido",
  tarde: "Después del partido",
};

export type CallupPlayerStat = {
  player_id: string;
  callups: number;
  self: number;
  byStaff: number;
  unanswered: number;
  /** Horas de media desde que se publicó hasta que contestó él (null si nunca contestó él). */
  avgHours: number | null;
};

export type CallupInsights = {
  matches: number;
  total: number;
  self: number;
  byStaff: number;
  unanswered: number;
  when: Record<ReplyWhen, number>;
  players: CallupPlayerStat[];
};

/**
 * Cómo se han contestado las convocatorias publicadas: quién contesta (él mismo o un gestor por él), cuándo
 * (días antes del partido, para ver si los recordatorios sirven), quién no contesta y cuánto tarda cada uno.
 * `userOf` da la cuenta de la app de cada jugador (los que no tienen cuenta solo pueden contestar por un gestor).
 * `dayOf` convierte una fecha y hora en el día de Madrid.
 */
export function callupInsights(
  callups: CallupRow[],
  matches: CallupMatch[],
  userOf: Map<string, string | null>,
  dayOf: (iso: string) => string,
): CallupInsights {
  const byId = new Map(matches.filter((m) => m.callup_published_at).map((m) => [m.id, m]));
  const when: Record<ReplyWhen, number> = { pronto: 0, dos_dias: 0, vispera: 0, dia: 0, tarde: 0 };
  const per = new Map<string, CallupPlayerStat & { hours: number[] }>();
  const used = new Set<string>();
  let total = 0, self = 0, byStaff = 0, unanswered = 0;
  for (const c of callups) {
    const m = byId.get(c.match_id);
    if (!m) continue;
    used.add(m.id);
    total++;
    let p = per.get(c.player_id);
    if (!p) per.set(c.player_id, (p = { player_id: c.player_id, callups: 0, self: 0, byStaff: 0, unanswered: 0, avgHours: null, hours: [] }));
    p.callups++;
    if (c.reply === "pending" || !c.replied_at) {
      unanswered++;
      p.unanswered++;
      continue;
    }
    const own = !!c.replied_by && c.replied_by === userOf.get(c.player_id);
    if (own) {
      self++;
      p.self++;
      // Desde que le llegó: la publicación o, si entró después en la convocatoria (fichaje), desde entonces
      const start = Math.max(Date.parse(m.callup_published_at!), Date.parse(c.created_at));
      p.hours.push(Math.max(0, (Date.parse(c.replied_at) - start) / 3_600_000));
    } else {
      byStaff++;
      p.byStaff++;
    }
    const before = daysBetween(dayOf(c.replied_at), m.match_date);
    when[before > 2 ? "pronto" : before === 2 ? "dos_dias" : before === 1 ? "vispera" : before === 0 ? "dia" : "tarde"]++;
  }
  const players = [...per.values()]
    .map(({ hours, ...p }) => ({ ...p, avgHours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null }))
    // Primero los que más cuesta: sin contestar, luego contestados por un gestor, luego los más lentos
    .sort((a, b) =>
      b.unanswered / b.callups - a.unanswered / a.callups ||
      b.byStaff / b.callups - a.byStaff / a.callups ||
      (b.avgHours ?? -1) - (a.avgHours ?? -1));
  return { matches: used.size, total, self, byStaff, unanswered, when, players };
}

/** «3 h», «1 día y 4 h», «menos de 1 h». */
export function hoursText(h: number): string {
  if (h < 1) return "menos de 1 h";
  const r = Math.round(h);
  if (r < 24) return `${r} h`;
  const d = Math.floor(r / 24), rest = r % 24;
  return `${d} ${d === 1 ? "día" : "días"}${rest ? ` y ${rest} h` : ""}`;
}

// ───────────────────────── Avisos que se abren ─────────────────────────

export type PushLogRow = { id: number; title: string; tag: string | null; created_at: string; people: number; reached: number | null };
export type PushOpenRow = { log_id: number; user_id: string };

const PUSH_GROUPS: [RegExp, string][] = [
  [/^convocatoria-/, "Convocatorias"],
  [/^(partido|vestuario)-/, "Partidos"],
  [/^mvp-gala-/, "Gala del MVP"],
  [/^mvp-/, "MVP y notas"],
  [/^acta-/, "Actas"],
  [/^votacion-/, "Votaciones"],
  [/^la-voz-/, "La Voz"],
  [/^entrevista-/, "Entrevistas"],
  [/^cumple-/, "Cumpleaños"],
  [/^navidad-/, "Navidad"],
  [/^capsula/, "Cápsula del tiempo"],
  [/^rayos-oro/, "Gala Rayos de Oro"],
  [/^(campaign-|rifa-)/, "Sorteos"],
  [/^objetivo-/, "Objetivos"],
  [/^(liga|marcador)-/, "Liga"],
  [/^ayuda-acceso-/, "Acceso a la app"],
];
/** Tipo de aviso según su etiqueta. */
export function pushGroup(tag: string | null): string {
  for (const [re, label] of PUSH_GROUPS) if (tag && re.test(tag)) return label;
  return "Otros";
}

export type PushStat = { label: string; sent: number; reached: number; opened: number };

/**
 * Por tipo de aviso: cuántos han salido, a cuántas personas les llegaron (con los avisos activados) y cuántas
 * los abrieron. Solo cuentan los avisos con `reached` (desde la 4.69.0, que es cuando se empezó a contar).
 */
export function pushStats(logs: PushLogRow[], opens: PushOpenRow[]): { groups: PushStat[]; recent: (PushLogRow & { opened: number })[] } {
  const openedBy = new Map<number, Set<string>>();
  for (const o of opens) {
    if (!openedBy.has(o.log_id)) openedBy.set(o.log_id, new Set());
    openedBy.get(o.log_id)!.add(o.user_id);
  }
  const counted = logs.filter((l) => l.reached != null && l.reached > 0);
  const groups = new Map<string, PushStat>();
  for (const l of counted) {
    const label = pushGroup(l.tag);
    const g = groups.get(label) ?? { label, sent: 0, reached: 0, opened: 0 };
    g.sent++;
    g.reached += l.reached!;
    g.opened += Math.min(l.reached!, openedBy.get(l.id)?.size ?? 0);
    groups.set(label, g);
  }
  return {
    groups: [...groups.values()].sort((a, b) => b.reached - a.reached || a.label.localeCompare(b.label, "es")),
    recent: counted
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 15)
      .map((l) => ({ ...l, opened: Math.min(l.reached!, openedBy.get(l.id)?.size ?? 0) })),
  };
}

// ───────────────────────── Horas ─────────────────────────

export type HourRow = { day: string; hour: number; hits: number };
export const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Pantallas abiertas por día de la semana (0 = lunes) y hora (0-23), y el máximo para dar color. */
export function hourGrid(rows: HourRow[]): { grid: number[][]; max: number; total: number; peak: { weekday: number; hour: number } | null } {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  let total = 0;
  for (const r of rows) {
    const wd = (new Date(at(r.day)).getUTCDay() + 6) % 7;
    if (r.hour < 0 || r.hour > 23) continue;
    grid[wd][r.hour] += r.hits;
    total += r.hits;
  }
  let max = 0;
  let peak: { weekday: number; hour: number } | null = null;
  grid.forEach((row, wd) => row.forEach((v, h) => { if (v > max) { max = v; peak = { weekday: wd, hour: h }; } }));
  return { grid, max, total, peak };
}
