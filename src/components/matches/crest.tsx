"use client";
import { useEffect, useRef, useState } from "react";
import { rivalColor, rivalShort, type Rival } from "@/lib/partidos/matches";

/**
 * Escudo del rival (el suyo o uno genérico con sus siglas) o el nuestro.
 * 4.63.1 · Si la imagen no llega (p. ej. una pantalla guardada que apunta a un escudo ya sustituido), sale el
 * genérico con sus siglas en vez de un hueco vacío.
 * 4.64.4 · Mientras carga también se ve el genérico (en iPhone una petición colgada no da error y quedaba el
 * hueco), y si a los 5 s no ha llegado se pide otra vez.
 * 4.70.1 · El genérico ya no sale al abrir: la imagen se ve desde el primer momento y el genérico solo aparece si
 * tarda más de 1,5 s o no llega.
 */
export function Crest({ rival, us = false, size = 48, className = "" }: { rival?: Pick<Rival, "name" | "short_name" | "color" | "crest_url"> | null; us?: boolean; size?: number; className?: string }) {
  if (us || !rival) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/escudo.png" alt="" width={size} height={Math.round(size * 1.19)} style={{ width: size, height: size * 1.19 }} className={`object-contain drop-shadow-lg ${className}`} />;
  }
  return <RivalCrest rival={rival} size={size} className={className} />;
}

/** Si la imagen no ha llegado en este tiempo, se vuelve a pedir una vez (una petición colgada no avisa nunca). */
const RETRY_MS = 5000;
/**
 * 4.70.1 · Margen antes de enseñar el genérico. Al abrir la app el escudo suele estar ya en el móvil (el service
 * worker lo guarda) y llega en unos milisegundos: si el genérico saliera desde el principio se vería un instante y
 * luego cambiaría al de verdad, que es justo lo que molestaba.
 */
const GRACE_MS = 1500;

type CrestState = "pending" | "slow" | "ok" | "failed";

function RivalCrest({ rival, size, className }: { rival: Pick<Rival, "name" | "short_name" | "color" | "crest_url">; size: number; className: string }) {
  const url = rival.crest_url;
  // Estado por URL: si cambia el escudo (pantalla guardada → pantalla nueva) se empieza de cero.
  // «pending»: la imagen se pinta tal cual desde el HTML (sin esperar a que arranque la app) y sin genérico.
  // «slow»: pasado el margen sin llegar, se pone el genérico debajo hasta que llegue (o para siempre si falla).
  const [st, setSt] = useState<{ url: string | null; state: CrestState; retried: boolean }>({ url, state: "pending", retried: false });
  const cur = st.url === url ? st : { url, state: "pending" as const, retried: false };
  const imgRef = useRef<HTMLImageElement | null>(null);
  const waiting = cur.state === "pending" || cur.state === "slow";

  useEffect(() => {
    if (!url || !waiting) return;
    const el = imgRef.current;
    if (el?.complete) {
      setSt({ url, state: el.naturalWidth > 0 ? "ok" : "failed", retried: cur.retried });
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (cur.state === "pending") timers.push(setTimeout(() => setSt({ url, state: "slow", retried: cur.retried }), GRACE_MS));
    if (!cur.retried) timers.push(setTimeout(() => setSt({ url, state: "slow", retried: true }), RETRY_MS));
    return () => timers.forEach(clearTimeout);
  }, [url, waiting, cur.state, cur.retried]);

  const generic = <GenericCrest rival={rival} size={size} />;
  if (!url || cur.state === "failed") return <span className={`inline-block ${className}`}>{generic}</span>;
  const src = cur.retried ? `${url}${url.includes("?") ? "&" : "?"}r=1` : url;
  return (
    <span className={`inline-grid place-items-center ${className}`} style={{ width: size, height: size * 1.19 }}>
      {cur.state === "slow" && <span className="[grid-area:1/1]">{generic}</span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={src} ref={imgRef} src={src} alt="" width={size} height={size} style={{ width: size, height: size * 1.19 }}
        className={`object-contain drop-shadow-lg [grid-area:1/1] ${cur.state === "slow" ? "opacity-0" : ""}`}
        onLoad={(e) => setSt({ url, state: e.currentTarget.naturalWidth > 0 ? "ok" : "failed", retried: cur.retried })}
        onError={() => setSt(cur.retried ? { url, state: "failed", retried: true } : { url, state: "slow", retried: true })} />
    </span>
  );
}

/** Escudo genérico: el color del rival y sus siglas. */
function GenericCrest({ rival, size }: { rival: Pick<Rival, "name" | "short_name" | "color">; size: number }) {
  const c = rivalColor(rival);
  return (
    <svg viewBox="0 0 40 48" width={size} height={size * 1.2} aria-hidden className="drop-shadow-lg">
      <path d="M20 1 L38 6 V22 C38 34 30 42 20 47 C10 42 2 34 2 22 V6 Z" fill={c} stroke="#fff" strokeWidth="2" />
      <path d="M2 16 H38 V22 H2 Z" fill="rgba(255,255,255,0.18)" />
      <text x="20" y="31" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontWeight="900" fontStyle="italic" fontSize={rivalShort(rival).length > 3 ? 10 : 12} fill="#fff">
        {rivalShort(rival)}
      </text>
    </svg>
  );
}
