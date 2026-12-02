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
