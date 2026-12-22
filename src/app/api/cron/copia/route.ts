import { NextResponse } from "next/server";
import { AUDIT_RETENTION_MONTHS } from "@/lib/auditoria/audit";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { listBackups, runBackup } from "@/lib/sistema/backup";
import { backupRoom, mb } from "@/lib/sistema/backup-room";
import { sendPush } from "@/lib/push/push";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Copia de seguridad automática de los lunes (Vercel Cron). Si falla, avisa a los superadministradores.
 * 4.32.2 · Después de una copia buena, borra la auditoría y los accesos de hace más de AUDIT_RETENTION_MONTHS
 * (lo que se borra ya está en esta copia y en las anteriores). Si la copia falla, no se borra nada.
 * 5.11.1 · Si la copia se acerca al tope de 50 MB de Supabase, avisa con semanas de margen.
 */
async function notifyBosses(n: { title: string; body: string; tag: string }) {
  try {
    const { data } = await createAdminClient().from("profiles").select("id").eq("role", "superadmin").eq("active", true);
    await sendPush((data ?? []).map((p) => p.id as string), { ...n, url: "/admin/copia" });
  } catch {}
}

async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  try {
    const r = await runBackup();
    const { data: purge, error } = await createAdminClient().rpc("purge_audit_log", { p_months: AUDIT_RETENTION_MONTHS });
    if (error) console.error("[copia] limpieza de la auditoría:", error.message);
    const room = backupRoom(await listBackups().catch(() => []));
    if (room?.warn) {
      await notifyBosses({
        title: "📦 La copia de seguridad se está quedando sin sitio",
        body: `Ya ocupa ${mb(r.size)} de los 50 que caben${room.weeks !== null ? ` y, a este ritmo, se llena en ${room.weeks < 2 ? "una o dos semanas" : `unas ${room.weeks} semanas`}` : ""}. La de hoy se ha guardado bien: hay tiempo de aligerarla.`,
        tag: "copia-espacio",
      });
    }
    return NextResponse.json({ ok: true, ...r, purge: error ? { error: error.message } : purge });
  } catch (e) {
    const message = (e as Error).message;
    await notifyBosses({
      title: "⚠️ La copia de seguridad ha fallado",
      body: `La copia automática de hoy no se ha podido hacer. Entra en Copia de seguridad y pulsa «Hacer copia ahora». (${message.slice(0, 120)})`,
      tag: "copia-fallo",
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

/** 4.39.0 · Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("copia", run);
