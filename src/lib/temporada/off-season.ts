/**
 * 4.57.0 · Parón de verano: «Cargando la siguiente temporada» en Inicio.
 * Sin dependencias de servidor, para poder probarlo.
 *
 * Inicio entra en modo parón cuando no hay ningún partido por jugar y además:
 *  · un superadministrador ha dado la temporada en curso por terminada (Partidos → Liga), o
 *  · ha empezado una temporada nueva (1 de septiembre) que aún no tiene ningún partido oficial (los amistosos no cuentan).
 * Un partido programado (también un amistoso) sale en Inicio como siempre; al jugarse, vuelve el parón.
 * Y entre dos ligas de la misma temporada (la actual terminada y sin partido a la vista): «Cargando la Clausura».
 */

/** «2026/27» → «2027/28» */
export function nextSeason(season: string): string {
  const y = Number(season.slice(0, 4)) + 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}

/**
 * kind "season": parón de verano, nada de la temporada anterior.
 * kind "league": hueco entre dos ligas de la misma temporada (Apertura → Clausura): la temporada sigue,
 * así que se quedan el Wrapped y el cromo con las cifras.
 */
export type OffSeason = { kind: "season" | "league"; title: string } | null;

export function offSeason(o: { season: string; closed: string | null; hasNext: boolean; seasonMatches: number; leagueDone?: string | null }): OffSeason {
  if (o.hasNext) return null;
  if (o.closed === o.season) return { kind: "season", title: `la temporada ${nextSeason(o.season)}` };
  if (o.seasonMatches === 0) return { kind: "season", title: `la temporada ${o.season}` };
  if (o.leagueDone) return { kind: "league", title: /apertura/i.test(o.leagueDone) ? "la Clausura" : "la siguiente liga" };
  return null;
}
