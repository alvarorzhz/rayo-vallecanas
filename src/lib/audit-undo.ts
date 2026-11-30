/**
 * 4.39.0 · «Volver a como estaba» desde la Auditoría: qué cambios se pueden deshacer y cómo.
 * Lógica pura (sin servidor) para poder probarla; la acción la aplica con la clave de servicio.
 *
 * - Modificación → se vuelven a poner los valores de «antes», solo si nadie lo ha cambiado después.
 * - Borrado → se vuelve a crear el registro con lo que se guardó al borrarlo.
 * - Alta → se borra lo creado, solo en registros sueltos (sin nada colgando de ellos).
 * Nunca: datos privados (no se guardan), textos recortados, la rifa (tiene sus propias anulaciones),
 * sesiones y acciones que no son cambios de una fila.
 */
import type { AuditRow } from "./audit.ts";

/** Tablas en las que nunca se deshace nada. */
export const UNDO_NEVER = ["sessions", "app", "player_private", "lottery_sales", "lottery_payments", "lottery_shares", "lottery_handovers", "notifications", "mvp_polls", "audit_log", "access_log"];
/** Altas que se pueden deshacer (borrar lo creado): registros sueltos, sin nada que dependa de ellos. */
export const UNDO_INSERT_OK = [
  "finance_movements", "match_goals", "match_appearances", "match_callups", "player_documents", "player_suspensions",
  "sponsor_installments", "material_lots", "season_goals", "user_permissions", "role_permissions", "custom_role_permissions", "squad_fee_overrides",
];
/** Borrados que no se pueden recuperar desde aquí (una persona borrada ya no tiene su acceso). */
export const UNDO_DELETE_NEVER = ["profiles"];

export type UndoPlan =
  | { ok: true; op: "update"; set: Record<string, unknown>; expect: Record<string, unknown> }
  | { ok: true; op: "restore"; row: Record<string, unknown> }
  | { ok: true; op: "remove" }
  | { ok: false; reason: string };

const CUT = /… \(\d+ caracteres\)$/;
const lost = (v: unknown) => v === "(dato privado)" || (typeof v === "string" && CUT.test(v));

/** Campos que cambiaron en una modificación (registros antiguos sin `changed`: los que difieren). */
export function changedKeys(r: Pick<AuditRow, "changed" | "old_data" | "new_data">): string[] {
  if (r.changed?.length) return r.changed;
  const o = r.old_data ?? {}, n = r.new_data ?? {};
  return [...new Set([...Object.keys(o), ...Object.keys(n)])].filter((k) => k !== "updated_at" && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
}

/** Cómo se deshace un registro de la auditoría, o por qué no se puede. */
export function planUndo(r: Pick<AuditRow, "action" | "table_name" | "record_id" | "old_data" | "new_data" | "changed">): UndoPlan {
  if (!["INSERT", "UPDATE", "DELETE"].includes(r.action)) return { ok: false, reason: "Solo se pueden deshacer altas, modificaciones y borrados" };
  if (UNDO_NEVER.includes(r.table_name)) return { ok: false, reason: "Esto no se puede deshacer desde aquí" };
  if (!r.record_id) return { ok: false, reason: "No se sabe qué registro era" };
  if (r.action === "UPDATE") {
    const keys = changedKeys(r);
    if (!keys.length || !r.old_data) return { ok: false, reason: "No hay nada que volver atrás" };
    const set: Record<string, unknown> = {}, expect: Record<string, unknown> = {};
    for (const k of keys) {
      const before = r.old_data[k] ?? null;
      if (lost(before)) return { ok: false, reason: "El valor de antes no se guardó entero (dato privado o texto largo)" };
      set[k] = before;
      expect[k] = r.new_data?.[k] ?? null;
    }
    return { ok: true, op: "update", set, expect };
  }
  if (r.action === "DELETE") {
    if (UNDO_DELETE_NEVER.includes(r.table_name)) return { ok: false, reason: "Un usuario borrado no se puede recuperar desde aquí" };
    const row = r.old_data ?? {};
    if (!Object.keys(row).length) return { ok: false, reason: "No se guardó lo que se borró" };
    if (Object.values(row).some(lost)) return { ok: false, reason: "Lo borrado no se guardó entero (dato privado o texto largo)" };
    return { ok: true, op: "restore", row };
  }
  if (!UNDO_INSERT_OK.includes(r.table_name)) return { ok: false, reason: "Borrar esto podría arrastrar otras cosas: hazlo desde su pantalla" };
  return { ok: true, op: "remove" };
}

/** ¿Son el mismo valor? Tolera las dos formas de escribir una fecha que dan Postgres y la API. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) return true;
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  if (typeof a === "string" && typeof b === "string" && /^\d{4}-\d{2}-\d{2}T/.test(a) && /^\d{4}-\d{2}-\d{2}T/.test(b)) {
    const ta = Date.parse(a), tb = Date.parse(b);
    return !Number.isNaN(ta) && ta === tb;
  }
  return false;
}

/** Campos que ya no tienen el valor que dejó el cambio (alguien lo tocó después). */
export function driftedKeys(current: Record<string, unknown>, expect: Record<string, unknown>): string[] {
  return Object.keys(expect).filter((k) => !sameValue(current[k], expect[k]));
}

/** Texto de la confirmación. */
export function undoQuestion(op: "update" | "restore" | "remove", what: string): string {
  if (op === "update") return `¿Volver a como estaba ${what}? Se ponen otra vez los valores de «antes».`;
  if (op === "restore") return `¿Recuperar ${what}? Se vuelve a crear con lo que tenía al borrarlo.`;
  return `¿Deshacer el alta de ${what}? Se borra lo que se creó.`;
}
