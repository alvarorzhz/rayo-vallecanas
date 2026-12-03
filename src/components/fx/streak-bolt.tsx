"use client";
import { useEffect, useRef, useState } from "react";
import { firstTime } from "./once";
import { reducedMotion } from "./play";

const BOLT = "M14 1 3 18h7l-2 13 13-18h-7z";

/**
 * 4.50.0 · Racha en marcha: un rayo que se carga de dorado de abajo arriba y da un fogonazo. Una vez por racha
 * y número (si la racha crece, vuelve a salir), cuando se ve en pantalla. Nada en bucle.
 */
export function StreakBolt({ id, size = 26 }: { id: string; size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      if (firstTime(`streak:${id}`)) setPlay(true);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  return (
    <span ref={ref} aria-hidden className={`streak-bolt ${play ? "is-playing" : ""}`} style={{ width: size * 0.75, height: size }}>
      <span className="streak-glow" />
      <svg viewBox="0 0 24 32" className="streak-off"><path d={BOLT} /></svg>
      <svg viewBox="0 0 24 32" className="streak-on"><path d={BOLT} /></svg>
    </span>
  );
}
