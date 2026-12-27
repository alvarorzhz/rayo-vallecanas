/**
 * 5.44.0 · Carnaval: los cromos se disfrazan del viernes al martes de Carnaval (hora de Madrid). El Miércoles de
 * Ceniza vuelven solos a la normalidad. Sorpresa: no se destripa en Novedades. Los dibujos, en components/squad/disfraces.tsx.
 * Puro, con pruebas.
 */
import { lineOf, type Line, type SquadStatus } from "../plantilla/squad.ts";
import { fiestaDe, fiestaForzada } from "./fiestas.ts";

/** Disfraces de cada línea, en orden de reparto. */
export const DISFRACES_DE = {
  GK: ["pulpo", "astronauta"],
  DEF: ["romano", "vikingo", "toro"],
  MID: ["mago", "payaso", "chef", "arlequin"],
  FWD: ["pirata", "superheroe", "vaquero"],
} as const satisfies Record<Line, readonly string[]>;
export type DisfrazKey = (typeof DISFRACES_DE)[Line][number];

/** Año del Carnaval que se está celebrando, o null. `forzada`: la fiesta de prueba (/?fiesta=carnaval, cookie rv-fiesta). */
export function carnavalDe(now: Date, forzada?: string | null): number | null {
  const d = (forzada ? fiestaForzada(forzada, now) : null) ?? fiestaDe(now);
  return d.adornos.includes("antifaz") ? d.year : null;
}

/**
 * Quién va de qué: cada uno, de lo suyo según el puesto, y en una línea no se repite disfraz hasta que se acaban.
 * El orden no depende de cómo se esté viendo la plantilla, y cada año el reparto corre un puesto.
 */
export function repartirDisfraces(squad: { player_id: string; position: string; status: SquadStatus }[], year: number): Map<string, DisfrazKey> {
  const out = new Map<string, DisfrazKey>();
  const next: Record<Line, number> = { GK: year, DEF: year, MID: year, FWD: year };
  const ids = squad.filter((p) => p.status !== "left").sort((a, b) => (a.player_id < b.player_id ? -1 : 1));
  for (const p of ids) {
    const line = lineOf(p.position);
    const list = DISFRACES_DE[line];
    out.set(p.player_id, list[next[line]++ % list.length]);
  }
  return out;
}
