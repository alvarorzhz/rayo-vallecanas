"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { esMadrugada, horaForzada, relojMadrid, type Reloj } from "@/lib/fiestas/madrugada-reloj";

/*
 * 4.46.2 · Lo poco de la sorpresa de madrugada que hace falta en todas las pantallas: saber si es de madrugada
 * (gorro del escudo) y, solo entonces, descargar el árbitro con su parte (night-egg.tsx).
 */

const FORCE_KEY = "rv-madrugada";
export const AWAY_MS = 10 * 60 * 1000;

const NightEgg = dynamic(() => import("@/components/night-egg").then((m) => m.NightEgg), { ssr: false });

function forced(): string | null {
  try {
    const q = new URLSearchParams(location.search).get("madrugada");
    if (q === "off") sessionStorage.removeItem(FORCE_KEY);
    else if (q) sessionStorage.setItem(FORCE_KEY, q);
    return sessionStorage.getItem(FORCE_KEY);
  } catch {
    return null;
  }
}

/** Hora de Madrid (o la fingida para probar) si es de madrugada; null si no. */
export function nightClock(): { now: Reloj; test: boolean } | null {
  const real = relojMadrid(new Date());
  const f = horaForzada(forced(), real);
  const now = f ?? real;
  return esMadrugada(now) ? { now, test: !!f } : null;
}

/** ¿Es de madrugada? Para el gorro del escudo. */
export function useMadrugada() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const check = () => setN(!!nightClock());
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, []);
  return n;
}

/**
 * Monta la sorpresa de madrugada sin cargarla de día. Mira la hora al abrir, cada minuto y al volver a la app.
 * Si la madrugada empieza con la app abierta, la sorpresa se monta «vigilando» (no cuenta como entrar).
 */
export function NightLoader() {
  const [mode, setMode] = useState<"enter" | "watch" | null>(null);
  useEffect(() => {
    let hiddenAt = 0;
    const check = (entering: boolean) => {
      if (nightClock()) setMode((m) => m ?? (entering ? "enter" : "watch"));
    };
    check(true);
    const t = setInterval(() => check(false), 60_000);
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) check(true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return mode ? <NightEgg watch={mode === "watch"} /> : null;
}

/** Gorro de dormir y unas zetas sobre el escudo. */
export function Nightcap({ size }: { size: number }) {
  return (
    <>
      <svg aria-hidden viewBox="0 0 40 34" width={size} height={size * 0.85} className="pointer-events-none absolute"
        style={{ left: "26%", top: -size * 0.36, transform: "rotate(-14deg)" }}>
        <path d="M3 28 C6 14 14 5 25 6 C31 7 33 12 30 18 C28 22 31 25 33 27 Z" fill="#7B93EC" />
        {/* Rayas del pijama */}
        <path d="M9 17 L17 27 M15 10 L24 26 M22 7 L29 21" stroke="#C9D5FF" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="1" y="25" width="33" height="7" rx="3.5" fill="#fff" />
        <circle cx="33" cy="17" r="4.2" fill="#D5AF32" />
      </svg>
      <span aria-hidden className="pointer-events-none absolute -right-3 -top-2 text-[11px] font-black leading-none text-white/90">
        <span className="noche-z absolute">z</span>
        <span className="noche-z absolute" style={{ animationDelay: "1s" }}>z</span>
        <span className="noche-z absolute" style={{ animationDelay: "2s" }}>Z</span>
      </span>
    </>
  );
}

