/**
 * 4.67.0 · Cuándo toca recordar la convocatoria a quien no ha contestado (lo usa /api/cron/convocatorias).
 * Pura y sin base de datos para poder probarla.
 *
 * · Dos días antes: «📋 El sábado hay partido: ¿vas?», solo si la convocatoria lleva publicada al menos 12 horas
 *   (si salió esa misma mañana ya les ha llegado el «¡Estás convocado!»).
 * · Víspera: «⏰ Mañana hay partido: ¿vas?».
 * · Día del partido: «⚽ Hoy jugamos: ¿vas?» (y «¡Hoy jugamos!» a los que van o dudan).
 * Como mucho uno al día por partido (marca callup_reminded_at), así que tres como máximo.
 */
export type CallupReminder = "two_days" | "eve" | "today";

/** Margen mínimo entre publicar la convocatoria y el aviso de dos días antes. */
export const TWO_DAYS_MIN_HOURS = 12;

const DAY_MS = 24 * 3600 * 1000;
/** Días entre dos fechas sin hora (AAAA-MM-DD), calculado a mediodía UTC. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);

export function callupReminderKind(
  m: { match_date: string; callup_published_at: string | null },
  today: string,
  now: Date = new Date(),
): CallupReminder | null {
  if (!m.callup_published_at) return null;
  const days = daysBetween(today, m.match_date);
  if (days === 0) return "today";
  if (days === 1) return "eve";
  if (days === 2) {
    const age = (now.getTime() - Date.parse(m.callup_published_at)) / 3600_000;
    return age >= TWO_DAYS_MIN_HOURS ? "two_days" : null;
  }
  return null;
}

const weekdayFmt = new Intl.DateTimeFormat("es-ES", { weekday: "long", timeZone: "UTC" });
/** «sábado» para una fecha sin hora. */
export const weekdayOf = (date: string) => weekdayFmt.format(new Date(`${date}T12:00:00Z`));

/** Días (AAAA-MM-DD) que mira el recordatorio: hoy, mañana y pasado. */
export const reminderDays = (today: string) =>
  [0, 1, 2].map((n) => new Date(Date.parse(`${today}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10));
