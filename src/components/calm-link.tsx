"use client";
import Link from "next/link";
import { useSyncExternalStore, type ComponentProps } from "react";

/**
 * 4.70.2 · Enlace que deja la precarga de su pantalla para cuando la app ya ha arrancado.
 *
 * Next precarga cada enlace que se ve. Al abrir la app eso eran ~20 peticiones a la vez (la barra de abajo, la
 * cabecera, el pie…) que competían con la pantalla que de verdad se estaba abriendo: cada una despertaba un
 * servidor en Vercel y, con la sesión caducada, la renovaba otra vez (medido en producción el 14-12 a las 18:16:
 * 8 servidores nuevos y 7 renovaciones en el mismo segundo, justo después de publicar la 4.69.0). Ahora se espera
 * a que la página haya cargado y pasen unos segundos tranquilos; después precarga como siempre, y tocar la pestaña
 * sigue siendo igual de rápido.
 */
const CALM_MS = 3_000;
let calm = false;
const listeners = new Set<() => void>();
let armed = false;

function arm() {
  if (armed || typeof window === "undefined") return;
  armed = true;
  const go = () => {
    const done = () => { calm = true; listeners.forEach((l) => l()); };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    setTimeout(() => (idle ? idle(done, { timeout: 2_000 }) : done()), CALM_MS);
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

function subscribe(cb: () => void) {
  arm();
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** `false` mientras la app arranca; `true` cuando ya puede precargar. */
export function useCalm() {
  return useSyncExternalStore(subscribe, () => calm, () => false);
}

export function CalmLink(props: ComponentProps<typeof Link>) {
  const ready = useCalm();
  // Antes de estar tranquila, sin precarga; después, la de siempre (o la que pida el enlace)
  return <Link {...props} prefetch={ready ? props.prefetch : false} />;
}
