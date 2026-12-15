"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SPLASH_KEEP } from "@/components/splash";

declare global {
  interface Window { __rvStale?: number; __rvQuick?: boolean }
}

/**
 * 4.70.1 · Hay versión nueva: en vez de recargar a la vista (la pantalla parpadeaba y se repintaba entera), se tapa
 * con la pantalla de carga del escudo y se recarga debajo; la página nueva la mantiene sin repetir la animación de
 * entrada (components/splash.tsx, clave rv-splash-sigue) y la quita en cuanto está lista.
 */
function reloadBehindSplash() {
  try {
    sessionStorage.setItem(SPLASH_KEEP, "1");
  } catch {}
  const el = document.getElementById("splash");
  if (el) {
    el.classList.add("splash-sigue");
    el.classList.remove("splash-gone", "splash-out");
  }
  location.reload();
}

/** 4.70.4 · Cuándo se guarda la copia nueva de la pantalla tras ponerse al día. */
const SAVE_MS = 8000;
/** Lo que tarda como mucho la pantalla de verdad antes de pedir los datos por nuestra cuenta. */
const WAIT_MS = 15000;

/**
 * 4.56.0 · Abrir al momento. Al abrir la app, el service worker (public/sw.js, quickOpen) enseña la última copia
 * guardada de la pantalla y marca la página con window.__rvStale. Aquí se le pregunta cómo ha ido la de verdad:
 * misma versión → se piden los datos nuevos sin recargar; versión nueva → se recarga; el servidor manda a otro
 * sitio (sesión caducada, mantenimiento) → se va allí. Mientras, rueda el balón de carga arriba.
 * 4.70.1 · La recarga por versión nueva va tapada por la pantalla de carga (reloadBehindSplash).
 */
export function QuickOpen() {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!window.__rvStale) return;
    window.__rvStale = 0;
    // Mientras se espera la respuesta, el aviso de versión nueva (force-update.tsx) no recarga por su cuenta:
    // lo hace esto, una sola vez y sin borrar las fotos guardadas
    window.__rvQuick = true;
    setWaiting(true);
    const key = location.pathname + location.search;
    const sw = navigator.serviceWorker;
    let done = false;
    let saveLater: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: string, url?: string | null) => {
      if (done) return;
      done = true;
      sw?.removeEventListener("message", onMessage);
      clearTimeout(timer);
      window.__rvQuick = false;
      if (result === "build") return reloadBehindSplash();
      if (result === "go" && url && url.startsWith("/")) return location.replace(url);
      setWaiting(false);
      start(() => router.refresh());
      window.dispatchEvent(new Event("rv-quick-done"));
      // 4.70.4 · El service worker solo ha comprobado la sesión y la versión: la copia nueva de la pantalla se guarda
      // un rato después, cuando ya se ve todo y han pasado las precargas (components/calm-link.tsx, a los 3 s)
      if (result === "same") saveLater = setTimeout(() => navigator.serviceWorker?.controller?.postMessage({ type: "rv-guardar", key }), SAVE_MS);
    };
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; key?: string; result?: string; url?: string | null } | null;
      if (d?.type === "rv-fresh" && d.key === key) finish(d.result ?? "same", d.url);
    };
    const timer = setTimeout(() => finish("same"), WAIT_MS);
    if (!sw?.controller) {
      finish("same");
      return;
    }
    sw.addEventListener("message", onMessage);
    sw.controller.postMessage({ type: "rv-fresh?", key });
    return () => {
      done = true;
      clearTimeout(saveLater);
      window.__rvQuick = false;
      sw.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [router]);

  if (!waiting && !refreshing) return null;
  return (
    // Mismo balón que al cambiar de pantalla (components/nav-progress.tsx, estilos .run-* en globals.css)
    <div role="progressbar" aria-label="Poniendo al día" className="run-bar pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[60] h-1 bg-dorado/20">
      <div className="run-trail">
        <svg viewBox="0 0 32 32" className="run-ball" aria-hidden>
          <circle cx="16" cy="16" r="14.5" fill="#fff" stroke="#080808" strokeWidth="2" />
          <path d="M16 9.5l5.6 4.1-2.1 6.6h-7l-2.1-6.6z" fill="#080808" />
          <path d="M16 9.5V3.2M21.6 13.6l6-2M19.5 20.2l3.8 5.2M12.5 20.2l-3.8 5.2M10.4 13.6l-6-2" stroke="#080808" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
