"use client";
import { useEffect } from "react";

const KEY = "rv-splash-visto";
/** 4.70.1 · Recarga por versión nueva (quick-open.tsx): la pantalla de carga sigue puesta, sin volver a animarse. */
export const SPLASH_KEEP = "rv-splash-sigue";

/**
 * Oculta la pantalla de carga cuando la app ya está lista.
 * 4.46.2 · En cuanto la app responde (este efecto corre al terminar de arrancar React), sin esperar al evento «load»,
 * que espera a todas las fotos, y sin el mínimo de 0,7 s extra: solo se asegura de que el escudo haya estado
 * 0,4 s desde que se abrió la página. En un móvil con datos lentos la app se ve 1-3 s antes.
 */
function SplashHide() {
  useEffect(() => {
    const el = document.getElementById("splash");
    if (!el || el.classList.contains("splash-gone")) return;
    // Si viene de una recarga por versión nueva, ya lleva rato en pantalla: fuera en cuanto la app está lista
    const wait = el.classList.contains("splash-sigue") ? 0 : Math.max(0, 400 - performance.now());
    const t = setTimeout(() => {
      el.classList.add("splash-out");
      setTimeout(() => el.classList.add("splash-gone"), 450);
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {}
    }, wait);
    return () => clearTimeout(t);
  }, []);
  return null;
}

/** Pantalla de carga con el escudo. Se pinta con el HTML, antes de que cargue nada más. */
export function Splash() {
  return (
    <>
      <div id="splash" aria-hidden className="splash">
        <div className="splash-franja" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/escudo.png" alt="" width={132} height={156} className="splash-escudo" />
        <div className="splash-titulo">
          Rayo <span>Vallecañas</span>
        </div>
        <div className="splash-barra"><span /></div>
      </div>
      {/* Solo se muestra al abrir la app, no en cada recarga de la misma sesión */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{var s=document.getElementById("splash");if(sessionStorage.getItem("${SPLASH_KEEP}")){sessionStorage.removeItem("${SPLASH_KEEP}");s&&s.classList.add("splash-sigue")}else if(sessionStorage.getItem("${KEY}")){s&&s.classList.add("splash-gone")}}catch(e){}`,
        }}
      />
      <SplashHide />
    </>
  );
}
