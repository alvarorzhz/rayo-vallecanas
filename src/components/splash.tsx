"use client";
import { useEffect } from "react";
import { STUCK_MS, visibleTimeout } from "@/lib/sistema/last-view";
import { reloadLost, reloadState, type NavState, type ReloadState } from "@/lib/sistema/reload-watch";

declare global {
  interface Window { __rvStale?: number; __rvQuick?: boolean; __rvReloading?: number; __rvStuck?: () => void; __rvNav?: { state: ReloadState; ms: number | null; again: boolean } }
}

const KEY = "rv-splash-visto";
/** 4.70.1 · Recarga por versión nueva (quick-open.tsx): la pantalla de carga sigue puesta, sin volver a animarse. */
export const SPLASH_KEEP = "rv-splash-sigue";

/** 4.70.3 · Al abrir en frío, el escudo se queda un poco más: como mínimo esto (antes 0,4 s)… */
const MIN_MS = 1200;
/** …y hasta que llega la pantalla de verdad, pero nunca más de esto desde que se abrió (globals.css la quita a los 9 s por si acaso). */
const MAX_MS = 8000;
/**
 * 5.31.1 · Si la pantalla sale de la copia del móvil, el escudo espera también a saber si hay versión nueva (la
 * comprobación de quick-open.tsx), pero no más de esto: así no se ve la versión vieja entre dos escudos.
 */
const CHECK_MS = 2500;
/** 4.70.5 · Las páginas públicas (rifa, noticias, entrada…) no esperan a Inicio: el escudo, lo justo, como antes de la 4.70.3. */
const MIN_PUBLIC_MS = 400;
const PUBLIC = /^\/(rifa|noticias|privacidad|login|auth|mantenimiento|convocatoria|offline|reparar)(\/|$)/;

/**
 * 4.70.1 · Pone el escudo para tapar una recarga por versión nueva: la página nueva lo mantiene, sin repetir la animación
 * de entrada, y lo quita cuando está lista.
 * 5.31.1 · Desde aquí ya no lo quita nadie en esta página: el temporizador de SplashHide que quedaba pendiente lo
 * escondía y se veía la versión vieja hasta que llegaba la nueva.
 * 5.36.3 · Si la página nueva no llega en 12 s, pantalla de error con «Recargar»: antes volvía la vieja, ya sin responder.
 */
export function coverReload() {
  window.__rvReloading = Date.now();
  visibleTimeout(() => window.__rvStuck?.(), STUCK_MS);
  try {
    sessionStorage.setItem(SPLASH_KEEP, "1");
  } catch {}
  const el = document.getElementById("splash");
  if (!el) return;
  el.classList.add("splash-sigue");
  el.classList.remove("splash-gone", "splash-out");
}

/** Qué sabe el service worker de la última página pedida. undefined si no contesta (uno de antes de la 5.47.2, o ninguno). */
function askNav(): Promise<NavState | undefined> {
  const sw = navigator.serviceWorker;
  if (!sw?.controller) return Promise.resolve(undefined);
  return new Promise((ok) => {
    const done = (r?: NavState) => { clearTimeout(t); sw.removeEventListener("message", on); ok(r); };
    const on = (e: MessageEvent) => { if (e.data?.type === "rv-nav") done((e.data.nav ?? null) as NavState); };
    const t = setTimeout(done, 1000);
    sw.addEventListener("message", on);
    sw.controller!.postMessage({ type: "rv-nav?" });
  });
}

/**
 * 5.47.2 · Recarga, ya tapada (coverReload), y se asegura de que llega: si el móvil no ha llegado a pedir la página, o la
 * tiene y no cambia, la pide otra vez, una sola. Hasta ahora se quedaba en la vieja hasta «La app está tardando demasiado».
 * Lo que va viendo queda en __rvNav para los datos del fallo (lib/auditoria/load-report.ts).
 */
export function reloadCovered() {
  let since = Date.now();
  let asking = false;
  setInterval(async () => {
    if (asking || document.visibilityState !== "visible") return;
    asking = true;
    const nav = await askNav();
    asking = false;
    if (nav === undefined) return;
    const again = window.__rvNav?.again ?? false;
    const state = reloadState(nav, since);
    window.__rvNav = { state, ms: state === "contestada" ? nav!.answered! - nav!.at : null, again };
    if (again || !reloadLost(nav, since, Date.now())) return;
    window.__rvNav.again = true;
    since = Date.now();
    location.reload();
  }, 1000);
  location.reload();
}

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
      if (gone || window.__rvReloading) return;
      gone = true;
      obs?.disconnect();
      clearTimeout(cap);
      el.classList.add("splash-out");
      setTimeout(() => {
        if (!window.__rvReloading) el.classList.add("splash-gone");
      }, 450);
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {}
    };
    // Lista = sin silueta y sin nada esperando a arrancar (la cuenta atrás sale con rayas hasta entonces: data-rv-espera)
    const ready = () => !document.querySelector("[data-rv-silueta], [data-rv-espera]");
    // 5.31.1 · ¿Se está mirando aún si la copia del móvil es de la última versión?
    const checking = () => !!(window.__rvStale || window.__rvQuick) && performance.now() < CHECK_MS;
    const soon = () => {
      t = setTimeout(() => (checking() ? soon() : hide()), Math.max(checking() ? 50 : 0, min - performance.now()));
    };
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

/**
 * 5.32.1 · Que el paso de la página vieja a la nueva no se note, antes del primer pintado:
 * · En la app instalada del iPhone, al cargar una página iOS da durante unas décimas una pantalla más corta (sin la franja
 *   de la hora): el escudo subía de golpe, asomaba la barra de abajo y volvía a su sitio. Aquí se le da la altura de verdad.
 * · 5.32.2 · Y sin animación de entrada: el iPhone ya está enseñando el escudo con su imagen de arranque
 *   (lib/sistema/startup-images.ts) y si no, desaparecía y volvía a entrar.
 * · El latido y la barra van al compás del reloj, no de cuándo cargó la página, y siguen por donde iban.
 */
const STEADY_SCRIPT = `try{var p=document.getElementById("splash"),n=Date.now();if(p){p.style.setProperty("--fase-barra",-(n%1000)+"ms");p.style.setProperty("--fase-latido",-(n%1600)+"ms");p.style.setProperty("--fase-entrada",(1600-(n+800)%1600)%1600+800+"ms");if(navigator.standalone===true){p.classList.add("splash-quieta");var h=innerWidth>innerHeight?Math.min(screen.width,screen.height):Math.max(screen.width,screen.height),d=h-innerHeight;if(d>=0&&d<=120){p.style.height=h+"px";p.style.bottom="auto"}}}}catch(e){}`;

/** Pantalla de carga con el escudo. Se pinta con el HTML, antes de que cargue nada más. */
export function Splash() {
  return (
    <>
      <div id="splash" aria-hidden className="splash" suppressHydrationWarning>
        <div className="splash-franja" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/escudo.png" alt="" width={132} height={156} className="splash-escudo" decoding="sync" />
        <div className="splash-titulo">
          Rayo <span>Vallecañas</span>
        </div>
        <div className="splash-barra"><span /></div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: STEADY_SCRIPT }} />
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
