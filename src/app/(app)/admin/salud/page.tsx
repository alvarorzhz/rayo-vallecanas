import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, AlertTriangle, Archive, Bug, CheckCircle2, Clock, Hand } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { RunCronButton } from "@/components/admin/run-cron-button";
import { CRON_JOBS, cronHealth, type CronHealth, type CronRun } from "@/lib/sistema/cron-jobs";
import { ago } from "@/lib/votaciones/polls";
import { fecha } from "@/lib/comun/format";
import { madridDay } from "@/lib/comun/dates";
import { runCronNow } from "./actions";

export const metadata = { title: "Salud de la app" };

const TONE: Record<CronHealth, { label: string; cls: string }> = {
  ok: { label: "Bien", cls: "bg-green-100 text-green-800" },
  fallo: { label: "Falló", cls: "bg-rojo/10 text-rojo" },
  atrasada: { label: "Atrasada", cls: "bg-amber-100 text-amber-800" },
  nunca: { label: "Sin datos aún", cls: "bg-gris text-negro/65" },
};

const secs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);

/**
 * 4.39.0 · Gestión → Control → Salud (solo superadministrador): cómo van las tareas automáticas
 * (última vez, si fue bien, cuánto tardó), lanzarlas a mano, fallos de la app y última copia.
 */
export default async function HealthPage() {
  const s = await getSession();
  if (s.profile.role !== "superadmin") redirect("/?error=permiso");
  const supabase = await createClient();
  const week = madridDay(new Date(Date.now() - 6 * 86400_000));
  const [{ data: runsData, error: runsError }, { data: errs }, { data: backup }, { data: people }] = await Promise.all([
    supabase.from("cron_runs").select("job, started_at, ms, ok, detail, manual_by").order("started_at", { ascending: false }).limit(400),
    supabase.from("app_errors").select("hits, kind").gte("day", week),
    supabase.from("audit_log").select("created_at").eq("action", "BACKUP").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("member_directory").select("id, full_name"),
  ]);
  const runs = (runsData ?? []) as CronRun[];
  const byJob = new Map<string, CronRun[]>();
  for (const r of runs) byJob.set(r.job, [...(byJob.get(r.job) ?? []), r]);
  const name = new Map((people ?? []).map((p) => [p.id as string, p.full_name as string]));
  const cronOn = !!(process.env.CRON_SECRET ?? "").trim();
  const now = new Date();
  const health = CRON_JOBS.map((j) => ({ j, list: byJob.get(j.key) ?? [], h: cronHealth(j, byJob.get(j.key)?.[0] ?? null, now) }));
  const bad = health.filter((x) => x.h === "fallo" || x.h === "atrasada").length;
  const errHits = (errs ?? []).reduce((n, e) => n + (e.hits as number), 0);
  const backupAge = backup ? (now.getTime() - new Date(backup.created_at as string).getTime()) / 86400_000 : null;

  return (
    <>
      <PageHeader title="Salud de la app" subtitle="Cómo van las tareas que la app hace sola, los fallos y la copia de seguridad. Solo lo ves tú." />

      {!cronOn && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-rojo/10 p-3 text-sm font-semibold text-rojo ring-1 ring-rojo/15">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" /> Las tareas automáticas están apagadas: falta la clave CRON_SECRET en Vercel.
        </p>
      )}
      {runsError && (
        <p className="mb-4 rounded-xl bg-dorado/15 p-3 text-sm">El registro de tareas todavía no está activado en la base de datos. Hay que ejecutar el SQL de la versión 4.39.0.</p>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3">
          {bad ? <AlertTriangle size={26} className="shrink-0 text-rojo" /> : <CheckCircle2 size={26} className="shrink-0 text-green-700" />}
          <div><p className="text-xs font-bold uppercase tracking-wider text-negro/60">Tareas automáticas</p>
            <p className="font-black">{bad ? `${bad} con problemas` : "Todo en orden"}</p></div>
        </div>
        {/* 4.70.1 · Desde la 4.69.0 los fallos son un apartado de Uso (?v=fallos); el ancla #fallos ya no llevaba a nada */}
        <Link href="/admin/uso?d=7&v=fallos" className="card flex items-center gap-3 transition hover:ring-negro/30">
          <Bug size={26} className={`shrink-0 ${errHits ? "text-rojo" : "text-green-700"}`} />
          <div><p className="text-xs font-bold uppercase tracking-wider text-negro/60">Fallos de la app · 7 días</p>
            <p className="font-black">{errHits ? `${errHits} ${errHits === 1 ? "fallo" : "fallos"}` : "Ninguno"}</p></div>
        </Link>
        <Link href="/admin/copia" className="card flex items-center gap-3 transition hover:ring-negro/30">
          <Archive size={26} className={`shrink-0 ${backupAge === null || backupAge > 8 ? "text-rojo" : "text-green-700"}`} />
          <div><p className="text-xs font-bold uppercase tracking-wider text-negro/60">Última copia</p>
            <p className="font-black">{backup ? `${fecha(backup.created_at as string)} · ${ago(backup.created_at as string)}` : "Ninguna"}</p></div>
        </Link>
      </div>

      <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-negro/65"><Activity size={14} /> Tareas automáticas</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {health.map(({ j, list, h }) => {
          const last = list[0];
          return (
            <section key={j.key} id={`tarea-${j.key}`} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-black leading-tight">{j.label}</h3>
                  <p className="text-xs text-negro/65">{j.what}</p>
                </div>
                <span className={`badge shrink-0 ${TONE[h].cls}`}>{TONE[h].label}</span>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-negro/60"><Clock size={12} /> {j.when}</p>
              {last ? (
                <div className="rounded-lg bg-black/[0.03] px-3 py-2 text-sm">
                  <p><b>Última vez:</b> {fecha(last.started_at, true)} · {ago(last.started_at)} · tardó {secs(last.ms)}
                    {last.manual_by && <span className="ml-1 inline-flex items-center gap-1 text-xs text-negro/60"><Hand size={12} /> a mano, {name.get(last.manual_by) ?? "superadmin"}</span>}</p>
                  {last.detail && <p className={`mt-0.5 break-words text-xs ${last.ok ? "text-negro/60" : "font-semibold text-rojo"}`}>{last.detail}</p>}
                  {list.length > 1 && (
                    <p className="mt-1.5 flex items-center gap-1" aria-label="Últimas veces">
                      {list.slice(0, 14).reverse().map((r) => (
                        <span key={r.started_at} title={`${fecha(r.started_at, true)} · ${r.ok ? "bien" : "falló"}`} className={`h-2.5 w-2.5 rounded-full ${r.ok ? "bg-green-600" : "rojo-fijo bg-rojo"}`} />
                      ))}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-negro/60">Aún no se ha apuntado ninguna vez. Sale aquí en cuanto corra.</p>
              )}
              <RunCronButton label={j.label} action={runCronNow.bind(null, j.key)} />
            </section>
          );
        })}
      </div>
      <p className="mt-3 text-center text-xs text-negro/60">Cada vez que una tarea corre queda apuntada 60 días. Las horas son de Madrid.</p>
    </>
  );
}
