"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { badgeNumber } from "@/lib/sistema/pending";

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

const EVENT = "rv-badge";
/** Se acaba de contestar algo de «Te toca» (votación, porra, MVP…): que el número se ponga al día ya. */
export function badgeChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

const supported = () => typeof navigator !== "undefined" && "setAppBadge" in navigator;
const MIN_GAP = 20_000;

/** Inicio ya sabe el número exacto: lo pone sin preguntar. */
export function AppBadge({ count }: { count: number }) {
  useEffect(() => { setBadge(count); }, [count]);
  return null;
}

/** En el resto de pantallas: lo pregunta al volver a la app y al salir, al contestar algo y al cambiar de pantalla (como mucho cada 20 s). */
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
    // Al volver a la app y al salir de ella (p. ej. justo después de votar)
    const onVis = () => refresh(true);
    // Al contestar algo en esta pantalla (convocatoria, votación, porra…): cuando el servidor ya lo ha guardado
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSubmit = () => { clearTimeout(timer); timer = setTimeout(() => refresh(true), 2500); };
    const onAnswered = () => refresh(true);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener(EVENT, onAnswered);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(EVENT, onAnswered);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  return null;
}
