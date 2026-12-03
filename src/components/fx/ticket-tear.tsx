"use client";
import { useState } from "react";
import { usePlayOnce } from "./play";

/**
 * 4.50.0 · Venta recién registrada: el resguardo del boleto (lo que se lleva el comprador) se arranca por la
 * línea de puntos y sale volando, y debajo aparecen los botones para mandarle el justificante. Una vez por venta y dispositivo, menos de 1 s.
 * Va encima de la tarjeta de la venta nueva (el padre, debajo de «¡Venta registrada!», tiene position relative) y no tapa los toques.
 */
export function TicketTear({ saleId, buyer, numbers }: { saleId: string; buyer: string; numbers: string }) {
  const play = usePlayOnce(`tear:${saleId}`);
  const [gone, setGone] = useState(false);
  if (!play || gone) return null;
  return (
    <div aria-hidden className="ticket-tear pointer-events-none absolute inset-0 z-10"
      onAnimationEnd={(e) => { if (e.animationName === "tear-off") setGone(true); }}>
      <div className="ticket-tear-piece flex h-full flex-col items-center justify-center gap-1 border-t-2 border-dashed border-rojo/60 bg-white px-4 text-center">
        <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-rojo">Para {buyer}</span>
        <span className="max-w-full truncate font-mono text-3xl font-black tracking-wider text-negro">{numbers}</span>
        <span className="sport text-sm font-black tracking-wide text-negro/60">RAYO VALLECAÑAS ⚡</span>
      </div>
    </div>
  );
}
