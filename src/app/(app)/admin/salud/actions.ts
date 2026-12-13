"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { cronJob } from "@/lib/sistema/cron-jobs";
import { MANUAL_HEADER } from "@/lib/sistema/cron-log";

export type RunState = { ok?: string; error?: string } | undefined;

/**
 * 4.39.0 · Lanza a mano una tarea automática, igual que la lanza Vercel (misma dirección y misma clave),
 * marcada como manual para que en el panel salga quién la lanzó.
 */
export async function runCronNow(key: string): Promise<RunState> {
  const s = await getSession();
  if (s.realRole !== "superadmin" || s.viewingAs) return { error: "Solo el superadministrador puede lanzar tareas" };
  const job = cronJob(key);
  if (!job) return { error: "Esa tarea no existe" };
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret) return { error: "Las tareas automáticas están apagadas: falta CRON_SECRET en el servidor." };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return { error: "No se sabe la dirección de la app" };
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  try {
    const res = await fetch(`${proto}://${host}${job.path}`, {
      headers: { authorization: `Bearer ${secret}`, [MANUAL_HEADER]: s.user.id },
      cache: "no-store",
      signal: AbortSignal.timeout(150_000),
    });
    revalidatePath("/admin/salud");
    if (!res.ok) return { error: `«${job.label}» ha fallado (error ${res.status}). Mira el detalle abajo.` };
    return { ok: `«${job.label}» ha terminado bien.` };
  } catch (e) {
    revalidatePath("/admin/salud");
    return { error: `No se ha podido lanzar «${job.label}»: ${e instanceof Error ? e.message : String(e)}` };
  }
}
