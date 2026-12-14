"use client";

import { CalmLink as Link } from "@/components/calm-link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NEWS_NAME } from "@/lib/noticias/news";

const SEEN_KEY = "rv-voz-visto";
const FRESH_MS = 48 * 3_600_000;

/**
 * 4.39.2 · El acceso a La Voz en la cabecera del móvil: una mini cabecera del periódico («La Voz ⚡») en vez del
 * icono gris. Si hay una pieza publicada después de tu última visita a La Voz en este móvil, lleva el sello
 * «¡Nuevo!». La primera vez (sin visita apuntada) solo cuenta lo de las últimas 48 h. Sin base de datos: la
 * visita se guarda en el navegador.
 */
export function VozButton({ latest }: { latest: string | null }) {
  const path = usePathname();
  const [fresh, setFresh] = useState(false);

  useEffect(() => {
    const at = latest ? Date.parse(latest) : NaN;
    let seen: number | null = null;
    try {
      const v = localStorage.getItem(SEEN_KEY);
      seen = v ? Number(v) : null;
      if (path === "/la-voz" || path.startsWith("/la-voz/")) {
        localStorage.setItem(SEEN_KEY, String(Date.now()));
        setFresh(false);
        return;
      }
    } catch {
      // Sin almacenamiento (modo privado): se trata como primera visita
    }
    if (Number.isNaN(at)) return setFresh(false);
    setFresh(seen != null && Number.isFinite(seen) ? at > seen : Date.now() - at < FRESH_MS);
  }, [latest, path]);

  return (
    <Link
      href="/la-voz"
      aria-label={fresh ? `${NEWS_NAME}: hay noticias nuevas` : NEWS_NAME}
      data-tour="/la-voz"
      className="voz-btn hit relative flex h-8 items-center gap-1 whitespace-nowrap rounded-md border-b-[3px] border-rojo bg-white px-2 text-negro shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform active:scale-95"
    >
      <span className="news-head text-[15px] font-black leading-none">La Voz</span>
      <span aria-hidden className="text-sm leading-none text-dorado max-[359px]:hidden">⚡</span>
      {fresh && <span aria-hidden className="voz-nuevo">¡Nuevo!</span>}
    </Link>
  );
}
