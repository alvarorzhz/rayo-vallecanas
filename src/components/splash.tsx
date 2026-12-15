"use client";
import { useEffect } from "react";

const KEY = "rv-splash-visto";
/** 4.70.1 · Recarga por versión nueva (quick-open.tsx): la pantalla de carga sigue puesta, sin volver a animarse. */
export const SPLASH_KEEP = "rv-splash-sigue";

/** 4.70.3 · Al abrir en frío, el escudo se queda un poco más: como mínimo esto (antes 0,4 s)… */
const MIN_MS = 1200;
/** …y hasta que llega la pantalla de verdad, pero nunca más de esto desde que se abrió (globals.css la quita a los 9 s por si acaso). */
const MAX_MS = 8000;
/** 4.70.5 · Las páginas públicas (rifa, noticias, entrada…) no esperan a Inicio: el escudo, lo justo, como antes de la 4.70.3. */
const MIN_PUBLIC_MS = 400;
const PUBLIC = /^\/(rifa|noticias|privacidad|login|auth|mantenimiento|convocatoria|offline|reparar)(\/|$)/;

/**
 * Oculta la pantalla de carga cuando la app ya está lista.
 * 4.46.2 · En cuanto la app responde (este efecto corre al terminar de arrancar React), sin esperar al evento «load»,
 * que espera a todas las fotos.
 * 4.70.3 · Pero React arranca con la silueta gris de la página (loading.tsx) mientras el servidor aún prepara los
 * datos: se veía la cabecera al momento y luego un buen rato la silueta hasta que salía el partido con su cuenta
 * atrás. Ahora, al abrir en frío, el escudo espera a que se vaya la silueta (data-rv-silueta, components/skeleton.tsx)
 * y a que la cuenta atrás tenga sus números (data-rv-espera, matches/countdown.tsx y matchday-fx.tsx), y la pantalla
 * aparece ya completa. Si la pantalla sale de la copia del móvil (quick-open.tsx) no hay silueta y se
 * quita igual de rápido que antes.
 */
function SplashHide() {
  useEffect(() => {
    const el = document.getElementById("splash");
    if (!el || el.classList.contains("splash-gone")) return;
    // Si viene de una recarga por versión nueva, ya lleva rato en pantalla: no hay mínimo
    const min = el.classList.contains("splash-sigue") ? 0 : PUBLIC.test(location.pathname) ? MIN_PUBLIC_MS : MIN_MS;
    let obs: MutationObserver | null = null;
    let t: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    const hide = () => {
      if (gone) return;
      gone = true;
      obs?.disconnect();
      clearTimeout(cap);
      el.classList.add("splash-out");
      setTimeout(() => el.classList.add("splash-gone"), 450);
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {}
    };
    // Lista = sin silueta y sin nada esperando a arrancar (la cuenta atrás sale con rayas hasta entonces: data-rv-espera)
    const ready = () => !document.querySelector("[data-rv-silueta], [data-rv-espera]");
    const soon = () => (t = setTimeout(hide, Math.max(0, min - performance.now())));
    const cap = setTimeout(hide, Math.max(0, MAX_MS - performance.now()));
    if (ready()) soon();
    else {
      obs = new MutationObserver(() => {
        if (!ready()) return;
        obs?.disconnect();
        soon();
      });
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-rv-espera"] });
    }
    return () => {
      obs?.disconnect();
      clearTimeout(t);
      clearTimeout(cap);
    };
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
