"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { DIRECT, INTERNAL, webPage, webSource } from "@/lib/auditoria/web-visits";

/** Ya se ha contado una página desde que se abrió la web: las siguientes son paseos por dentro. */
let opened = false;
const last = new Map<string, number>();
const COOKIE = "rv-visita";

/**
 * 5.22.0 · Suma una visita a la web del club (Gestión → Uso → Web). No manda nada que diga quién es: solo la página,
 * de qué web viene y si es la primera del día en este navegador. Eso último lo recuerda el propio navegador con una
 * cookie que solo dice «1» y caduca a medianoche (exenta de consentimiento: guía de la AEPD de medición de audiencia).
 */
export function WebVisitTracker() {
  const path = usePathname();
  useEffect(() => {
    const page = webPage(path);
    if (!page || navigator.webdriver) return;
    // Recargar o ir y volver en menos de un minuto no cuenta otra vez
    if (Date.now() - (last.get(page) ?? 0) < 60_000) return;
    const t = setTimeout(() => {
      last.set(page, Date.now());
      const first = !opened;
      opened = true;
      const fresh = !document.cookie.split("; ").some((c) => c.startsWith(`${COOKIE}=`));
      if (fresh) {
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        document.cookie = `${COOKIE}=1; expires=${midnight.toUTCString()}; path=/; samesite=lax`;
      }
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const again = first && !fresh && nav?.type !== undefined && nav.type !== "navigate";
      if (again && nav?.type === "reload") return;
      const from = webSource(document.referrer, location.host, navigator.userAgent);
      // Llega de fuera, o es lo primero que abre hoy (aunque la pestaña llevara abierta desde ayer)
      const entry = fresh || (first && !again && from !== INTERNAL);
      const source = !entry ? INTERNAL : from === INTERNAL ? DIRECT : from;
      fetch("/api/visita", {
        method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, source, entry, fresh, touch: navigator.maxTouchPoints }),
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [path]);
  return null;
}
