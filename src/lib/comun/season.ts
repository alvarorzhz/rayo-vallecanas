/** 4.65.2 · Temporada deportiva de una fecha (salió de finanzas/finance.ts: la usan casi todos los dominios). */
import { madridDay } from "./dates.ts";

/** Temporada deportiva (septiembre a agosto) de una fecha: "2026/27". Igual que finance_season() en la BD. */
export function seasonOf(d: string | Date = new Date()): string {
  const iso = typeof d === "string" ? d : madridDay(d);
  const [y, m] = iso.split("-").map(Number);
  const start = m >= 9 ? y : y - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

/** "2026/27" -> { from: "2026-09-01", to: "2027-08-31" } */
export function seasonRange(season: string): { from: string; to: string } | null {
  const m = season.match(/^(\d{4})\/\d{2}$/);
  if (!m) return null;
  const y = Number(m[1]);
  return { from: `${y}-09-01`, to: `${y + 1}-08-31` };
}
