"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { badgeNumber } from "@/lib/pending";

/**
 * 4.46.0 · El número del icono de la app, como en WhatsApp: cuántas cosas de «Te toca» te esperan.
 * Donde el sistema no lo admite (navegador sin instalar, iPhone sin avisos activados) simplemente no sale.
 */
type BadgeNav = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

export function setBadge(n: number) {
  const nav = (typeof navigator !== "undefined" ? navigator : null) as BadgeNav | null;
  if (!nav?.setAppBadge) return;
  const v = badgeNumber(n);
  (v ? nav.setAppBadge(v) : nav.clearAppBadge?.() ?? nav.setAppBadge(0)).catch(() => {});
}

const supported = () => typeof navigator !== "undefined" && "setAppBadge" in navigator;
const MIN_GAP = 20_000;

/** Inicio ya sabe el número exacto: lo pone sin preguntar. */
export function AppBadge({ count }: { count: number }) {
  useEffect(() => { setBadge(count); }, [count]);
  return null;
}

/** En el resto de pantallas: lo pregunta al volver a la app, al cambiar de pantalla (como mucho cada 20 s) y al salir. */
export function AppBadgeSync() {
  const pathname = usePathname();
  const last = useRef(0);

  const refresh = (force = false) => {
    if (!supported() || (!force && Date.now() - last.current < MIN_GAP)) return;
    last.current = Date.now();
    fetch("/api/pendientes", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && typeof j.count === "number") setBadge(j.count); })
      .catch(() => {});
  };

  // Al cambiar de pantalla (Inicio ya lo pone solo)
  useEffect(() => { if (pathname !== "/") refresh(); }, [pathname]);

  useEffect(() => {
    if (!supported()) return;
    const onVis = () => {
      if (document.visibilityState === "visible") refresh(true);
      // Al salir de la app (p. ej. tras votar), que lo ponga al día el service worker, que sigue vivo un momento más
      else navigator.serviceWorker?.controller?.postMessage({ type: "badge-refresh" });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return null;
}
