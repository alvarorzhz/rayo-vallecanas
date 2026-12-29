"use client";
import { saveSeenAction } from "@/app/account-actions";

type Mark = Parameters<typeof saveSeenAction>[0];

/**
 * 5.47.2 · Apunta en la cuenta lo ya visto, pero no mientras la app está abierta con la copia del móvil y aún no se sabe si
 * hay versión nueva (quick-open.tsx): la acción vuelve a preparar Inicio en el servidor a la vez que la recarga lo pide, y
 * las dos se frenan entre sí. Si se recarga, no se apunta: lo hará la página nueva.
 */
function whenFresh(run: () => void) {
  if (window.__rvReloading) return;
  if (window.__rvStale || window.__rvQuick) window.addEventListener("rv-quick-done", run, { once: true });
  else run();
}

export function saveSeen(mark: Mark) {
  whenFresh(() => { saveSeenAction(mark).catch(() => {}); });
}

/** Solo la versión vista: por una ruta y no por una acción, que preparaba Inicio otra vez entero nada más abrir. */
export function saveSeenVersion(version: string) {
  whenFresh(() => {
    fetch("/api/novedades/vista", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version }), keepalive: true }).catch(() => {});
  });
}
