"use client";
import { useEffect, useRef, useState } from "react";
import { firstTime } from "./once";
import { reducedMotion } from "./play";

/**
 * 4.50.0 · Sello dorado «PAGADO» (cuota o venta pagada del todo). Se ve siempre quieto; cae de golpe la primera
 * vez que este dispositivo la ve pagada o justo cuando se acaba de pagar con la pantalla abierta.
 */
export function PaidStamp({ id, paid, className = "", label = "Pagado" }: { id: string; paid: boolean; className?: string; label?: string }) {
  const before = useRef(paid);
  const [play, setPlay] = useState(0);
  useEffect(() => {
    const was = before.current;
    before.current = paid;
    if (!paid || reducedMotion()) return;
    const fresh = firstTime(`paid:${id}`);
    if (fresh || was === false) setPlay((n) => n + 1);
  }, [paid, id]);
  if (!paid) return null;
  return (
    <span key={play} role="img" aria-label={label} className={`paid-stamp ${play ? "is-playing" : ""} ${className}`}>{label}</span>
  );
}
