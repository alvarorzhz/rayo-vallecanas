"use client";
import { useEffect, useState } from "react";
import { firstTime } from "./once";

/** 4.50.0 · ¿Pide el móvil «reducir movimiento»? (solo en el navegador) */
export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 4.50.0 · true tras montar si la animación de esa clave no ha salido todavía en este dispositivo
 * (y no se pide reducir movimiento). Sin clave, sale cada vez que se monta.
 */
export function usePlayOnce(key: string | null, enabled = true): boolean {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!enabled || reducedMotion()) return;
    // 4.71.0 · Al abrir la app, la pantalla del escudo tapa todo un segundo o más: la animación espera a que se vaya
    // (si no, se acababa debajo y nadie la veía) y solo entonces se da por vista.
    return afterSplash(() => {
      if (key && !firstTime(key)) return;
      setPlay(true);
    });
  }, [key, enabled]);
  return play;
}

/** 4.71.0 · Llama a `go` cuando la pantalla del escudo (components/splash.tsx) ya se está yendo, o al momento si no está. */
export function afterSplash(go: () => void): () => void {
  const el = document.getElementById("splash");
  const up = () => !!el && !el.classList.contains("splash-out") && !el.classList.contains("splash-gone");
  if (!up()) {
    go();
    return () => {};
  }
  const obs = new MutationObserver(() => {
    if (up()) return;
    obs.disconnect();
    go();
  });
  obs.observe(el!, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}
