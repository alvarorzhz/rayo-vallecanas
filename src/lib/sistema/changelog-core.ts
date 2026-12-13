/**
 * 4.46.2 · Lo que necesita el navegador del registro de versiones, sin el registro entero.
 * changelog.ts tiene las ~160 versiones (más de 120 KB): si un componente de cliente lo importa, va en el
 * código de TODAS las pantallas. Los componentes de cliente importan de aquí y reciben del servidor lo justo.
 */

/**
 * quiet: no abre la ventana de novedades al actualizar (retoques sin importancia).
 * Un cambio `{ staff: "…" }` solo lo ven gestores y superadministradores (4.20.2): a los jugadores no se les
 * cuentan cosas de pantallas que no tienen. Si una versión no tiene nada para ellos, no les sale la ventana.
 */
export type Change = string | { staff: string };
export type Release = { version: string; date: string; title: string; changes: Change[]; quiet?: boolean };

export const changeText = (c: Change) => (typeof c === "string" ? c : c.staff);
/** Los cambios que ve cada uno: todo el equipo directivo, o solo los que no son de gestión para un jugador. */
export const visibleChanges = (r: Release, staff: boolean): string[] => r.changes.filter((c) => staff || typeof c === "string").map(changeText);

/** 4.52.2 · La más reciente de dos versiones «4.52.1» (null si ninguna vale). Sirve para juntar la marca del móvil y la de la cuenta. */
export function laterVersion(a: string | null | undefined, b: string | null | undefined): string | null {
  const parse = (v: string | null | undefined) => (v && /^\d+\.\d+\.\d+$/.test(v) ? v.split(".").map(Number) : null);
  const pa = parse(a), pb = parse(b);
  if (!pa) return pb ? b! : null;
  if (!pb) return a!;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i] ? a! : b!;
  return a!;
}

/**
 * Qué versión hay que anunciar a alguien que ya vio `seen`: la más reciente con algo que contar
 * entre las que le faltan. Así una entrega sin cambios a la vista (quiet) no se come el aviso
 * de la anterior para quien aún no había abierto la app.
 */
export function pickRelease(seen: string | null, log: Release[], staff = true): Release | null {
  if (!log.length || seen === log[0].version) return null;
  const at = seen ? log.findIndex((r) => r.version === seen) : -1;
  const missed = at === -1 ? log : log.slice(0, at);
  // A un jugador, una versión sin nada para él tampoco le abre la ventana
  return missed.find((r) => !r.quiet && visibleChanges(r, staff).length > 0) ?? null;
}

/**
 * 4.46.2 · El trozo del registro que basta para decidir en el navegador qué anunciar: desde la versión actual
 * hasta la primera que se anunciaría (incluida), con solo los cambios que ve esa persona. Lo que haya debajo
 * no cambia la respuesta: si vio una versión más antigua, se le anuncia igualmente esa primera.
 */
export function announceWindow(log: Release[], staff: boolean): Release[] {
  const out: Release[] = [];
  for (const r of log) {
    const changes = visibleChanges(r, staff);
    out.push({ version: r.version, date: r.date, title: r.title, changes, quiet: r.quiet });
    if (!r.quiet && changes.length > 0) break;
  }
  return out;
}
