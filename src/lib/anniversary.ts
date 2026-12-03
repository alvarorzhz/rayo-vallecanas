/**
 * 4.49.0 · Aniversario en el club: años que se cumplen hoy desde «En el club desde» (joined_club_on),
 * o null si hoy no toca. Quien llegó un 29 de febrero lo celebra el 28 en los años no bisiestos.
 */
export function clubYears(joined: string | null | undefined, today: string): number | null {
  if (!joined || !/^\d{4}-\d{2}-\d{2}/.test(joined)) return null;
  const [jy, jm, jd] = joined.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = today.slice(0, 10).split("-").map(Number);
  const years = ty - jy;
  if (years < 1) return null;
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const day = jm === 2 && jd === 29 && !leap(ty) ? 28 : jd;
  return tm === jm && td === day ? years : null;
}
