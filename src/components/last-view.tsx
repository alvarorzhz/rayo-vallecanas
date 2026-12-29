"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { RunBar } from "@/components/run-bar";
import { TroubleScreen } from "@/components/trouble-screen";
import { NAV_CANCEL } from "@/lib/sistema/nav-cancel";
import { freshView, keepable, remember, stuckClock, STUCK_MS, viewKey, type View } from "@/lib/sistema/last-view";

/**
 * 5.21.0 · Cambiar de pantalla sin esperar.
 *
 * Antes, al tocar una pestaña salía la silueta gris hasta que contestaba el servidor (1-3 s con el servidor frío o
 * poca cobertura), también al volver a una pantalla que se acababa de ver. Ahora se guarda una foto (el HTML ya
 * pintado) de cada pantalla que se ve y, al volver a ella, sale esa foto en el mismo instante del toque; debajo se
 * pide la de verdad, igual que siempre, y la sustituye al llegar. No hay ni una petición más al servidor.
 *
 *   · En memoria, las últimas 25. Las pestañas de la barra, además, en el móvil (caché «rv-v2-pages», la misma de
 *     «abrir al momento»), para que también salgan al momento al reabrir la app. Esa caché se borra en el login, y
 *     cada foto lleva de quién es y con qué versión se hizo: la de otra persona o versión no se usa nunca.
 *   · La foto no se puede tocar (inert) porque sus botones no harían nada, salvo los enlaces, que sí llevan.
 *   · Mientras se ve la foto, rueda el balón de carga arriba.
 *
 * Y si la pantalla no llega en 12 s, «Está tardando demasiado» con el botón de recargar (Stuck).
 */

const PAGES = "rv-v2-pages";
const STORED = (key: string) => `/__vista?p=${encodeURIComponent(key)}`;
/** Se está cargando: hay silueta o foto a la vista. */
const LOADING = "[data-rv-silueta], [data-rv-foto]";
/** Con esto en la página la foto saldría mal: fallo, ventana abierta o aún cargando. */
const NO_PHOTO = `${LOADING}, .trouble-card, dialog[open], [role="dialog"]`;

const views = new Map<string, View>();
let owner = "";
/** Foto puesta desde el toque hasta que Next cambia de dirección. */
let hold: { key: string; html: string } | null = null;
let waitingFor: string | null = null;
/** Por dónde iba la pantalla antes de poner la foto, por si el toque al final no lleva a ningún sitio. */
let scrolled = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const here = () => location.pathname + location.search;
const stage = () => document.getElementById("rv-escena");
const isTab = (key: string) => !!document.querySelector(`nav[aria-label="Menú principal"] a[href="${CSS.escape(key)}"]`);
const photoOf = (key: string) => { const v = views.get(key); return freshView(v, Date.now()) ? v.html : null; };

function setHold(next: typeof hold) {
  if (hold === next) return;
  hold = next;
  emit();
}

/** Guarda la foto de la pantalla que se está viendo, si está entera. */
function takePhoto(version: string) {
  const el = stage();
  if (!el || hold || el.dataset.vista !== here() || el.querySelector(NO_PHOTO)) return;
  const html = el.innerHTML;
  if (!keepable(html)) return;
  const key = here();
  const at = Date.now();
  remember(views, key, { html, at });
  if (!("caches" in window) || !isTab(key)) return;
  const headers = { "content-type": "text/plain; charset=utf-8", "x-rv-at": String(at), "x-rv-de": owner, "x-rv-version": version };
  caches.open(PAGES).then((c) => c.put(STORED(key), new Response(html, { headers }))).catch(() => {});
}

/** Trae a memoria las fotos de las pestañas guardadas la última vez. */
async function loadStored(version: string) {
  if (!("caches" in window)) return;
  const me = owner;
  const tabs = new Set([...document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Menú principal"] a')].map((a) => a.getAttribute("href") ?? ""));
  const c = await caches.open(PAGES);
  for (const key of tabs) {
    if (!key || views.has(key)) continue;
    const r = await c.match(STORED(key));
    if (!r) continue;
    const v = { html: await r.text(), at: Number(r.headers.get("x-rv-at")) };
    if (r.headers.get("x-rv-de") !== me || r.headers.get("x-rv-version") !== version || !freshView(v, Date.now())) { void c.delete(STORED(key)); continue; }
    if (owner === me && !views.has(key)) remember(views, key, v);
  }
}

/** La foto en sí. Los enlaces funcionan: se busca cuál hay debajo del dedo. */
function Photo({ html }: { html: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const onClick = (e: React.MouseEvent) => {
    for (const a of box.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []) {
      if (a.target || a.hasAttribute("download") || !viewKey(a.href, location.origin)) continue;
      const hit = [...a.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
      if (!hit) continue;
      const u = new URL(a.href);
      startWait(a.href);
      return router.push(u.pathname + u.search + u.hash);
    }
  };
  return (
    <div data-rv-foto onClick={onClick}>
      <RunBar label="Poniendo al día" />
      <div ref={box} inert className="foto-fija" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

/** En loading.tsx: la foto de esta pantalla si se tiene; si no, la silueta de siempre. */
export function LastView({ children }: { children: React.ReactNode }) {
  const key = `${usePathname()}?${useSearchParams()}`.replace(/\?$/, "");
  // Al abrir la app (hidratación) no hay fotos: sale la silueta, igual que en el HTML del servidor
  const html = useSyncExternalStore(subscribe, () => photoOf(key), () => null);
  // Se queda con la primera: que no cambie a media espera
  const [first] = useState(html);
  if (!first) return children;
  return <Photo html={first} />;
}

/**
 * El hueco de la página. Desde que se toca un enlace hasta que Next cambia, enseña la foto de la pantalla a la que se va.
 * 5.46.2 · La foto se quita en el mismo paso en que llega la pantalla. Antes se quitaba un instante después: Next se la
 * encontraba escondida, no podía subir arriba y se lo dejaba pendiente para el siguiente refresco (volver a la app,
 * contestar «Voy»…), que hacía saltar la pantalla ya bajada.
 */
export function Stage({ children }: { children: React.ReactNode }) {
  const now = useSyncExternalStore(subscribe, () => hold, () => null);
  const key = `${usePathname()}?${useSearchParams()}`.replace(/\?$/, "");
  const held = now && now.key !== key ? now : null;
  return (
    <>
      <div id="rv-escena" className="page-enter" hidden={!!held}>{children}</div>
      {held && <Photo key={held.key} html={held.html} />}
    </>
  );
}

function startWait(href: string) {
  const key = viewKey(href, location.origin);
  if (!key || key === here()) return;
  waitingFor = href;
  const html = photoOf(key);
  // Dentro de la misma pantalla (filtros, pestañas interiores) no se tapa nada: ya se está viendo
  if (html && key.split("?")[0] !== location.pathname) {
    scrolled = window.scrollY;
    // Tras una foto, la de verdad entra sin animarse (se pone ya: cuando llega, sale a la vez que se quita la foto)
    const el = stage();
    if (el) el.dataset.seguido = "1";
    setHold({ key, html });
    window.scrollTo(0, 0);
  } else setHold(null);
}

const STEP = 500;

/** Vigila los cambios de pantalla: hace las fotos, pone la de la siguiente y avisa si se atasca. */
export function NavWatch({ who, version }: { who: string; version: string }) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const key = search ? `${path}?${search}` : path;
  const [stuck, setStuck] = useState<string | null>(null);

  useEffect(() => {
    // Otra persona (o «ver como»): fuera todo lo que se recordaba de la anterior
    if (owner !== who) { views.clear(); owner = who; }
    const t = setTimeout(() => { loadStored(version).catch(() => {}); }, 400);
    return () => clearTimeout(t);
  }, [who, version]);

  // Ha llegado la pantalla nueva (o su foto en loading.tsx)
  useEffect(() => {
    const el = stage();
    if (el) {
      // Tras una foto, la de verdad entra sin animarse: si no, parecería que se carga dos veces
      if (hold || el.querySelector("[data-rv-foto]")) el.dataset.seguido = "1";
      else delete el.dataset.seguido;
      el.dataset.vista = key;
    }
    waitingFor = null;
    setHold(null);
    // 5.36.3 · Ha llegado: fuera «Está tardando demasiado» (si la dirección cambiaba al final, se quedaba puesto encima)
    setStuck(null);
  }, [key]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a || a.target || a.hasAttribute("download") || a.closest("[data-rv-foto], .trouble-card")) return;
      const to = viewKey(a.href, location.origin);
      if (!to) return;
      // 5.46.2 · Toca otra pestaña y, antes de que llegue, la suya otra vez: se queda donde estaba. La dirección no cambia
      // y nadie quitaba la foto de la otra: se quedaba cargando hasta «Está tardando demasiado»
      if (to === here()) {
        if (waitingFor) onCancel();
        return;
      }
      takePhoto(version);
      startWait(a.href);
    };
    // 5.36.3 · El toque no llevaba a ningún sitio (girar un cromo, contar toques en el escudo): no se espera nada
    const onCancel = () => {
      const back = hold ? scrolled : null;
      waitingFor = null;
      setHold(null);
      if (back !== null) requestAnimationFrame(() => window.scrollTo(0, back));
    };
    const onPop = () => { waitingFor = null; setHold(null); };
    const onHide = () => { if (document.visibilityState === "hidden") takePhoto(version); };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    window.addEventListener(NAV_CANCEL, onCancel);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener(NAV_CANCEL, onCancel);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [version]);

  // Cuando la pantalla ya está quieta se guarda su foto; si no acaba de llegar, se avisa
  useEffect(() => {
    const clock = stuckClock();
    let last = "";
    let calm = 0;
    let shown = false;
    let since = 0;
    let seen = 0;
    const t = setInterval(() => {
      const loading = !!waitingFor || !!document.querySelector(`${LOADING}, [data-rv-carga]`);
      const visible = document.visibilityState === "visible";
      const target = waitingFor ?? location.href;
      const moved = target !== last;
      if (moved) { last = target; clock.reset(); calm = 0; }
      const now = clock.tick(loading, visible, STEP);
      // Desde cuándo se espera y cuánto de eso con la app a la vista (para los datos del fallo)
      if (!loading || moved) { since = Date.now(); seen = 0; }
      else if (visible) seen += STEP;
      if (now !== shown) {
        shown = now;
        setStuck(now ? target : null);
        if (now) report(target, since, Math.max(0, Date.now() - since - seen));
      }
      if (loading) calm = 0;
      else if (visible && ++calm === 3) takePhoto(version);
    }, STEP);
    return () => clearInterval(t);
  }, [key, version]);

  return stuck ? <Stuck href={stuck} /> : null;
}

/** Queda apuntado en Gestión → Uso → Fallos, con sus datos (LOAD_REPORT_SCRIPT, en lib/auditoria/load-report.ts). */
function report(href: string, t0: number, away: number) {
  const done = () => (!waitingFor || waitingFor !== href) && !document.querySelector(`${LOADING}, [data-rv-carga]`);
  window.__rvInforme?.({ path: new URL(href, location.origin).pathname, screen: true, t0, away, done });
}

/** Se quita sola si al final llega la pantalla. 5.36.3 · Y al volver la cobertura se recarga sin tener que tocar nada. */
function Stuck({ href }: { href: string }) {
  const offline = navigator.onLine === false;
  const [busy, setBusy] = useState(false);
  const reload = () => {
    setBusy(true);
    if (href === location.href) location.reload();
    else location.assign(href);
  };
  useEffect(() => {
    const back = () => (href === location.href ? location.reload() : location.assign(href));
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [href]);
  // Si la recarga tampoco llega, se puede volver a pulsar
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), STUCK_MS);
    return () => clearTimeout(t);
  }, [busy]);
  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-negro px-4 pt-[var(--arriba)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex min-h-full items-center justify-center">
        <TroubleScreen
          tag={offline ? "Sin cobertura" : "Tiempo muerto"}
          title={offline ? "Sin conexión" : "Está tardando demasiado"}
          actions={<button type="button" autoFocus disabled={busy} onClick={reload} className="btn-primary"><RotateCcw size={18} className={busy ? "animate-spin" : ""} /> {busy ? "Recargando…" : "Recargar"}</button>}
          footer={<p><a href="/reparar" className="underline hover:text-dorado">¿Sigue pasando? Reparar la app</a></p>}
        >
          {offline ? "Parece que no tienes cobertura. Cuando vuelva, dale a «Recargar»." : "La pantalla no acaba de llegar. Suele ser la cobertura: dale a «Recargar» y listo."}
        </TroubleScreen>
      </div>
    </div>
  );
}
