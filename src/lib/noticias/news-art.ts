/**
 * 5.3.0 · Portadas por defecto de La Voz (cuando la pieza no lleva foto) con varios fondos.
 * Cada noticia tiene siempre el mismo (sale de su tipo y su titular), pero las de al lado cambian: así la portada
 * no repite la misma imagen una y otra vez.
 */

/** Fondos del marcador (crónicas y previas sin foto). */
export const MATCH_ART = ["focos", "cesped", "franja", "pizarra", "grada"] as const;
export type MatchArt = (typeof MATCH_ART)[number];

/** Fondos del escudo (comunicados, entrevistas sin foto y demás). */
export const CREST_ART = ["papel", "rayos", "rojo", "red"] as const;
export type CrestArt = (typeof CREST_ART)[number];

/** Número estable a partir de un texto (FNV-1a de 32 bits). */
export function artSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function pickArt<T>(id: string, list: readonly T[]): T {
  return list[artSeed(id) % list.length];
}

/** Ligera inclinación del marcador (entre -2° y 2°), también fija para cada noticia. */
export function artTilt(id: string): number {
  return ((artSeed(`${id}:tilt`) % 5) - 2);
}

type ArtMatch = { status: string; goals_for: number | null; goals_against: number | null; round: string | null };

/** Rótulo de la esquina: «Final» con el resultado, o la jornada en la previa. */
export function artLabel(kind: string, m: ArtMatch): string | null {
  if (m.status === "played" && m.goals_for != null && m.goals_against != null) {
    if (m.goals_for > m.goals_against) return "Final · Victoria";
    if (m.goals_for < m.goals_against) return "Final · Derrota";
    return "Final · Empate";
  }
  if (kind === "previa") return m.round?.trim() ? m.round.trim() : "La previa";
  return null;
}
