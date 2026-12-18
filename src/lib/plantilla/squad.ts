import { madridDay } from "../comun/dates.ts";
export type SquadStatus = "active" | "injured" | "away" | "left";
export type Foot = "right" | "left" | "both";
export type Line = "GK" | "DEF" | "MID" | "FWD";

export type Player = {
  id: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  photo_url: string | null;
  foot: Foot | null;
  height_cm: number | null;
  joined_club_on: string | null;
  user_id: string | null;
  created_at: string;
};

export type Membership = {
  id: string;
  player_id: string;
  season: string;
  number: number | null;
  position: string;
  status: SquadStatus;
  armband: "captain" | "vice" | null;
  joined_on: string | null;
  left_on: string | null;
} & Stats;

/** Estadísticas de una temporada (las apuntan los gestores; en la fase 4 saldrán de las actas). */
export type Stats = {
  apps: number;
  starts: number;
  goals: number;
  assists: number;
  yellows: number;
  reds: number;
  mvps: number;
  conceded: number;
  clean_sheets: number;
};
export const STAT_KEYS = ["apps", "starts", "goals", "assists", "yellows", "reds", "mvps", "conceded", "clean_sheets"] as const;
export const STAT_LABEL: Record<keyof Stats, { short: string; long: string }> = {
  apps: { short: "PJ", long: "Partidos jugados" },
  starts: { short: "TIT", long: "De titular" },
  goals: { short: "GOL", long: "Goles" },
  assists: { short: "ASI", long: "Asistencias" },
  yellows: { short: "TA", long: "Tarjetas amarillas" },
  reds: { short: "TR", long: "Tarjetas rojas" },
  mvps: { short: "MVP", long: "Mejor del partido" },
  conceded: { short: "GC", long: "Goles encajados" },
  clean_sheets: { short: "P0", long: "Porterías a cero" },
};
/** Las seis estadísticas del cromo: los porteros cambian goles y asistencias por porterías a cero y encajados. */
export const cardStats = (line: Line): (keyof Stats)[] =>
  line === "GK" ? ["apps", "clean_sheets", "conceded", "mvps", "yellows", "reds"] : ["apps", "goals", "assists", "mvps", "yellows", "reds"];

export function sumStats(rows: Stats[]): Stats {
  const t = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Stats;
  for (const r of rows) for (const k of STAT_KEYS) t[k] += r[k] ?? 0;
  return t;
}
/** "0,75" (dos decimales como mucho). */
export const ratio = (a: number, b: number) => (b ? (Math.round((a / b) * 100) / 100).toString().replace(".", ",") : "–");

export type PlayerPrivate = {
  player_id: string;
  birth_date: string | null;
  phone: string | null;
  email: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  sport_notes: string | null;
  internal_notes: string | null;
};

/** Jugador con su ficha de la temporada que se está viendo. */
export type RosterEntry = Membership & { player: Player };

/** Posiciones de fútbol 7 (abreviaturas habituales), agrupadas por línea y en orden de campo. */
export const POSITIONS: { code: string; label: string; line: Line }[] = [
  { code: "POR", label: "Portero", line: "GK" },
  { code: "LD", label: "Lateral derecho", line: "DEF" },
  { code: "DFC", label: "Central", line: "DEF" },
  { code: "LI", label: "Lateral izquierdo", line: "DEF" },
  { code: "MCD", label: "Pivote", line: "MID" },
  { code: "MD", label: "Banda derecha", line: "MID" },
  { code: "MI", label: "Banda izquierda", line: "MID" },
  { code: "MCO", label: "Mediapunta", line: "MID" },
  { code: "DC", label: "Delantero centro", line: "FWD" },
];
export const POSITION_LABEL: Record<string, string> = Object.fromEntries(POSITIONS.map((p) => [p.code, p.label]));
export const lineOf = (code: string): Line => POSITIONS.find((p) => p.code === code)?.line ?? "MID";

export const LINES: { key: Line; label: string; plural: string; slug: string }[] = [
  { key: "GK", label: "Portero", plural: "Porteros", slug: "porteros" },
  { key: "DEF", label: "Defensa", plural: "Defensas", slug: "defensas" },
  { key: "MID", label: "Centrocampista", plural: "Centrocampistas", slug: "medios" },
  { key: "FWD", label: "Delantero", plural: "Delanteros", slug: "delanteros" },
];
export const LINE_LABEL = Object.fromEntries(LINES.map((l) => [l.key, l.label])) as Record<Line, string>;
export const lineFromSlug = (s?: string | null) => LINES.find((l) => l.slug === s)?.key ?? null;

/** Color de cada línea (el código de color habitual en las apps de fútbol). */
export const LINE_TONE: Record<Line, { chip: string; dot: string; hex: string }> = {
  GK: { chip: "bg-amber-400 text-negro", dot: "bg-amber-400", hex: "#F59E0B" },
  DEF: { chip: "bg-sky-700 text-white", dot: "bg-sky-600", hex: "#0284C7" },
  MID: { chip: "bg-emerald-700 text-white", dot: "bg-emerald-600", hex: "#059669" },
  FWD: { chip: "bg-rojo text-white", dot: "bg-rojo", hex: "#D20D17" },
};

export const STATUSES: { key: SquadStatus; label: string; slug: string }[] = [
  { key: "active", label: "Activo", slug: "activos" },
  { key: "injured", label: "Lesionado", slug: "lesionados" },
  { key: "away", label: "Baja temporal", slug: "baja-temporal" },
  { key: "left", label: "Baja definitiva", slug: "bajas" },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label])) as Record<SquadStatus, string>;
export const statusFromSlug = (s?: string | null) => STATUSES.find((x) => x.slug === s)?.key ?? null;
export const STATUS_TONE: Record<SquadStatus, string> = {
  active: "bg-green-100 text-green-800",
  injured: "bg-red-100 text-rojo-oscuro",
  away: "bg-amber-100 text-amber-800",
  left: "bg-black/10 text-negro/60",
};

export const FOOT_LABEL: Record<Foot, string> = { right: "Diestro", left: "Zurdo", both: "Ambidiestro" };
export const ARMBAND_LABEL = { captain: "Capitán", vice: "Segundo capitán" } as const;

export const fullName = (p: Pick<Player, "first_name" | "last_name">) => `${p.first_name} ${p.last_name}`.trim();
/** Nombre corto para la camiseta y los cromos: el apodo o el primer apellido. */
export const shirtName = (p: Pick<Player, "first_name" | "last_name" | "nickname">) =>
  p.nickname?.trim() || p.last_name.split(/\s+/)[0] || p.first_name;

export function ageOf(birth: string | null | undefined, on = new Date()): number | null {
  if (!birth) return null;
  const [y, m, d] = birth.split("-").map(Number);
  const [ty, tm, td] = madridDay(on).split("-").map(Number); // el día de hoy en Madrid, no en el servidor
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age--;
  return age;
}

const LINE_ORDER: Record<Line, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

/** Orden de la plantilla: por línea (portero → delantero), luego dorsal y nombre. */
export function sortRoster<T extends { position: string; number: number | null; player: Player }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      LINE_ORDER[lineOf(a.position)] - LINE_ORDER[lineOf(b.position)] ||
      (a.number ?? 100) - (b.number ?? 100) ||
      fullName(a.player).localeCompare(fullName(b.player), "es"),
  );
}

/** Cómo se ordenan los cromos de la plantilla. */
export type SquadOrder = "lineas" | "dorsal" | "goles" | "partidos";
export const SQUAD_ORDERS: { key: SquadOrder; label: string }[] = [
  { key: "lineas", label: "Por líneas" },
  { key: "dorsal", label: "Dorsal" },
  { key: "goles", label: "Goles" },
  { key: "partidos", label: "Partidos" },
];
export const orderFromSlug = (s?: string | null): SquadOrder => SQUAD_ORDERS.find((o) => o.key === s)?.key ?? "lineas";

/**
 * Ordena la plantilla. «Por líneas» es el orden de siempre (portero → delantero y dorsal);
 * «Goles» desempata por asistencias y «Partidos» por goles; al final, por dorsal.
 */
export function orderRoster<T extends { position: string; number: number | null; player: Player; goals: number; assists: number; apps: number }>(rows: T[], order: SquadOrder): T[] {
  const base = sortRoster(rows);
  const dorsal = (a: T, b: T) => (a.number ?? 100) - (b.number ?? 100) || fullName(a.player).localeCompare(fullName(b.player), "es");
  if (order === "dorsal") return [...base].sort(dorsal);
  if (order === "goles") return [...base].sort((a, b) => b.goals - a.goals || b.assists - a.assists || dorsal(a, b));
  if (order === "partidos") return [...base].sort((a, b) => b.apps - a.apps || b.goals - a.goals || dorsal(a, b));
  return base;
}

/** La plantilla repartida por líneas, en orden de campo. Las líneas vacías no salen. */
export function groupByLine<T extends { position: string; number: number | null; player: Player }>(rows: T[]): { line: (typeof LINES)[number]; rows: T[] }[] {
  const sorted = sortRoster(rows);
  return LINES.map((line) => ({ line, rows: sorted.filter((r) => lineOf(r.position) === line.key) })).filter((g) => g.rows.length > 0);
}

/** Temporada en la URL: "2026/27" <-> "2026-27". */
export const seasonSlug = (s: string) => s.replace("/", "-");
export const seasonFromSlug = (s?: string | null) => (s && /^\d{4}-\d{2}$/.test(s) ? s.replace("-", "/") : null);

/** "2026/27" -> "2027/28" */
export const nextSeason = (s: string) => {
  const y = Number(s.slice(0, 4)) + 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
};
/**
 * 4.31.2 · ¿Toca preparar la temporada siguiente? De junio a agosto (la temporada cambia el 1 de septiembre;
 * en septiembre, la temporada nueva vacía ya ofrece copiarla de la anterior). `today` es "AAAA-MM-DD".
 */
export const preparingTime = (today: string) => {
  const m = Number(today.slice(5, 7));
  return m >= 6 && m <= 8;
};
/** "2026/27" -> "2025/26" */
export const prevSeason = (s: string) => {
  const y = Number(s.slice(0, 4)) - 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
};

// ---------------------------------------------------------------- Documentos
export type DocKind = "dni" | "federation" | "medical" | "authorization" | "insurance" | "other";
export type PlayerDocument = {
  id: string;
  player_id: string;
  kind: DocKind;
  title: string | null;
  file_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  expires_on: string | null;
  uploaded_by: string;
  created_at: string;
};
export const DOC_KINDS: { key: DocKind; label: string; short: string }[] = [
  { key: "dni", label: "DNI o pasaporte", short: "DNI" },
  { key: "federation", label: "Ficha federativa", short: "Ficha" },
  { key: "medical", label: "Certificado médico", short: "Médico" },
  { key: "authorization", label: "Autorización (imagen, menores…)", short: "Autoriz." },
  { key: "insurance", label: "Seguro deportivo", short: "Seguro" },
  { key: "other", label: "Otro documento", short: "Otro" },
];
export const DOC_KIND_LABEL = Object.fromEntries(DOC_KINDS.map((d) => [d.key, d.label])) as Record<DocKind, string>;
/** Documentos que conviene que tenga cada jugador (para avisar de los que faltan). */
export const DOC_REQUIRED: DocKind[] = ["dni", "federation", "medical"];
export const DOC_MAX_BYTES = 5 * 1024 * 1024;
export const DOC_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Estado de caducidad: vencido, vence en 30 días o en regla. */
export function docExpiry(expires: string | null, today = madridDay()): "expired" | "soon" | "ok" | null {
  if (!expires) return null;
  if (expires < today) return "expired";
  const soon = new Date(`${today}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 30);
  return expires <= soon.toISOString().slice(0, 10) ? "soon" : "ok";
}
export const fileSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

// ---------------------------------------------------------------- Cuotas
export type FeePlan = { season: string; amount_cents: number; due_on: string | null; notes: string | null };
export type FeeOverride = { season: string; player_id: string; amount_cents: number; reason: string | null };
export type FeePayment = { id: string; player_id: string; fee_season: string; amount_cents: number; op_date: string; method: string; voided_at: string | null };
export type FeeStatus = "paid" | "partial" | "pending" | "exempt" | "none";

/** Cuota de un jugador en una temporada: la suya propia o la general. */
export function feeOf(plan: FeePlan | null, override: FeeOverride | null | undefined) {
  const due = override ? override.amount_cents : plan ? plan.amount_cents : null;
  return due;
}
export function feeStatus(due: number | null, paid: number): FeeStatus {
  if (due == null) return paid > 0 ? "paid" : "none";
  if (due === 0) return "exempt";
  if (paid >= due) return "paid";
  return paid > 0 ? "partial" : "pending";
}
export const FEE_STATUS_LABEL: Record<FeeStatus, string> = { paid: "Pagada", partial: "A medias", pending: "Pendiente", exempt: "Exento", none: "Sin cuota" };
export const FEE_STATUS_TONE: Record<FeeStatus, string> = {
  paid: "bg-green-100 text-green-800",
  partial: "bg-amber-100 text-amber-800",
  pending: "bg-red-100 text-rojo",
  exempt: "bg-sky-100 text-sky-800",
  none: "bg-gris text-negro/60",
};
