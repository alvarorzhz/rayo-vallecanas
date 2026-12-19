/**
 * 5.2.0 · El vestuario del partido: al llegar al campo nos dan uno, quien llega primero lo apunta
 * y la app avisa a los que van. La base de datos repite estas reglas en set_locker_room().
 */

export const LOCKER_MAX = 30;

/** Lo que se guarda: sin espacios de sobra y como mucho 30 letras; vacío = sin vestuario. */
export function cleanLockerRoom(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().replace(/\s+/g, " ").slice(0, LOCKER_MAX).trim();
  return v || null;
}

/** «3» → «Vestuario 3»; «vestuario B» o «Caseta 2» se dejan como están. */
export function lockerLabel(room: string): string {
  return /^(vestuario|caseta)\b/i.test(room) ? room.charAt(0).toUpperCase() + room.slice(1) : `Vestuario ${room}`;
}

type Who = {
  /** Puede editar Partidos (gestor o superadministrador). */
  canEdit: boolean;
  /** Su respuesta a la convocatoria (null si no está convocado). */
  reply: "pending" | "yes" | "no" | "maybe" | null;
  status: "scheduled" | "played" | "postponed" | "cancelled";
  published: boolean;
  /** El partido es hoy (hora de Madrid). */
  isToday: boolean;
};

/** Quién puede apuntarlo: los gestores con el partido pendiente; los jugadores que van, solo el día del partido. */
export function canSetLocker(w: Who): boolean {
  if (w.status !== "scheduled") return false;
  if (w.canEdit) return true;
  return w.published && w.isToday && w.reply === "yes";
}

/** Se enseña el día del partido, o antes si un gestor ya lo ha apuntado. */
export function showLocker(m: { status: string; locker_room?: string | null }, isToday: boolean): boolean {
  return m.status === "scheduled" && (isToday || !!m.locker_room);
}

/** El aviso a los que van. */
export function lockerPush(room: string, venue: string | null, by: string | null, changed: boolean) {
  const where = venue ? ` en ${venue}` : "";
  return {
    title: `🚪 ${lockerLabel(room)}${where}`,
    body: changed
      ? `Cambio de vestuario: ahora es el ${lockerLabel(room).replace(/^Vestuario /, "")}.${by ? ` Lo ha cambiado ${by}.` : ""}`
      : `Ya tenemos vestuario${where}.${by ? ` Lo ha cogido ${by}.` : ""} ¡Vamos Rayo!`,
  };
}
