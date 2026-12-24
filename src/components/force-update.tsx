"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { coverReload } from "@/components/splash";
import { needsReload, needsVersionReload } from "@/lib/sistema/app-settings";

const KEY = "rv_reload_seen";
const EVERY = 60_000;
const VERSION_KEY = "rv_version_try";

/**
 * 4.38.6 · ¿Ha escrito algo en esta pantalla que aún no ha enviado? Entonces la versión nueva espera a que cambie de
 * pantalla: si no, al volver a la app (p. ej. de copiar algo en WhatsApp) se recargaba y perdía lo escrito.
 */
let typing = false;
if (typeof document !== "undefined") {
  document.addEventListener("input", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "TEXTAREA" || t.isContentEditable || (t.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "submit"].includes((t as HTMLInputElement).type)))) typing = true;
  }, true);
  document.addEventListener("submit", () => { typing = false; }, true);
}

/**
 * Fotos y escudos guardados en el móvil (public/sw.js). Cada subida lleva nombre nuevo, así que nunca se quedan
 * viejos: 4.70.1 · no se borran al recargar (antes, tras cada versión nueva, todos los escudos y fotos se volvían a
 * descargar y mientras tanto salía el escudo genérico).
 */
const KEEP_CACHE = "rv-fotos";

/**
 * Borra las cachés de la app y recarga con la última versión.
 * 5.31.1 · Tapada con el escudo desde el principio: antes, al volver a la app con versión nueva, la pantalla se quedaba
 * vacía y el contador con rayas a la vista. Buscar el service worker nuevo no espera más de 3 s.
 */
async function hardReload() {
  coverReload();
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.race([Promise.all(regs.map((r) => r.update().catch(() => undefined))), new Promise((ok) => setTimeout(ok, 3000))]);
    if ("caches" in window) await Promise.all((await caches.keys()).filter((k) => k !== KEEP_CACHE).map((k) => caches.delete(k)));
  } catch { /* recarga igualmente */ }
  location.reload();
}

/** 4.38.5 · ¿Hay versión nueva publicada? Se apunta para intentarlo una sola vez por versión. */
function newVersion(current: string, server: string | null | undefined): boolean {
  try {
    if (!needsVersionReload(current, server, sessionStorage.getItem(VERSION_KEY))) return false;
    sessionStorage.setItem(VERSION_KEY, server!);
    return true;
  } catch {
    return false;
  }
}

/** Guarda la marca vista y dice si hay que recargar. Sin almacenamiento, nunca (mejor que recargar en bucle). */
function check(reloadAt: string | null): boolean {
  try {
    const seen = localStorage.getItem(KEY);
    localStorage.setItem(KEY, reloadAt ?? "0");
    return needsReload(seen, reloadAt);
  } catch {
    return false;
  }
}

/**
 * 4.31.0 · Los mandos llegan a cada móvil sin esperar:
 * · «Forzar actualización»: si la marca es nueva para este móvil, se recarga con la última versión.
 * · Cualquier otro cambio (mensaje fijo, apartados apagados…): se refresca la pantalla por detrás.
 * · 4.38.5: si hay versión nueva publicada, se recarga para cogerla (y sale la ventana de Novedades).
 * Se mira al abrir la app, al cambiar de pantalla y al volver a la app (como mucho cada minuto).
 * 4.38.6: la versión nueva no recarga mientras hay algo escrito sin enviar (espera al cambio de pantalla).
 */
export function ForceUpdate({ reloadAt, stamp, version }: { reloadAt: string | null; stamp: string | null; version: string }) {
  const router = useRouter();
  const path = usePathname();
  // En Mandos (donde se pulsa el botón) solo se apunta la marca: quien lo pulsa ve el «Hecho» sin que se le recargue
  const here = path === "/admin/mandos";
  const last = useRef(Date.now());
  const stampRef = useRef(stamp);
  useEffect(() => { stampRef.current = stamp; }, [stamp]);

  useEffect(() => {
    if (check(reloadAt) && !here) void hardReload();
  }, [reloadAt, here]);

  useEffect(() => {
    // Ha cambiado de pantalla: lo que estuviera escribiendo ya no está
    typing = false;
    const look = async () => {
      // 4.70.1 · La app se ha abierto con una copia guardada y aún no se sabe si hay versión nueva: de eso se encarga
      // quick-open.tsx (recarga una sola vez, tapada). Si no, recargaban los dos a la vez. Se mira en la siguiente.
      if (window.__rvStale || window.__rvQuick) return;
      if (Date.now() - last.current < EVERY) return;
      last.current = Date.now();
      try {
        const r = await fetch("/api/app-status", { cache: "no-store" });
        if (!r.ok) return;
        const st = (await r.json()) as { reload_at: string | null; updated_at: string | null; version?: string };
        if (check(st.reload_at) && location.pathname !== "/admin/mandos") return void hardReload();
        // 4.38.5 · Versión nueva publicada: se recarga al abrir, cambiar de pantalla o volver a la app (nunca a mitad
        // de escribir algo) y al cargar la nueva sale la ventana de Novedades
        // 4.38.6 · …salvo si tiene algo escrito sin enviar: se mira otra vez en cuanto cambie de pantalla
        if (typing && st.version && st.version !== version) last.current = 0;
        else if (newVersion(version, st.version)) return void hardReload();
        const t = (x: string | null) => (x ? new Date(x).getTime() : 0);
        if (st.updated_at && t(st.updated_at) !== t(stampRef.current)) router.refresh();
      } catch { /* sin conexión: ya mirará en la siguiente */ }
    };
    void look();
    const onVisible = () => { if (document.visibilityState === "visible") void look(); };
    document.addEventListener("visibilitychange", onVisible);
    // Cuando quick-open.tsx ya sabe que la copia era de esta misma versión, se mira lo demás (forzar actualización…)
    const onQuickDone = () => void look();
    window.addEventListener("rv-quick-done", onQuickDone);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("rv-quick-done", onQuickDone);
    };
  }, [path, router, version]);
  return null;
}
