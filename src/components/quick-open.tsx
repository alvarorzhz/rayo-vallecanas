"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { RunBar } from "@/components/run-bar";
import { coverReload, reloadCovered } from "@/components/splash";
import { STUCK_MS, visibleTimeout } from "@/lib/sistema/last-view";

/** 4.70.4 · Cuándo se guarda la copia nueva de la pantalla tras ponerse al día. */
const SAVE_MS = 8000;
/** Lo que se espera a que el servidor conteste antes de avisar de que no hay forma de ponerse al día. */
const WAIT_MS = STUCK_MS;

/**
 * 4.56.0 · Abrir al momento. Al abrir la app, el service worker (public/sw.js, quickOpen) enseña la última copia
 * guardada de la pantalla y marca la página con window.__rvStale. Aquí se le pregunta cómo ha ido la de verdad:
 * misma versión → se piden los datos nuevos sin recargar; versión nueva → se recarga; el servidor manda a otro
 * sitio (sesión caducada, mantenimiento) → se va allí. Mientras, rueda el balón de carga arriba.
 * 5.36.3 · Si el servidor no contesta («fail»), se deja la copia y se avisa abajo, con «Recargar». Antes se pedían los
 * datos igualmente: al fallar, Next recarga la página entera, volvía a salir la copia y así sin parar mientras no
 * hubiera cobertura (medido: unas 180 recargas en 50 s, y no se podía tocar nada).
 * 4.70.1 · La recarga por versión nueva va tapada por la pantalla de carga (coverReload, en splash.tsx).
 */
export function QuickOpen() {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const path = usePathname();

  useEffect(() => {
    if (!window.__rvStale) return;
    window.__rvStale = 0;
    // Mientras se espera la respuesta, el aviso de versión nueva (force-update.tsx) no recarga por su cuenta:
    // lo hace esto, una sola vez y sin borrar las fotos guardadas
    window.__rvQuick = true;
    setWaiting(true);
    const key = location.pathname + location.search;
    const sw = navigator.serviceWorker;
    let done = false;
    let saveLater: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: string, url?: string | null) => {
      if (done) return;
      done = true;
      sw?.removeEventListener("message", onMessage);
      stopTimer();
      window.__rvQuick = false;
      if (result === "build") {
        coverReload();
        return reloadCovered();
      }
      if (result === "go" && url && url.startsWith("/")) return location.replace(url);
      setWaiting(false);
      if (result === "fail") return setFailed(true);
      start(() => router.refresh());
      window.dispatchEvent(new Event("rv-quick-done"));
      // 4.70.4 · El service worker solo ha comprobado la sesión y la versión: la copia nueva de la pantalla se guarda
      // un rato después, cuando ya se ve todo y han pasado las precargas (components/calm-link.tsx, a los 3 s)
      if (result === "same") saveLater = setTimeout(() => navigator.serviceWorker?.controller?.postMessage({ type: "rv-guardar", key }), SAVE_MS);
    };
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; key?: string; result?: string; url?: string | null } | null;
      if (d?.type === "rv-fresh" && d.key === key) finish(d.result ?? "same", d.url);
    };
    const stopTimer = visibleTimeout(() => finish("fail"), WAIT_MS);
    if (!sw?.controller) {
      finish("same");
      return;
    }
    sw.addEventListener("message", onMessage);
    sw.controller.postMessage({ type: "rv-fresh?", key });
    return () => {
      done = true;
      clearTimeout(saveLater);
      window.__rvQuick = false;
      sw.removeEventListener("message", onMessage);
      stopTimer();
    };
  }, [router]);

  // En otra pantalla ya no viene a cuento: esa se ha pedido de cero
  const first = useRef(path);
  useEffect(() => { if (path !== first.current) setFailed(false); }, [path]);

  // La versión es la misma, pero los datos nuevos no acaban de llegar
  useEffect(() => {
    if (!refreshing) return;
    const stop = visibleTimeout(() => setSlow(true), STUCK_MS);
    return () => { stop(); setSlow(false); };
  }, [refreshing]);

  // Vuelve la cobertura: se pone al día sola
  useEffect(() => {
    if (!failed) return;
    const back = () => { setFailed(false); start(() => router.refresh()); };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [failed, router]);

  if (failed || slow) return <NotUpToDate />;
  if (!waiting && !refreshing) return null;
  return <RunBar label="Poniendo al día" />;
}

/** Aviso encima de la barra de abajo: lo que se ve es lo último guardado. No tapa la pantalla, que se puede seguir leyendo. */
function NotUpToDate() {
  return (
    <div role="alert" data-testid="sin-poner-al-dia"
      className="fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[55] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-negro py-2.5 pr-2.5 pl-4 text-white shadow-xl ring-1 ring-white/15 lg:bottom-6">
      <p className="min-w-0 flex-1 text-sm leading-snug"><b className="block">No se ha podido poner al día</b><span className="text-white/75">Ves lo último que se guardó en el móvil.</span></p>
      <button type="button" onClick={() => location.reload()} className="btn-primary shrink-0"><RotateCcw size={18} /> Recargar</button>
    </div>
  );
}
