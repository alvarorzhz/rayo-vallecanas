/**
 * 5.3.1 · Un partido que cambia de día: lo que solo valía para el día anterior no se arrastra al nuevo.
 * Cálculo puro (sin servidor), para poder probarlo. Lo usan la edición del partido, «Cambiar fecha» y la
 * sincronización con la liga.
 */

/**
 * ¿Se ha movido a otro día que aún está por jugar? Cambiar solo la hora no cuenta (quien iba, sigue yendo) y
 * corregir la fecha de un partido ya jugado o pasado, tampoco.
 */
export function dayMoved(before: { match_date: string }, after: { match_date: string; status: string }, today: string): boolean {
  return before.match_date !== after.match_date && after.match_date >= today && (after.status === "scheduled" || after.status === "postponed");
}

/** Lo que se vacía en el partido: el vestuario, el pitido inicial y la marca del recordatorio de la convocatoria. */
export const MOVED_PATCH = {
  locker_room: null, locker_room_by: null, locker_room_at: null,
  live_started_at: null, live_break_at: null, live_second_at: null,
  callup_reminded_at: null,
} as const;
