import "server-only";
import { cronDenied } from "@/lib/sistema/cron";
import { cronDetail, cronOk } from "@/lib/sistema/cron-jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { logDbError } from "@/lib/comun/db-result";

/** Cabecera con la que el panel de salud marca que la tarea la lanzó a mano el superadministrador (lleva su id). */
export const MANUAL_HEADER = "x-rv-manual";
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * 4.39.0 · Envuelve una tarea automática para apuntar en cron_runs cada vez que corre (si fue bien,
 * cuánto tardó y un resumen). Las peticiones sin la clave no se apuntan. Si apuntarlo falla, la tarea
 * responde igual: el registro nunca puede romper una tarea.
 */
export function cronRoute(job: string, handler: (req: Request) => Promise<Response>) {
  return async function GET(req: Request): Promise<Response> {
    const denied = cronDenied(req);
    if (denied) return denied;
    const t0 = Date.now();
    let res: Response;
    let ok = false;
    let detail: string | null = null;
    try {
      res = await handler(req);
      const body = await res.clone().json().catch(() => null);
      ok = cronOk(res.status, body);
      detail = cronDetail(body);
    } catch (e) {
      detail = `Error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300);
      res = Response.json({ ok: false, error: detail }, { status: 500 });
    }
    const manual = req.headers.get(MANUAL_HEADER);
    try {
      const admin = createAdminClient();
      const saved = await admin.from("cron_runs").insert({
        job, started_at: new Date(t0).toISOString(), ms: Date.now() - t0, ok, detail,
        manual_by: manual && UUID.test(manual) ? manual : null,
      });
      logDbError(saved, "tareas (registro)");
      // Se guardan 60 días
      logDbError(await admin.from("cron_runs").delete().lt("started_at", new Date(Date.now() - 60 * 86400_000).toISOString()), "tareas (limpieza)");
    } catch { /* el registro no puede romper la tarea */ }
    return res;
  };
}
