/**
 * 4.35.0 · Frases de los cumpleaños (puras, con pruebas): el aviso de la víspera y el
 * «partido de cumpleaños» de la previa. Cambian de un cumple a otro, pero siempre igual para el mismo.
 */
import { hash } from "./absurdo-texto.ts";

/** Largo máximo de una dedicatoria (como en la base de datos). */
export const WISH_MAX = 140;

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

const EVE_MATCH = [
  "Y hay partido. ¿Quién lleva la tarta al campo?",
  "Y encima hay partido: toca regalarle los tres puntos. La tarta, después.",
  "Con partido incluido. Que alguien se encargue de las velas, que el vestuario no se organiza solo.",
];
const EVE_PLAIN = [
  "Id calentando la felicitación, que mañana no hay excusa.",
  "¿Quién se encarga de la tarta? Que luego nadie se entera.",
  "Mañana un toque en Inicio y le llega. Las dedicatorias con gracia puntúan doble.",
];

/** El aviso de la víspera al resto del equipo. */
export function eveMessage(name: string, match: boolean, seed: string) {
  const pool = match ? EVE_MATCH : EVE_PLAIN;
  return { title: `🎂 Mañana cumple ${name}`, body: pool[hash(seed) % pool.length] };
}

/** La línea de la previa cuando alguien de la plantilla cumple años el día del partido. */
export function birthdayMatchLine(names: string[], today: boolean): string | null {
  if (!names.length) return null;
  const who = list(names);
  const verb = names.length === 1 ? "cumple" : "cumplen";
  return `${today ? "Hoy" : "Ese día"} ${verb} años ${who}. Toca regalar${names.length === 1 ? "le" : "les"} la victoria.`;
}
