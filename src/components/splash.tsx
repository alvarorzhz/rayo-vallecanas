"use client";
import { useEffect } from "react";

const KEY = "rv-splash-visto";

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
    const wait = Math.max(0, 400 - performance.now());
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
          __html: `try{if(sessionStorage.getItem("${KEY}")){var s=document.getElementById("splash");s&&s.classList.add("splash-gone")}}catch(e){}`,
        }}
      />
      <SplashHide />
    </>
  );
}
