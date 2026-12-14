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

/**
 * 4.70.0 · Una palabra que parece un importe («25», «25,50», «25.5», «25€») en céntimos; si no, null.
 * «1.200» no vale (sería 1,20 o mil doscientos): se busca como texto.
 */
export function amountCents(word: string): number | null {
  const m = /^(\d{1,6})(?:[.,](\d{1,2}))?\s*€?$/.exec(word.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + (m[2] ? Number(m[2].padEnd(2, "0")) : 0);
}

/**
 * 4.70.0 · Filtros de PostgREST para buscar movimientos de Finanzas: uno por palabra (tienen que cumplirse todos).
 * Cada uno mira el texto sin tildes (`finance_search`, campo calculado en la base de datos) y, si la palabra es un
 * importe, también ese importe justo. Se quitan los signos que rompen la sintaxis de `or()`.
 */
export function movementSearchFilters(q: string | null | undefined): string[] {
  return searchWords(q).flatMap((w) => {
    const parts: string[] = [];
    const cents = amountCents(w);
    if (cents) parts.push(`amount_cents.eq.${cents}`);
    const text = w.replace(/[%_,()*"\\:.]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (text.length) parts.push(`finance_search.ilike.*${text.join("*")}*`);
    return parts.length ? [parts.join(",")] : [];
  });
}
