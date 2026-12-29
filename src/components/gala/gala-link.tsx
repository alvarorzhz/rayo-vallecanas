"use client";
import { useEffect, useState, type ReactNode } from "react";
import { CalmLink } from "@/components/calm-link";

const PAGE = "/votaciones/rayos-de-oro";

/**
 * 5.46.3 · Enlace de las tarjetas de la gala. Con la pantalla abierta desde antes de la hora, al llegar el momento pasa solo a llevar
 * a la gala; si no, quien miraba la cuenta atrás caía en el palmarés, con el ganador a la vista. No apunta a la gala antes de tiempo
 * porque Next se guarda dos minutos esa vuelta atrás y a la hora en punto seguiría devolviendo a la página.
 */
export function GalaLink({ opensAt, open: already, className, testId, children }: { opensAt: string; open: boolean; className: string; testId?: string; children: ReactNode }) {
  const [open, setOpen] = useState(already);
  useEffect(() => {
    if (already) return;
    // Tres segundos de margen, por los relojes que van algo adelantados
    const look = () => setOpen(Date.now() >= new Date(opensAt).getTime() + 3_000);
    look();
    const t = setInterval(look, 1000);
    return () => clearInterval(t);
  }, [opensAt, already]);
  return <CalmLink href={open || already ? `${PAGE}/gala` : PAGE} className={className} data-testid={testId}>{children}</CalmLink>;
}
