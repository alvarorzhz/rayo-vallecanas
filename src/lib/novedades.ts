/** 4.45.2 · Cuántas versiones salen enteras en Novedades; el resto va plegado por tandas. */
export const RECENT_RELEASES = 8;

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1] ?? ""}`;

/**
 * Agrupa versiones (la más nueva primero) por tandas de diez: 4.40–4.49, 4.30–4.39… Casi todo salió en noviembre,
 * así que agrupar por meses dejaba un solo grupo enorme.
 */
export function groupOlderReleases<T extends { version: string; date: string }>(releases: T[]): { key: string; label: string; dates: string; releases: T[] }[] {
  const out: { key: string; label: string; dates: string; releases: T[] }[] = [];
  for (const r of releases) {
    const [major, minor] = r.version.split(".").map(Number);
    const tens = Math.floor((minor || 0) / 10) * 10;
    const key = `${major}.${tens}`;
    let g = out.find((x) => x.key === key);
    if (!g) {
      g = { key, label: `Versiones ${major}.${tens} a ${major}.${tens + 9}`, dates: "", releases: [] };
      out.push(g);
    }
    g.releases.push(r);
  }
  for (const g of out) {
    const newest = g.releases[0].date;
    const oldest = g.releases[g.releases.length - 1].date;
    g.dates = newest === oldest ? shortDate(newest) : `${shortDate(oldest)} – ${shortDate(newest)}`;
  }
  return out;
}

/** 4.62.0 · Texto sin tildes ni mayúsculas, para que «convocatoria» encuentre «Convocatoria» y «cumpleanos» encuentre «cumpleaños». */
export const normalizeSearch = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** 4.62.0 · Las palabras que se buscan (sin tildes, sin repetir, como mucho 6 y 60 letras en total). */
export function searchWords(q: string | null | undefined): string[] {
  const words = normalizeSearch((q ?? "").slice(0, 60)).split(/\s+/).filter(Boolean);
  return [...new Set(words)].slice(0, 6);
}

/**
 * 4.62.0 · Buscador de Novedades: versiones donde salen todas las palabras (en el número, el título o lo que cambió),
 * de la más nueva a la más antigua. Se busca en el servidor: el registro entero pesa demasiado para mandarlo al móvil.
 */
export function searchReleases<T extends { version: string; title: string; list: string[] }>(releases: T[], words: string[]): T[] {
  if (!words.length) return [];
  return releases.filter((r) => {
    const text = normalizeSearch(`v${r.version} ${r.title} ${r.list.join(" ")}`);
    return words.every((w) => text.includes(w));
  });
}

/**
 * 4.62.0 · Parte un texto en trozos marcando dónde sale alguna de las palabras (para resaltarlas). Compara sin tildes
 * pero devuelve el texto tal cual: quitar las tildes no cambia la longitud letra a letra en español salvo casos raros,
 * y si cambia no se resalta nada.
 */
export function highlightParts(text: string, words: string[]): { text: string; hit: boolean }[] {
  const plain = normalizeSearch(text);
  if (!words.length || plain.length !== text.length) return [{ text, hit: false }];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    for (let at = plain.indexOf(w); at !== -1; at = plain.indexOf(w, at + 1)) marks.fill(true, at, at + w.length);
  }
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = out[out.length - 1];
    if (last && last.hit === marks[i]) last.text += text[i];
    else out.push({ text: text[i], hit: marks[i] });
  }
  return out;
}
