import Link from "next/link";
import type { ReactNode } from "react";

/**
 * 4.48.0 · Pestañas para cambiar la vista dentro de la misma pantalla (auditoría UX/UI, hallazgo 7).
 * Antes cada pantalla tenía las suyas (cajas blancas, pastillas, botones con borde…). Ahora hay dos piezas:
 * - Para ir a otra pantalla: las entradas (SectionShortcuts).
 * - Para cambiar lo que se ve aquí (vista, temporada, periodo, orden): estas pestañas grises, con la elegida en negro.
 */
export type ViewTab = { key: string; href: string; label: ReactNode; on: boolean };

export function ViewTabs({ label, items, className = "", replace = false }: {
  /** Nombre para lectores de pantalla («Vista», «Temporada»…). */
  label: string;
  items: ViewTab[];
  className?: string;
  /** Cambiar sin añadir al historial (por ejemplo, los apartados de un cajón). */
  replace?: boolean;
}) {
  if (items.length < 2) return null;
  return (
    <nav aria-label={label}
      className={`flex max-w-full gap-1 overflow-x-auto rounded-xl bg-black/5 p-1 [scrollbar-width:none] ${className}`}>
      {items.map((t) => (
        <Link key={t.key} href={t.href} replace={replace} scroll={false} aria-current={t.on ? "page" : undefined}
          className={`flex min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-bold transition ${
            t.on ? "tab-on bg-negro text-white shadow" : "text-negro/65 hover:text-negro"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
