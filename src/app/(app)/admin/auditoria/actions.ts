"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { driftedKeys, planUndo } from "@/lib/auditoria/audit-undo";
import { ACTION_LABEL, TABLE_LABEL, labelOf, type AuditRow } from "@/lib/auditoria/audit";
import { fecha } from "@/lib/comun/format";
import { logDbError } from "@/lib/comun/db-result";

export type CloseState = { error?: string; ok?: string } | undefined;

/** Un superadministrador cierra una sesión abierta (p. ej. la de un móvil perdido). */
export async function closeSession(_: CloseState, formData: FormData): Promise<CloseState> {
  const s = await getSession();
  if (s.profile.role !== "superadmin") return { error: "Solo un superadministrador puede cerrar sesiones" };
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Sesión no válida" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_close_session", { p_id: id });
  if (error) return { error: error.message.includes("ya no está") ? "Esa sesión ya estaba cerrada" : "No se pudo cerrar la sesión" };
  revalidatePath("/admin/auditoria/sesiones");
  return { ok: "Sesión cerrada" };
}

/* ---------- 4.39.0 · Deshacer un cambio ---------- */


export type UndoState = { error?: string; ok?: string } | undefined;
type Admin = ReturnType<typeof createAdminClient>;

/** El registro al que se refiere la auditoría: por id y, si la tabla no tiene id, por persona o jugador. Tiene que ser uno solo. */
async function findRow(admin: Admin, table: string, recordId: string): Promise<{ col: string; row: Record<string, unknown> | null } | string> {
  for (const col of ["id", "user_id", "player_id"]) {
    const { data, error } = await admin.from(table).select("*").eq(col, recordId).limit(2);
    if (error) {
      if (/does not exist|column|42703|invalid input syntax/i.test(error.message + (error.code ?? ""))) continue;
      return `No se pudo leer: ${error.message}`;
    }
    if ((data ?? []).length > 1) return "No se puede saber cuál es exactamente: hazlo desde su pantalla";
    return { col, row: (data?.[0] as Record<string, unknown>) ?? null };
  }
  return "No se sabe cómo encontrar este registro";
}

/**
 * Deshace un cambio de la auditoría (solo superadministrador): vuelve a poner lo de antes, recupera
 * lo borrado o borra lo creado, con las reglas de lib/auditoria/audit-undo.ts. Queda apuntado como «Cambio deshecho».
 */
export async function undoAudit(auditId: number): Promise<UndoState> {
  const s = await getSession();
  if (s.realRole !== "superadmin" || s.viewingAs) return { error: "Solo el superadministrador puede deshacer cambios" };
  const supabase = await createClient();
  const { data: isSuper } = await supabase.rpc("is_superadmin");
  if (!isSuper || !Number.isSafeInteger(auditId)) return { error: "Solo el superadministrador puede deshacer cambios" };
  const admin = createAdminClient();
  const { data: r } = await admin.from("audit_log").select("*").eq("id", auditId).maybeSingle<AuditRow>();
  if (!r) return { error: "Ese registro de la auditoría ya no existe" };
  const plan = planUndo(r);
  if (!plan.ok) return { error: plan.reason };
  const { count: done } = await admin.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "UNDO").eq("new_data->>of", String(auditId));
  if (done) return { error: "Este cambio ya se deshizo" };

  const found = await findRow(admin, r.table_name, r.record_id!);
  if (typeof found === "string") return { error: found };
  const { col, row } = found;
  let error: { message: string } | null = null;
  if (plan.op === "update") {
    if (!row) return { error: "Ese registro ya no existe (se borró después)" };
    const drift = driftedKeys(row, plan.expect);
    if (drift.length) return { error: `Alguien lo cambió después (${drift.map((k) => labelOf(r.table_name, k)).join(", ")}). Mira el historial del registro.` };
    // Las columnas calculadas (p. ej. la temporada de un movimiento, que sale de la fecha) no se escriben:
    // se quitan y se vuelve a probar; Postgres las recalcula solas.
    const set = { ...plan.set };
    for (let i = 0; i < 6; i++) {
      ({ error } = await admin.from(r.table_name).update(set).eq(col, r.record_id!));
      const gen = error && /column "([a-z_]+)" can only be updated to DEFAULT/.exec(error.message);
      if (!gen) break;
      delete set[gen[1]];
      if (!Object.keys(set).length) { error = null; break; }
    }
  } else if (plan.op === "restore") {
    if (row) return { error: "Ya existe otra vez: no hay nada que recuperar" };
    // Las columnas calculadas (p. ej. la temporada de un movimiento) no se pueden escribir: se quitan y se vuelve a probar
    const fresh = { ...plan.row };
    for (let i = 0; i < 6; i++) {
      ({ error } = await admin.from(r.table_name).insert(fresh));
      const gen = error && /non-DEFAULT value into column "([a-z_]+)"/.exec(error.message);
      if (!gen) break;
      delete fresh[gen[1]];
    }
  } else {
    if (!row) return { error: "Ya estaba borrado" };
    ({ error } = await admin.from(r.table_name).delete().eq(col, r.record_id!));
  }
  if (error) return { error: `No se pudo deshacer: ${error.message}` };

  const what = `${ACTION_LABEL[r.action] ?? r.action} de ${(TABLE_LABEL[r.table_name] ?? r.table_name).toLowerCase()} del ${fecha(r.created_at, true)}`;
  const undoLog = await admin.from("audit_log").insert({
    user_id: s.user.id, action: "UNDO", table_name: r.table_name, record_id: r.record_id,
    new_data: { detail: `Deshecho: ${what}`, of: String(auditId) },
  });
  logDbError(undoLog, "deshacer (registro en auditoría)");
  revalidatePath("/admin/auditoria", "layout");
  return { ok: plan.op === "update" ? "Listo: vuelve a estar como antes." : plan.op === "restore" ? "Listo: recuperado." : "Listo: alta deshecha." };
}
