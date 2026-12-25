"use client";

import Form from "next/form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";

/**
 * 4.70.0 · Buscadores discretos: en vez de una barra fija, una lupa redonda que abre el campo al tocarla.
 *
 * Devuelve dos piezas sueltas (la lupa y el campo) para meterlas en una fila `flex flex-wrap`: la lupa se queda al
 * final de la fila y el campo, al abrirse, baja a una línea propia debajo (`basis-full order-last`).
 * La búsqueda sigue siendo un formulario GET (?q=) que se resuelve en el servidor; con `next/form` no recarga la página.
 * Si se entra con una búsqueda puesta, el campo sale abierto y la lupa lleva un puntito rojo.
 */
export function SearchToggle({ action, value, placeholder, label, hidden = {}, clearHref, name = "q", className = "ml-auto" }: {
  /** Ruta de la pantalla («/partidos»). */
  action: string;
  /** Lo que se está buscando ahora (de la URL). */
  value?: string | null;
  placeholder: string;
  /** Para lectores de pantalla («Buscar rival»). */
  label: string;
  /** Lo demás de la URL que hay que conservar (vista, temporada…). */
  hidden?: Record<string, string | null | undefined>;
  /** Adónde ir al quitar la búsqueda (la misma pantalla sin ?q=). */
  clearHref: string;
  name?: string;
  /** Por defecto se va al final de la fila; sin margen si ya hay otro botón delante que empuja. */
  className?: string;
}) {
  const active = !!value?.trim();
  const [open, setOpen] = useState(active);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Al volver a la pantalla con otra búsqueda (o sin ella), el campo se pone a juego
  useEffect(() => { if (active) setOpen(true); }, [active]);

  const close = () => {
    setOpen(false);
    if (active) router.replace(clearHref, { scroll: false });
  };
  const toggle = () => {
    if (open) return close();
    setOpen(true);
    // El teclado del móvil solo sale si el foco llega en el mismo toque
    requestAnimationFrame(() => input.current?.focus());
  };

  return (
    <>
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? "Cerrar la búsqueda" : label}
        title={label}
        className={`relative ${className} grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 transition active:scale-90 ${
          open ? "bg-negro text-white ring-negro" : "bg-white text-negro/70 ring-black/10 hover:text-rojo hover:ring-rojo/40"}`}>
        <Search size={17} strokeWidth={2.4} aria-hidden />
        {active && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rojo ring-2 ring-gris" />}
      </button>
      {open && (
        <Form action={action} role="search" className="search-pop order-last basis-full">
          {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <div className={`flex h-11 items-center gap-2 rounded-xl bg-white pl-3 pr-1 ring-1 transition focus-within:ring-2 focus-within:ring-dorado ring-black/10`}>
            <Search size={16} aria-hidden className="shrink-0 text-negro/45" />
            <input ref={input} name={name} type="search" enterKeyHint="search" autoComplete="off" maxLength={60}
              defaultValue={value ?? ""} placeholder={placeholder} aria-label={label}
              onKeyDown={(e) => { if (e.key === "Escape") close(); }} style={{ outline: "none" }}
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-negro/40 [&::-webkit-search-cancel-button]:appearance-none" />
            <button type="button" onClick={close} aria-label={active ? "Quitar la búsqueda" : "Cerrar"}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-negro/55 hover:bg-black/5 hover:text-rojo">
              <X size={16} aria-hidden />
            </button>
          </div>
        </Form>
      )}
    </>
  );
}

/**
 * 4.70.0 · La misma lupa para pantallas con un cuadro de filtros entero (Ventas, Movimientos): muestra u oculta el
 * cuadro (`target` es su id; el servidor lo pinta con `hidden` si no hay ningún filtro puesto).
 */
export function FilterToggle({ target, active, label = "Buscar y filtrar" }: { target: string; active: boolean; label?: string }) {
  const [open, setOpen] = useState(active);
  const toggle = () => {
    const panel = document.getElementById(target);
    if (!panel) return;
    const next = !open;
    panel.hidden = !next;
    setOpen(next);
    if (next) requestAnimationFrame(() => panel.querySelector<HTMLInputElement>("input[name=q]")?.focus());
  };
  return (
    <button type="button" onClick={toggle} aria-expanded={open} aria-controls={target} aria-label={label} title={label}
      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full ring-1 transition active:scale-90 ${
        open ? "bg-negro text-white ring-negro" : "bg-white text-negro/70 ring-black/10 hover:text-rojo hover:ring-rojo/40"}`}>
      <Search size={18} strokeWidth={2.4} aria-hidden />
      {active && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rojo ring-2 ring-gris" />}
    </button>
  );
}

/** Línea de resultados bajo el buscador («3 partidos contra «piza» · Quitar búsqueda»). */
export function SearchResultLine({ children, clearHref }: { children: ReactNode; clearHref: string }) {
  return (
    <p className="mb-3 text-sm text-negro/65" aria-live="polite">
      {children} · <Link href={clearHref} scroll={false} className="font-semibold text-rojo">Quitar búsqueda</Link>
    </p>
  );
}
