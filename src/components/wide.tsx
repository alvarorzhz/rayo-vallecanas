"use client";
import { useLayoutEffect, useSyncExternalStore } from "react";

/** Desde aquí hay dos columnas: el mismo corte que `ancho` en globals.css (--breakpoint-ancho). */
const WIDE = "(width >= 67.5rem)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/**
 * 5.38.0 · Algo que en el ancho va en otra columna y dentro de otra tarjeta: se escribe en los dos sitios y sale en uno.
 * El servidor no sabe el ancho, así que manda los dos y el CSS esconde el que no toca; al arrancar, ese se quita del
 * todo (dos copias tendrían los mismos `id`).
 */
export function OnlyAt({ wide, children }: { wide: boolean; children: React.ReactNode }) {
  const now = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => null);
  if (now !== null && now !== wide) return null;
  return <div className={wide ? "hidden ancho:block" : "ancho:hidden"}>{children}</div>;
}

/** 5.38.0 · Con sitio de sobra, los apartados marcados con `data-abre-ancho` entran abiertos. Se pueden cerrar igual. */
export function OpenFoldsWhenWide() {
  useLayoutEffect(() => {
    const go = () => {
      if (!window.matchMedia(WIDE).matches) return;
      for (const el of document.querySelectorAll<HTMLDetailsElement>("details[data-abre-ancho]")) el.open = true;
    };
    go();
    return subscribe(go);
  }, []);
  return null;
}
