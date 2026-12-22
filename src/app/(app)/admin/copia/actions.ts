"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { runBackup } from "@/lib/sistema/backup";
import { mb } from "@/lib/sistema/backup-room";
import { logDbError } from "@/lib/comun/db-result";

export type BackupNowState = { ok?: string; error?: string } | undefined;

/** «Hacer copia ahora»: la misma copia que la automática de los lunes. */
export async function backupNow(): Promise<BackupNowState> {
  const s = await getSession();
  if (s.profile.role !== "superadmin") return { error: "Solo un superadministrador puede hacer copias" };
  const supabase = await createClient();
  logDbError(await supabase.rpc("log_backup", { p_format: "copia guardada" }), "copia guardada (registro)");
  try {
    const r = await runBackup();
    revalidatePath("/admin/copia");
    return { ok: `Copia guardada en ${r.where === "blob" ? "Vercel Blob" : "Supabase"}: ${r.rows} registros de ${r.tables} tablas y ${r.files} ${r.files === 1 ? "archivo" : "archivos"}, ${mb(r.size)}.${r.voices ? ` Antes se ${r.voices === 1 ? "ha comprimido 1 audio" : `han comprimido ${r.voices} audios`} de Don Rayo.` : ""}` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
