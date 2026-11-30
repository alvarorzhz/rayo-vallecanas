"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** La pestaña (primer tramo de la dirección): «/partidos/123» y «/partidos» son la misma. */
const section = (path: string) => path.split("/")[1] ?? "";

/**
 * 4.41.0 · Al cambiar de pestaña, la franja roja y dorada cruza la pantalla en menos de medio segundo,
 * como en las repeticiones de la tele. Dentro de la misma pestaña no sale. Con «reducir movimiento», tampoco.
 */
export function PageWipe() {
  const path = usePathname();
  const prev = useRef(section(path));
  const [run, setRun] = useState(0);

  useEffect(() => {
    const now = section(path);
    if (now === prev.current) return;
    prev.current = now;
    setRun((n) => n + 1);
  }, [path]);

  if (!run) return null;
  return (
    <div key={run} aria-hidden className="wipe" onAnimationEnd={() => setRun(0)}>
      <span className="wipe-band" />
    </div>
  );
}
