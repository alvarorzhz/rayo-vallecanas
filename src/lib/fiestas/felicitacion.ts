/**
 * 5.9.0 · Felicitación de Navidad con tu cromo: el 24 y el 25 de diciembre, cada jugador tiene en Inicio una
 * tarjeta con su cromo (con el gorro sobre el marco) y una frase, lista para mandar. Puro, con pruebas.
 * Sorpresa: Novedades no la cuenta. Para probarla cualquier día: ?fiesta=navidad en Inicio (off la quita).
 */
import type { Line } from "../plantilla/squad.ts";
import { hash } from "./absurdo-texto.ts";
import { fiestaDe, madridParts } from "./fiestas.ts";

/** Año de la Navidad que se felicita, o null si hoy no toca. `forzada`: el valor de ?fiesta= o de su cookie. */
export function navidadDe(now: Date, forzada?: string | null): number | null {
  const { year, month } = madridParts(now);
  if (forzada === "navidad") return month >= 7 ? year : year - 1;
  return fiestaDe(now).saludos.some((s) => s.f === "navidad") ? year : null;
}

const PUESTO: Record<Line, (y: number) => string[]> = {
  GK: () => ["Que en estas fiestas solo se te cuelen los polvorones.", "Yo paro los balones. Lo del turrón ya no lo garantizo."],
  DEF: () => ["En Navidad tampoco pasa nadie. Bueno, los langostinos sí.", "Despejo balones, penas y bandejas de turrón."],
  MID: (y) => [`Que en ${y} te salgan todos los pases y ningún compromiso.`, "Reparto juego, abrazos y polvorones."],
  FWD: (y) => [`Que ${y} te llegue al pie y a puerta vacía.`, "En la mesa, como en el área: siempre al remate."],
};

/** Las frases entre las que elige cada uno: primero las de su puesto y luego las de todos. */
export function frasesNavidad(line: Line, year: number): string[] {
  const y = year + 1;
  return [
    ...PUESTO[line](y),
    "Menos palos, más goles y turrón para toda la grada.",
    `Te deseo un ${y} sin lesiones, sin tarjetas y con mucha sobremesa.`,
    "Que Papá Noel no te pille en fuera de juego.",
    `Paz, amor y tres puntos cada jornada de ${y}.`,
    "Entre polvorón y polvorón, acuérdate de calentar.",
    `Gracias por estar en mi equipo. Nos vemos en ${y}.`,
  ];
}

/** Con qué frase sale cada uno de entrada: no la misma para todos, pero siempre la misma para él ese año. */
export const fraseInicial = (playerId: string, year: number, total: number) => hash(`navidad-${year}-${playerId}`) % total;
