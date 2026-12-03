"use client";
import { useEffect, useState } from "react";
import { firstTime } from "./once";

/** 4.49.0 · ¿Pide el móvil «reducir movimiento»? (solo en el navegador) */
export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 4.49.0 · true tras montar si la animación de esa clave no ha salido todavía en este dispositivo
 * (y no se pide reducir movimiento). Sin clave, sale cada vez que se monta.
 */
export function usePlayOnce(key: string | null, enabled = true): boolean {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!enabled || reducedMotion()) return;
    if (key && !firstTime(key)) return;
    setPlay(true);
  }, [key, enabled]);
  return play;
}
