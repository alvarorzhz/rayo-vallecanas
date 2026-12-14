"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { laterVersion, pickRelease, type Release } from "@/lib/sistema/changelog-core";
import { freshSeenNovedadesAction, saveSeenAction } from "@/app/account-actions";

const KEY = "rv-version-vista";

/**
 * 4.69.1 · Apuntar en la cuenta lo ya visto, una sola vez por versión mientras la app está abierta. La acción
 * renueva la sesión y la pantalla se vuelve a pintar; si la renovación falla (la sesión de ese móvil ya se había
 * renovado en otro sitio), la cuenta seguía diciendo la versión anterior y se volvía a apuntar sin parar:
 * medido en local, ~90 llamadas y ~20 repintados de Inicio en 10 segundos, y la app iba a tirones.
 */
let savedFor: string | null = null;
function saveSeenOnce(version: string) {
  if (!version || savedFor === version) return;
  savedFor = version;
  saveSeenAction({ novedades: version }).catch(() => {});
}

/**
 * Muestra las novedades una vez cuando la app se actualiza a una versión nueva.
 * 4.46.2 · `log` llega del servidor ya recortado (announceWindow): solo las versiones que hacen falta para decidir,
 * con los cambios que ve esta persona. Antes se importaba el registro entero y viajaba en todas las pantallas.
 * 4.52.2 · Lo ya visto se guarda también en la cuenta (`seen`): cerrada en un dispositivo, no sale en los demás.
 * Manda la marca más reciente entre la del móvil y la de la cuenta; y antes de abrir la ventana se pregunta
 * a la cuenta en el momento, porque la copia de la sesión puede tener hasta una hora.
 */
export function WhatsNew({ log, seen = null, skip = false }: { log: Release[]; seen?: string | null; skip?: boolean }) {
  const APP_VERSION = log[0]?.version ?? "";
  const [release, setRelease] = useState<Release | null>(null);
  const open = release !== null;
  useEffect(() => {
    let alive = true;
    let local: string | null = null;
    try { local = localStorage.getItem(KEY); } catch {}
    const remember = (v: string) => { try { localStorage.setItem(KEY, v); } catch {} };
    const mark = laterVersion(local, seen);
    if (skip || !pickRelease(mark, log)) {
      remember(APP_VERSION);
      // Visto aquí (o en el tutorial) pero la cuenta aún no lo sabe: se apunta para los demás dispositivos
      if (!skip && mark === APP_VERSION && seen !== APP_VERSION) saveSeenOnce(APP_VERSION);
      return;
    }
    freshSeenNovedadesAction().then((fresh) => {
      if (!alive) return;
      const news = pickRelease(laterVersion(mark, fresh), log);
      if (news) setRelease(news);
      else remember(APP_VERSION);
    }, () => {
      if (alive) setRelease(pickRelease(mark, log));
    });
    return () => { alive = false; };
  }, [skip, log, seen, APP_VERSION]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function close() {
    setRelease(null);
    try {
      localStorage.setItem(KEY, APP_VERSION);
    } catch {}
    saveSeenOnce(APP_VERSION);
  }
  if (!release) return null;
  const r = release;
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
      <div className="max-h-[85dvh] w-full max-w-md animate-pop overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-rojo">
              <Sparkles size={14} /> APP ACTUALIZADA
            </div>
            <h2 id="whats-new-title" className="text-xl font-black">Versión {r.version} · {r.title}</h2>
          </div>
          <button onClick={close} aria-label="Cerrar" className="rounded-lg p-1 text-negro/65 hover:text-negro"><X size={20} /></button>
        </div>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-negro/80">
          {r.changes.map((c) => <li key={String(c)}>{String(c)}</li>)}
        </ul>
        <div className="flex gap-2">
          <Link href="/novedades" onClick={close} className="btn-ghost flex-1">Ver historial</Link>
          <button onClick={close} className="btn-primary flex-1">Entendido</button>
        </div>
      </div>
    </div>
  );
}
