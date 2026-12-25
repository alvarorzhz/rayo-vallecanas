"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Dato } from "@/lib/fiestas/absurdo";

/** Un dato con pinta de serio y ningún sentido. Se sella como «oficial» con asterisco. 5.36.0 · Si hay varios, se van pasando. */
export function DatoAbsurdo({ datos, section }: { datos: Dato[]; section?: string }) {
  const [i, setI] = useState(0);
  if (!datos.length) return null;
  const at = i % datos.length;
  const dato = datos[at];
  return (
    <aside className="relative overflow-hidden rounded-xl border border-dashed border-negro/25 bg-[#FBF7E9] p-3 pr-4 text-negro">
      <span aria-hidden className="absolute -right-2 top-2 rotate-12 rounded border-2 border-rojo/60 px-1.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-rojo/70">Oficial*</span>
      <p className="flex items-center gap-1.5 pr-14 text-[11px] font-bold uppercase tracking-wider text-negro/60">📊 Departamento de Estadística Absurda{section ? ` · ${section}` : ""}</p>
      <div aria-live="polite">
        <div key={at} className={i ? "anim-rise" : undefined}>
          <p className="mt-1.5 text-sm font-semibold leading-snug">{dato.text}</p>
          {dato.now && <p className="mt-1 text-sm font-black text-rojo">{dato.now}</p>}
        </div>
      </div>
      {datos.length > 1 && (
        <button type="button" onClick={() => setI(at + 1)} className="btn-ghost mt-2 min-h-11 text-sm">
          <RefreshCw size={16} aria-hidden /> Otro dato <span className="tabular-nums text-negro/60">{at + 1} de {datos.length}</span>
        </button>
      )}
      <p className="mt-2 text-xs italic text-negro/60">*No es oficial. Fiabilidad: ninguna. Pero por si acaso.</p>
    </aside>
  );
}
