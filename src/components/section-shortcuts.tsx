import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/**
 * 4.31.2 · Accesos de la cabecera de una pestaña (Partidos, Plantilla): el mismo bloque en todas,
 * como mucho 4 baldosas iguales en una fila.
 * 4.40.0 · Cada baldosa es una entrada de estadio: cabecera negra con la franja y el icono en dorado,
 * los mordiscos del troquel y la línea de corte, y la etiqueta en el talón (clases .stub-* en globals.css).
 * Una baldosa con `menu` abre un desplegable en vez de ir a una página (por ejemplo, Exportar).
 */
export type Shortcut = {
  href?: string;
  icon: LucideIcon;
  label: string;
  /** Número en la esquina (por ejemplo, documentos que caducan). */
  badge?: number;
  /** Contenido del desplegable: sustituye al enlace. */
  menu?: React.ReactNode;
  show?: boolean;
};

export const SHORTCUTS_MAX = 4;

const TILE =
  "stub group relative block h-full text-center text-[11.5px] font-bold leading-tight max-[380px]:text-[11px] max-[380px]:tracking-tight transition hover:-translate-y-0.5 active:scale-[0.97] sm:text-xs";

function Inner({ icon: Icon, label, badge }: Shortcut) {
  return (
    <>
      <span className="stub-ticket">
        <span className="stub-head">
          <Icon size={20} className="relative transition group-hover:scale-110" />
        </span>
        <span className={`stub-label ${label.length > 13 ? "!text-[10px] tracking-tight sm:!text-xs" : ""}`}>{label}</span>
      </span>
      {badge != null && badge > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-xs font-black text-[#080808] ring-2 ring-gris">{badge}</span>
      )}
    </>
  );
}

/** `inHeader` (5.36.1): junto al título, en las pantallas anchas de Plantilla; una fila a la derecha, sin tope de 4. */
export function SectionShortcuts({ label, items, inHeader = false }: { label: string; items: Shortcut[]; inHeader?: boolean }) {
  const all = items.filter((x) => x.show !== false);
  const shown = inHeader ? all : all.slice(0, SHORTCUTS_MAX);
  if (!shown.length) return null;
  return (
    // relative z-20: los hijos de la página animan con transform y el desplegable quedaría detrás de lo siguiente
    <nav aria-label={label} className={inHeader ? "relative z-20 grid auto-cols-[6rem] grid-flow-col gap-2.5" : "relative z-20 mb-6 grid grid-cols-4 gap-2 sm:max-w-lg sm:gap-3"}>
      {shown.map((x) =>
        x.menu ? (
          <details key={x.label} className="relative open:z-50">
            <summary className={`${TILE} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}><Inner {...x} /></summary>
            <div className="anim-rise absolute right-0 top-full z-40 mt-2 w-64 space-y-1 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-black/10">{x.menu}</div>
          </details>
        ) : (
          <Link key={x.label} href={x.href!} className={TILE}><Inner {...x} /></Link>
        ),
      )}
    </nav>
  );
}
