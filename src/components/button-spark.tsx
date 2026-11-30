"use client";
import { useEffect } from "react";

const BOLT =
  '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M14.6 2 5.5 13.6h5.6L9.3 22l9.2-11.9h-5.7z" fill="currentColor"/></svg>';

/**
 * 4.41.0 · Destello del rayo en dorado donde se pulsa un botón rojo o negro (Guardar, Nueva venta, Publicar…).
 * Un único oyente para toda la app: no hay que tocar cada botón. Con «reducir movimiento» no sale (globals.css).
 */
export function ButtonSpark() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>(".btn-primary, .btn-dark");
      if (!btn || btn.matches(":disabled, [aria-disabled='true']")) return;
      const r = btn.getBoundingClientRect();
      const s = document.createElement("span");
      s.className = "spark";
      s.setAttribute("aria-hidden", "true");
      s.innerHTML = BOLT;
      s.style.left = `${e.clientX - r.left}px`;
      s.style.top = `${e.clientY - r.top}px`;
      s.addEventListener("animationend", (ev) => ev.target === s && s.remove());
      btn.appendChild(s);
      setTimeout(() => s.remove(), 900);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
