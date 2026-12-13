/**
 * 4.63.0 · Lo común de los buscadores (salió en 4.62.0 con el de Novedades): se compara sin tildes ni mayúsculas,
 * así que «jose» encuentra a «José» y «MUNOZ» a «Muñoz»; con varias palabras tienen que salir todas.
 */

/** Texto sin tildes ni mayúsculas. */
export const normalizeSearch = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Las palabras que se buscan (sin tildes, sin repetir, como mucho 6 y 60 letras en total). */
export function searchWords(q: string | null | undefined): string[] {
  const words = normalizeSearch((q ?? "").slice(0, 60)).split(/\s+/).filter(Boolean);
  return [...new Set(words)].slice(0, 6);
}

/** ¿Salen todas las palabras en alguno de estos textos (juntos)? Sin palabras, todo vale. */
export function matchesWords(words: string[], ...texts: (string | number | null | undefined)[]): boolean {
  if (!words.length) return true;
  const text = normalizeSearch(texts.filter((t) => t !== null && t !== undefined && t !== "").join(" "));
  return words.every((w) => text.includes(w));
}

/**
 * Como matchesWords, pero una palabra que es solo un número tiene que ser justo ese número (el dorsal, el número de la
 * rifa): «7» encuentra el 7 y no el 17 ni el 70. Los números largos (6 cifras o más) también valen si salen en
 * `longNumberTexts` (teléfonos): «655123» encuentra al comprador con ese teléfono.
 */
export function matchesWordsOrNumber(
  words: string[],
  number: number | string | null | undefined,
  texts: (string | number | null | undefined)[],
  longNumberTexts: (string | null | undefined)[] = [],
): boolean {
  if (!words.length) return true;
  const text = normalizeSearch(texts.filter((t) => t !== null && t !== undefined && t !== "").join(" "));
  const digits = longNumberTexts.filter(Boolean).map((t) => t!.replace(/\D/g, "")).join(" ");
  const num = number === null || number === undefined || number === "" ? null : String(Number(number));
  return words.every((w) => (/^\d+$/.test(w) ? String(Number(w)) === num || (w.length >= 6 && digits.includes(w)) : text.includes(w)));
}
