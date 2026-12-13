/**
 * Fechas en la hora del club. Todo lo que dependa de «qué día es hoy» pasa por aquí,
 * para que el servidor (en UTC) y Madrid no discrepen cerca de la medianoche.
 */
const CLUB_TZ = "Europe/Madrid";

const dayFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: CLUB_TZ });

/** Día de Madrid (AAAA-MM-DD) de un instante; sin argumento, hoy. */
export const madridDay = (at: Date = new Date()): string => dayFmt.format(at);

/** Fecha de hoy en Madrid, en formato AAAA-MM-DD. */
export const today = () => madridDay();

/** 4.65.2 · Fecha y hora de Madrid → instante UTC (salió de votaciones/polls.ts). */
export function madridToUtc(y: number, mo: number, d: number, h: number, mi: number): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (t: number) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).reduce<Record<string, number>>((a, x) => (x.type === "literal" ? a : { ...a, [x.type]: Number(x.value) }), {});
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  return new Date(guess - offset(guess - offset(guess)));
}

/** 4.65.2 · Fecha y hora de Madrid como "2026-11-08 18:30" (salió de liga/result-watch.ts). */
export function madridNow(at: Date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/**
 * 4.65.3 · Formateador de textos en hora de Madrid (`es-ES` por defecto), para enseñar fechas y horas en pantalla:
 * `madridFormat({ day: "numeric", month: "short" }).format(fecha)`. Los cálculos van con madridDay / madridNow.
 */
export const madridFormat = (opts: Intl.DateTimeFormatOptions, locale = "es-ES") =>
  new Intl.DateTimeFormat(locale, { ...opts, timeZone: CLUB_TZ });
