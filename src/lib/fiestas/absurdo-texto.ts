/** Piezas de texto que comparten los datos absurdos (partidos, cuentas y cumpleaños). Puro. */

/** Un número siempre igual para el mismo texto: para elegir «al azar» sin que cambie al recargar. */
export function hash(s: string) {
  let x = 0;
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x;
}

/** Como hash, pero bien revuelto: sirve para ordenar una lista de forma distinta para cada persona (con hash a secas saldría casi el mismo orden). */
export function shuffle(s: string) {
  let x = hash(s);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** Elige uno de la lista, siempre el mismo para el mismo texto. */
export const pickBy = <T>(list: readonly T[], seed: string): T => list[hash(seed) % list.length];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** 0,8 · 1 · 1,5 (con coma y sin «,0»). */
export const dec = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");
/** 1200 → «1.200» */
export const mil = (x: number) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
/** Solo las letras (con tildes y eñes). */
export const letters = (s: string) => s.replace(/[^\p{L}]/gu, "");
/** Sin tildes y en mayúsculas, para comparar iniciales. */
export const bare = (s: string) => letters(s).normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
/** Quita los emojis y espacios de sobra: Don Rayo lo dice en voz alta. */
export const plain = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}\u{FE0F}]/gu, "").replace(/\s+/g, " ").trim();
