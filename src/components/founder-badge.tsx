import { Zap } from "lucide-react";

/**
 * 4.61.0 · Insignia del impulsor del club (profiles.is_founder): el superadministrador que nadie puede quitar.
 * `full`: placa grande con la segunda línea («Programador principal»); si no, una chapa pequeña junto al nombre.
 */
export function FounderBadge({ full = false, className = "" }: { full?: boolean; className?: string }) {
  if (!full)
    return (
      <span title="Impulsor del club · Programador principal"
        className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-negro px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-dorado ring-1 ring-dorado/60 ${className}`}>
        <Zap size={11} className="fill-dorado" aria-hidden /> Impulsor
      </span>
    );
  return (
    <span className={`inline-flex items-center gap-2.5 rounded-xl bg-negro py-1.5 pl-2 pr-3.5 text-left ring-1 ring-dorado/70 shadow-[0_0_0_3px_rgba(212,175,55,0.15)] ${className}`}>
      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-dorado text-negro">
        <Zap size={18} className="fill-negro" />
      </span>
      <span className="leading-tight">
        <span className="block text-xs font-black uppercase tracking-[0.18em] text-dorado">Impulsor del club</span>
        <span className="block text-[11px] font-semibold text-white/75">Programador principal</span>
      </span>
    </span>
  );
}
