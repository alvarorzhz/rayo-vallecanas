"use client";
import { useEffect, useState } from "react";

/** La pestaña (primer tramo de la dirección): «/partidos/123» y «/partidos» son la misma. */
const section = (path: string) => path.split("/")[1] ?? "";

/**
 * 4.41.0 · Al cambiar de pestaña, la franja roja y dorada cruza la pantalla en menos de medio segundo,
 * como en las repeticiones de la tele. Dentro de la misma pestaña no sale. Con «reducir movimiento», tampoco.
 * 4.41.1 · Sale al tocar el enlace, mientras se espera al servidor, y no cuando llega la página nueva:
 * antes coincidía con el pintado de la pantalla y lo retrasaba en los móviles más lentos.
 */
export function PageWipe() {
  const [run, setRun] = useState(0);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (section(url.pathname) === section(location.pathname)) return;
      setRun((n) => n + 1);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (!run) return null;
  return (
    <div key={run} aria-hidden className="wipe" onAnimationEnd={() => setRun(0)}>
      <span className="wipe-band" />
    </div>
  );
}
