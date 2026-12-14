import { ChevronDown, Eye } from "lucide-react";
import { ultimaConexion } from "@/lib/comun/format";
import { readersLabel, type ReadersSummary } from "@/lib/noticias/news-reads";

/** 4.68.0 · Quién ha leído el artículo en la app. Solo lo ve el superadministrador. */
export function ReadersPanel({ s }: { s: ReadersSummary | null }) {
  const n = s?.read.length ?? 0;
  const pct = s && s.total ? Math.round((n / s.total) * 100) : 0;
  return (
    <details aria-label="Lectores" className="group mx-auto mt-4 max-w-3xl rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <summary className="flex cursor-pointer list-none items-center gap-3 select-none [&::-webkit-details-marker]:hidden">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-negro text-dorado"><Eye size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{s ? readersLabel(n, s.total) : "Lectores sin activar"}</p>
          {s ? (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/5" role="img" aria-label={`${pct}% del equipo`}>
              <div className="h-full rounded-full bg-rojo" style={{ width: `${pct}%` }} />
            </div>
          ) : (
            <p className="text-xs text-negro/60">Hay que ejecutar el SQL de la versión 4.68.0.</p>
          )}
        </div>
        <ChevronDown aria-hidden size={20} className="shrink-0 text-negro/40 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      {s && (
        <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-negro/60">Lo han leído ({n})</p>
            {n === 0 ? <p className="text-negro/60">Nadie todavía.</p> : (
              <ul className="divide-y divide-black/5">
                {s.read.map((r) => (
                  <li key={r.id} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate font-semibold">{r.name}</span>
                    <span className="shrink-0 text-xs text-negro/60">{ultimaConexion(r.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-negro/60">Aún no ({s.unread.length})</p>
            {s.unread.length === 0 ? <p className="font-semibold text-green-700">Todo el equipo. 👌</p> : (
              <ul className="divide-y divide-black/5">
                {s.unread.map((r) => <li key={r.id} className="truncate py-1.5 text-negro/70">{r.name}</li>)}
              </ul>
            )}
          </div>
          <p className="text-xs text-negro/60 sm:col-span-2">
            Cuenta a quien lo abre en la app, una vez por persona. Solo lo ves tú.{s.former > 0 && ` Además lo leyeron ${s.former} que ya no tienen acceso.`}
          </p>
        </div>
      )}
    </details>
  );
}
