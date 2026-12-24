/** 5.25.0 · Piezas de la portada de La Voz que no dependen de la pantalla. */

/** Las `n` filas de la clasificación con nuestro equipo en medio (o pegadas arriba o abajo si va de los primeros o los últimos). */
export function aroundUs<T extends { teamId: string }>(rows: T[], us: string, n = 5): T[] {
  const at = rows.findIndex((r) => r.teamId === us);
  if (at < 0) return [];
  const from = Math.max(0, Math.min(at - Math.floor(n / 2), rows.length - n));
  return rows.slice(from, from + n);
}

/** Tamaño del titular de portada según lo largo que sea: corto, medio o largo. */
export function leadSize(title: string): "s" | "m" | "l" {
  const n = title.trim().length;
  const word = Math.max(...title.split(/\s+/).map((w) => w.length));
  if (n <= 34 && word <= 10) return "s";
  return n <= 64 && word <= 13 ? "m" : "l";
}
