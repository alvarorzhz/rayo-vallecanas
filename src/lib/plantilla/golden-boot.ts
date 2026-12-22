/**
 * 5.13.0 · Bota de oro: la luce en el cromo el máximo goleador de la temporada y la pierde si otro le supera.
 *
 * Igualarle no basta: quien la tiene la conserva hasta que otro marque más que él. Solo se comparte cuando dos
 * o más llegan arriba en el mismo partido sin que ninguno la tuviera de antes, y hasta que uno se adelante.
 * Los amistosos no cuentan y manda la cifra de goles que enseña el cromo (squad_members_full).
 * Cálculo puro, sin dependencias de servidor, para poder probarlo.
 */

/** Goles que hacen falta para que haya Bota de oro (los mismos que para el título de «Pichichi»). */
export const BOOT_MIN = 2;

/** Un gol en partido oficial de la temporada. `at`: momento del partido, ordenable como texto («2026-11-08 18:30»). */
export type BootGoal = { playerId: string; matchId: string; at: string };

/** Un jugador de la plantilla: los goles de su cromo y, de ellos, los apuntados a mano de antes de la app. */
export type BootCard = { playerId: string; goals: number; before: number };

/** Quién la luce (casi siempre uno) y con cuántos goles. */
export type GoldenBoot = { holders: string[]; goals: number };

export function goldenBoot(goals: BootGoal[], cards: BootCard[]): GoldenBoot | null {
  const totals = new Map(cards.map((c) => [c.playerId, c.before]));
  let holders: string[] = [];
  const settle = () => {
    const max = Math.max(0, ...totals.values());
    const top = max < BOOT_MIN ? [] : [...totals].filter(([, n]) => n === max).map(([id]) => id);
    const kept = holders.filter((id) => top.includes(id));
    holders = kept.length ? kept : top;
  };

  settle();
  const matches = new Map<string, BootGoal[]>();
  for (const g of goals) {
    const l = matches.get(g.matchId);
    if (l) l.push(g);
    else matches.set(g.matchId, [g]);
  }
  for (const list of [...matches.values()].sort((a, b) => a[0].at.localeCompare(b[0].at))) {
    for (const g of list) if (totals.has(g.playerId)) totals.set(g.playerId, totals.get(g.playerId)! + 1);
    settle();
  }
  // Goles que la web de la liga ya da y todavía no tienen acta: son los más recientes
  for (const c of cards) totals.set(c.playerId, c.goals);
  settle();

  return holders.length ? { holders, goals: totals.get(holders[0])! } : null;
}

/** Texto de la ficha de quien la luce. */
export function bootText(b: GoldenBoot): string {
  const others = b.holders.length - 1;
  const base = `Máximo goleador de la temporada, con ${b.goals} goles`;
  if (!others) return `${base}. La pierde si un compañero le supera.`;
  return `${base}, igualado con ${others === 1 ? "otro compañero" : `otros ${others} compañeros`}. Se la queda el primero que se adelante.`;
}
