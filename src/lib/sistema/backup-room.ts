/**
 * 5.11.1 · Cuánto sitio le queda a la copia de seguridad. En Supabase (plan gratis) un archivo no puede pasar de 50 MB:
 * si la copia llega ahí, deja de guardarse. Se avisa mucho antes, por tamaño o por lo deprisa que crece. Lógica pura.
 */
export const BACKUP_LIMIT = 50 * 1024 * 1024;
const WARN_AT = 0.6;
/** Aunque aún quepa, si a este ritmo se llena en menos semanas que estas, también se avisa. */
const WARN_WEEKS = 6;
const WEEK = 7 * 86400_000;

type Copy = { size: number; at: string; where: "blob" | "supabase" };
export type BackupRoom = { pct: number; /** Semanas que quedan al ritmo de las últimas copias; null si no crece. */ weeks: number | null; warn: boolean };

/** `copies`: de la más reciente a la más antigua. Null si no hay copias o van a Vercel Blob, que no tiene ese tope. */
export function backupRoom(copies: Copy[]): BackupRoom | null {
  const last = copies[0];
  if (!last || last.where !== "supabase") return null;
  const pct = last.size / BACKUP_LIMIT;
  const t = Date.parse(last.at);
  // El ritmo, con la copia más antigua de las últimas cuatro semanas y pico (de menos de 5 días no se saca nada en claro)
  const base = copies.filter((c) => c.where === "supabase" && t - Date.parse(c.at) >= 5 * 86400_000 && t - Date.parse(c.at) <= 4.5 * WEEK).at(-1);
  const perWeek = base ? ((last.size - base.size) / (t - Date.parse(base.at))) * WEEK : 0;
  const weeks = perWeek > 0 ? Math.max(0, Math.round((BACKUP_LIMIT - last.size) / perWeek)) : null;
  return { pct, weeks, warn: pct >= WARN_AT || (pct >= 0.3 && weeks !== null && weeks < WARN_WEEKS) };
}

export const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
