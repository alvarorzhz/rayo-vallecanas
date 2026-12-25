"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

/**
 * 5.33.0 · Filtros recogidos en un botón redondo, hermano de la lupa (SearchToggle). Devuelve dos piezas sueltas para una
 * fila `flex flex-wrap`: el botón y, al abrirlo, el cuadro en una línea propia debajo.
 * Si se entra con algún filtro puesto, el cuadro sale abierto y el botón lleva un puntito rojo. Al elegir dentro no se cierra.
 */
export function FiltersToggle({ active, label = "Ordenar y filtrar", className = "", children }: {
  active: boolean;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(active);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={label} title={label}
        className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 transition active:scale-90 ${className} ${
          open ? "bg-negro text-white ring-negro" : "bg-white text-negro/70 ring-black/10 hover:text-rojo hover:ring-rojo/40"}`}>
        <SlidersHorizontal size={17} strokeWidth={2.4} aria-hidden />
        {active && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rojo ring-2 ring-gris" />}
      </button>
      {open && <div className="search-pop order-last basis-full">{children}</div>}
    </>
  );
}
