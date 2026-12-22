"use client";
import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

type Release = { version: string; date: string; title: string; list: string[] };

/**
 * 5.20.0 · Una tanda de versiones anteriores. Su contenido se pide al desplegarla: con más de 200 versiones, mandarlas
 * todas de golpe hacía que Novedades pesara más de 1 MB aunque nadie las abriera.
 */
export function OlderReleases({ tanda, label, dates, count, bullet }: { tanda: string; label: string; dates: string; count: number; bullet: string }) {
  const [list, setList] = useState<Release[] | null>(null);
  const [failed, setFailed] = useState(false);
  const asked = useRef(false);

  async function load() {
    if (asked.current) return;
    asked.current = true;
    setFailed(false);
    try {
      const res = await fetch(`/api/novedades?tanda=${encodeURIComponent(tanda)}`);
      if (!res.ok) throw new Error(String(res.status));
      setList(((await res.json()) as { releases: Release[] }).releases);
    } catch {
      asked.current = false;
      setFailed(true);
    }
  }

  return (
    <details className="group rounded-2xl bg-white shadow-sm ring-1 ring-black/5" onToggle={(e) => { if (e.currentTarget.open) load(); }}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{label}<span className="block text-xs font-semibold text-negro/65">{dates}</span></span>
        <span className="flex items-center gap-2 text-xs font-semibold text-negro/65">
          {count} {count === 1 ? "versión" : "versiones"}
          <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
        </span>
      </summary>
      {list ? (
        <ul className="divide-y divide-black/5 border-t border-black/5">
          {list.map((r) => (
            <li key={r.version}>
              <details className="group/v">
                <summary className="flex cursor-pointer list-none items-baseline gap-2 px-4 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
                  <span className="badge shrink-0 -skew-x-[10deg] bg-negro px-2 font-mono text-xs not-italic text-white">v{r.version}</span>
                  <span className="min-w-0 flex-1 font-semibold">{r.title}</span>
                  <span className="shrink-0 text-xs text-negro/65">{r.date}</span>
                </summary>
                <ul className="space-y-1.5 px-4 pb-3 text-sm text-negro/80">
                  {r.list.map((c) => <li key={c} className={bullet}>{c}</li>)}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <div role="status" className="border-t border-black/5 px-4 py-3 text-sm text-negro/65">
          {failed
            ? <>No se han podido cargar. <button type="button" onClick={load} className="font-semibold text-rojo underline">Volver a probar</button></>
            : "Cargando…"}
        </div>
      )}
    </details>
  );
}
