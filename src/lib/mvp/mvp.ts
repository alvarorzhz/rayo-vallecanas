/** Votación del MVP de cada partido: tipos y cálculos (sin dependencias de servidor, para poder probarlos). */
import { madridToUtc } from "../votaciones/polls.ts";
import { madridDay } from "../comun/dates.ts";

export type MvpBoard = {
  match_id: string;
  closes_at: string;
  /** Aún se puede votar. */
  open: boolean;
  /** Ya se hizo el recuento. */
  counted: boolean;
  winner_id: string | null;
  /** Empate sin resolver: lo decide un gestor entre estos. */
  tie_ids: string[] | null;
  /** El ganador lo eligió un gestor (por empate o porque nadie votó). */
  picked: boolean;
  /** Cuántas personas han votado. */
  voters: number;
  /** Personas activas que pueden votar. */
  eligible: number;
  my_vote: string | null;
  /** Mi ficha de jugador (no me puedo votar). */
  my_player_id: string | null;
  /** Votos de cada candidato: solo cuando se ha cerrado. */
  tally: Record<string, number> | null;
  candidates: string[];
};


/** 4.37.1 · Horas mínimas de votación: con menos (acta pasadas las 18:00), se vota hasta el día siguiente. Antes eran 2. */
export const MVP_MIN_HOURS = 6;

/**
 * Cierre de la votación: las 23:59 (hora de Madrid) del día en que se abre.
 * Si quedan menos de 6 horas (el acta sale pasadas las 18:00), dura hasta las 23:59 del día siguiente.
 */
export function mvpClosesAt(now = new Date()): Date {
  const end = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(madridToUtc(y, m, d, 23, 59).getTime() + 59_000);
  };
  const today = end(madridDay(now));
  if (today.getTime() - now.getTime() >= MVP_MIN_HOURS * 3600_000) return today;
  return end(madridDay(new Date(today.getTime() + 3600_000)));
}

/** «hasta las 23:59» o «hasta mañana a las 23:59». */
export function untilLabel(closes: string | Date, now = new Date()): string {
  const c = new Date(closes);
  return madridDay(c) === madridDay(now) ? "hasta las 23:59" : "hasta mañana a las 23:59";
}

/** Clasificación de la votación cerrada: de más a menos votos (los que no tienen votos, fuera). */
export function ranking(b: Pick<MvpBoard, "tally" | "candidates">): { id: string; votes: number }[] {
  if (!b.tally) return [];
  return b.candidates
    .map((id) => ({ id, votes: b.tally?.[id] ?? 0 }))
    .filter((r) => r.votes > 0)
    .sort((a, z) => z.votes - a.votes);
}

/** Situación de la votación para la interfaz. */
export function mvpStage(b: MvpBoard): "open" | "counting" | "winner" | "tie" | "empty" {
  if (b.open) return "open";
  if (!b.counted) return "counting";
  if (b.winner_id) return "winner";
  return b.tie_ids?.length ? "tie" : "empty";
}

export const votesLabel = (n: number) => `${n} ${n === 1 ? "voto" : "votos"}`;

/** Días tras el cierre en los que la gala del MVP aún sale sola al entrar. */
export const GALA_DAYS = 4;

/** ¿Sale sola la gala? Solo con ganador y en los días siguientes al cierre. */
export function galaFresh(b: Pick<MvpBoard, "counted" | "winner_id" | "closes_at">, now = new Date()): boolean {
  if (!b.counted || !b.winner_id) return false;
  const ago = now.getTime() - new Date(b.closes_at).getTime();
  return ago >= -86400_000 && ago <= GALA_DAYS * 86400_000;
}

/* ---------- 4.38.8 · Palancas del superadministrador ---------- */

/** Como mucho, una votación del MVP puede quedarse abierta 7 días desde ahora. */
export const MVP_MAX_DAYS = 7;

/** Nueva hora de cierre (reabrir o cambiarla): al menos 15 minutos desde ahora y como mucho 7 días. */
export function checkMvpClose(at: Date | null, now = new Date()): string | null {
  if (!at || Number.isNaN(at.getTime())) return "Elige el día y la hora de cierre";
  const ms = at.getTime() - now.getTime();
  if (ms < 15 * 60_000) return "La hora de cierre tiene que ser dentro de 15 minutos o más";
  if (ms > MVP_MAX_DAYS * 86400_000) return `Como mucho, ${MVP_MAX_DAYS} días desde ahora`;
  return null;
}

const inputFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Instante → valor de un <input type="datetime-local"> en hora de Madrid («2026-11-29T23:59»). */
export function madridInput(at: Date | string): string {
  return inputFmt.format(new Date(at)).replace(" ", "T").slice(0, 16);
}

/** Atajos para elegir la hora de cierre (hora de Madrid, para el campo de fecha). */
export function closeShortcuts(now = new Date()): { label: string; value: string }[] {
  const end = (day: string) => { const [y, m, d] = day.split("-").map(Number); return madridToUtc(y, m, d, 23, 59); };
  const today = end(madridDay(now));
  const tomorrow = end(madridDay(new Date(today.getTime() + 3600_000)));
  const out = [
    { label: "+1 hora", at: new Date(now.getTime() + 3600_000) },
    { label: "+3 horas", at: new Date(now.getTime() + 3 * 3600_000) },
    { label: "Hoy a las 23:59", at: today },
    { label: "Mañana a las 23:59", at: tomorrow },
  ];
  return out.filter((s) => !checkMvpClose(s.at, now)).map((s) => ({ label: s.label, value: madridInput(s.at) }));
}

/** Desde esta versión la gala se marca como vista por partido Y hora de cierre: al repetirla o al reabrir y volver a cerrar, sale otra vez. */
export const GALA_STAMP_SINCE = "2026-11-30T00:00:00Z";

/**
 * ¿Ya vio esta gala? `seen` es la lista guardada en el móvil. Antes de 4.38.8 se guardaba solo el partido:
 * esas marcas valen para las galas de antes, para que no le salga a nadie otra vez al actualizar.
 */
export function galaSeen(seen: string[], matchId: string, stamp?: string | null): boolean {
  if (!stamp) return seen.includes(matchId);
  if (seen.includes(`${matchId}@${stamp}`)) return true;
  return seen.includes(matchId) && new Date(stamp).getTime() < new Date(GALA_STAMP_SINCE).getTime();
}
export const galaKey = (matchId: string, stamp?: string | null) => (stamp ? `${matchId}@${stamp}` : matchId);

/** 4.65.0 · Hora de Madrid a la que sale el recordatorio de votar (la noche antes del cierre). */
export const MVP_REMIND_HOUR = 23;
/** 4.65.0 · Si la votación se abrió hace menos de esto, no se recuerda (acaba de llegar el aviso de «Vota al MVP»). */
export const MVP_REMIND_MIN_AGE_HOURS = 3;

const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" });
/** Hora (0-23) en Madrid. */
export const madridHour = (at: Date) => Number(hourFmt.format(at));

/**
 * 4.65.0 · ¿Toca recordar esta votación ahora? Sí si son las 23:xx en Madrid, sigue abierta y cierra
 * mañana (en Madrid), y no se acaba de abrir. Vercel (plan gratis) lanza la tarea en algún momento de
 * esa hora, por eso se mira la hora y no el minuto.
 */
export function mvpRemindDue(
  p: { closes_at: string; created_at: string; closed_at?: string | null },
  now = new Date(),
): boolean {
  if (p.closed_at) return false;
  if (madridHour(now) !== MVP_REMIND_HOUR) return false;
  const closes = new Date(p.closes_at);
  if (closes.getTime() <= now.getTime()) return false;
  if (madridDay(closes) !== madridDay(new Date(now.getTime() + 2 * 3600_000))) return false;
  return now.getTime() - new Date(p.created_at).getTime() >= MVP_REMIND_MIN_AGE_HOURS * 3600_000;
}

/**
 * 4.65.0 · Etiqueta del recordatorio (en el móvil y en el registro de avisos, para no mandarlo dos veces).
 * Lleva el día de cierre: si se reabre la votación para otro día, se puede volver a recordar.
 */
export const mvpRemindTag = (matchId: string, closesAt: string) => `mvp-recordatorio-${matchId}-${madridDay(new Date(closesAt))}`;
