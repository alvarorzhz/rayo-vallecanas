/** Votaciones (sí/no y, desde 4.43.0, de varias opciones): tipos y cálculos (sin dependencias de servidor, para poder probarlos). */

export type PollAudience = "all" | "player" | "admin";

export type Poll = {
  id: string;
  question: string;
  details: string | null;
  audience: PollAudience;
  anonymous: boolean;
  /** En directo (4.29.1): el recuento y quién ha votado qué se ven mientras está abierta. */
  live: boolean;
  closes_at: string;
  created_at: string;
  reminded_at: string | null;
  open: boolean;
  created_by_name: string | null;
  /** Votos emitidos (siempre se sabe cuántos). */
  votes: number;
  /** Recuento: null mientras está abierta si no es en directo (salvo para quien gestiona). */
  yes: number | null;
  no: number | null;
  /** Personas a las que va dirigida (activas). */
  eligible: number;
  my_vote: boolean | null;
  can_vote: boolean;
  /** 4.43.0 · Opciones (null = sí/no). */
  options?: string[] | null;
  /** 4.43.0 · Votos de cada opción, en el mismo orden (null cuando no se puede ver el recuento o es de sí/no). */
  tally?: number[] | null;
  /** 4.43.0 · La opción que eligió esta persona (posición desde 0). */
  my_choice?: number | null;
  /** Quién ha votado qué, el último primero (null si es secreta, o si está abierta y no es en directo). */
  voters: { name: string; vote: boolean | null; choice?: number | null; avatar_url: string | null; voted_at?: string }[] | null;
  /** Quién falta por votar: solo para gestores y si no es secreta. */
  missing: string[] | null;
};

export const AUDIENCE_LABEL: Record<PollAudience, string> = {
  all: "Todo el equipo",
  player: "Jugadores",
  admin: "Gestores",
};

/** Duraciones que se ofrecen al lanzarla (en horas). */
export const DURATIONS: { hours: number; label: string }[] = [
  { hours: 1, label: "1 hora" },
  { hours: 3, label: "3 horas" },
  { hours: 12, label: "12 horas" },
  { hours: 24, label: "1 día" },
  { hours: 48, label: "2 días" },
  { hours: 72, label: "3 días" },
  { hours: 168, label: "1 semana" },
];

/** Hora de cierre: o bien «ahora + duración», o bien una fecha y hora concretas (hora de Madrid). */
export function closesAt(input: { hours?: number | null; until?: string | null }, now = new Date()): Date | null {
  if (input.until) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input.until);
    if (!m) return null;
    const [, y, mo, d, h, mi] = m.map(Number);
    return madridToUtc(y, mo, d, h, mi);
  }
  const h = Number(input.hours);
  if (!Number.isFinite(h) || h <= 0) return null;
  return new Date(now.getTime() + h * 3600_000);
}

/** Fecha y hora de Madrid → instante UTC (tiene en cuenta el horario de verano). */
export function madridToUtc(y: number, mo: number, d: number, h: number, mi: number): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (t: number) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).reduce<Record<string, number>>((a, x) => (x.type === "literal" ? a : { ...a, [x.type]: Number(x.value) }), {});
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  return new Date(guess - offset(guess - offset(guess)));
}

/** Límites al lanzarla: al menos 15 minutos y como mucho 30 días. */
export function checkClose(at: Date | null, now = new Date()): string | null {
  if (!at || Number.isNaN(at.getTime())) return "Elige cuándo se cierra";
  if (at.getTime() - now.getTime() < 15 * 60_000) return "La votación tiene que durar al menos 15 minutos";
  if (at.getTime() - now.getTime() > 30 * 24 * 3600_000) return "Como mucho puede durar 30 días";
  return null;
}

/** «Quedan 2 h 10 min», «Quedan 3 días», «Cerrada». */
export function timeLeft(closes: string | Date, now = new Date()): string {
  const ms = new Date(closes).getTime() - now.getTime();
  if (ms <= 0) return "Cerrada";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `Quedan ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) {
    const rest = min % 60;
    return rest ? `Quedan ${h} h ${rest} min` : `Quedan ${h} h`;
  }
  const d = Math.round(h / 24);
  return `Quedan ${d} ${d === 1 ? "día" : "días"}`;
}

export type Outcome = "yes" | "no" | "tie" | "none";

/** Resultado: porcentajes (sobre los votos), participación y quién gana. */
export function results(p: Pick<Poll, "yes" | "no" | "eligible"> & { votes?: number }) {
  const yes = p.yes ?? 0, no = p.no ?? 0;
  const counted = yes + no;
  const votes = p.votes ?? counted;
  const yesPct = counted ? Math.round((yes / counted) * 100) : 0;
  const outcome: Outcome = !counted ? "none" : yes > no ? "yes" : no > yes ? "no" : "tie";
  return {
    votes,
    /** ¿Se puede enseñar el recuento? */
    tally: p.yes !== null && p.no !== null,
    yesPct,
    noPct: counted ? 100 - yesPct : 0,
    turnout: p.eligible ? Math.min(100, Math.round((votes / p.eligible) * 100)) : 0,
    outcome,
  };
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  yes: "Gana el SÍ",
  no: "Gana el NO",
  tie: "Empate",
  none: "Nadie votó",
};

/* ---------- 4.43.0 · Varias opciones ---------- */

export const MAX_OPTIONS = 6;

/**
 * Limpia las opciones escritas al lanzar la votación: quita las vacías y comprueba que haya
 * de 2 a 6, de 60 letras como mucho y sin repetir. Devuelve la lista o el error.
 */
export function cleanOptions(raw: unknown[]): { options: string[] } | { error: string } {
  const options = raw.map((o) => String(o ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (options.length < 2) return { error: "Escribe al menos dos opciones" };
  if (options.length > MAX_OPTIONS) return { error: `Como mucho ${MAX_OPTIONS} opciones` };
  if (options.some((o) => o.length > 60)) return { error: "Cada opción puede tener como mucho 60 letras" };
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { error: "Hay dos opciones iguales" };
  return { options };
}

/** Nombre de la opción elegida (o «Sí» / «No» en las de sí/no). */
export function choiceLabel(p: Pick<Poll, "options">, v: { vote?: boolean | null; choice?: number | null }): string {
  if (p.options?.length) return v.choice != null ? p.options[v.choice] ?? "?" : "?";
  return v.vote ? "Sí" : "No";
}

/** Resultado de una votación de varias opciones: votos y porcentaje de cada una, y cuál gana. */
export function optionResults(p: Pick<Poll, "options" | "tally" | "eligible"> & { votes?: number }) {
  const options = p.options ?? [];
  const counts = options.map((_, i) => p.tally?.[i] ?? 0);
  const counted = counts.reduce((a, b) => a + b, 0);
  const votes = p.votes ?? counted;
  const top = counted ? Math.max(...counts) : 0;
  const winners = counted ? counts.map((c, i) => (c === top ? i : -1)).filter((i) => i >= 0) : [];
  return {
    votes,
    tally: Array.isArray(p.tally),
    rows: options.map((label, i) => ({ label, count: counts[i], pct: counted ? Math.round((counts[i] / counted) * 100) : 0, winner: winners.includes(i) })),
    winners,
    turnout: p.eligible ? Math.min(100, Math.round((votes / p.eligible) * 100)) : 0,
  };
}

/** «Gana «Viernes 19»», «Empate: Viernes y Sábado», «Nadie votó». */
export function optionOutcome(p: Pick<Poll, "options" | "tally" | "eligible">): string {
  const r = optionResults(p);
  if (!r.winners.length) return "Nadie votó";
  if (r.winners.length === 1) return `Gana «${r.rows[r.winners[0]].label}»`;
  return `Empate: ${r.winners.map((i) => r.rows[i].label).join(" y ")}`;
}

/** «ahora», «hace 5 min», «hace 2 h», «hace 3 días»: cuándo votó cada uno en las votaciones en directo. */
export function ago(at: string | Date, now = new Date()): string {
  const min = Math.floor((now.getTime() - new Date(at).getTime()) / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

/** Texto para compartir el resultado por WhatsApp. */
export function shareText(p: Poll): string {
  if (p.options?.length) {
    const o = optionResults(p);
    return [
      `${p.open ? "🗳️ Votación abierta" : `🗳️ Resultado: ${optionOutcome(p)}`} · Rayo Vallecañas ⚡`,
      `«${p.question}»`,
      ...(o.tally ? o.rows.map((r) => `${r.winner && !p.open ? "🏆" : "▪️"} ${r.label}: ${r.count} (${r.pct} %)`) : []),
      `Han votado ${o.votes} de ${p.eligible}.`,
    ].join("\n");
  }
  const r = results(p);
  const head = p.open ? "🗳️ Votación abierta" : `🗳️ Resultado: ${OUTCOME_LABEL[r.outcome]}`;
  return [
    `${head} · Rayo Vallecañas ⚡`,
    `«${p.question}»`,
    r.tally ? `✅ Sí: ${p.yes} (${r.yesPct} %) · ❌ No: ${p.no} (${r.noPct} %)` : null,
    `Han votado ${r.votes} de ${p.eligible}.`,
  ].filter(Boolean).join("\n");
}
