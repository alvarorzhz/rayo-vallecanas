"use client";
import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { needsVisitRefresh, STALE_MS } from "@/lib/sistema/app-settings";
import { safeToRefresh } from "@/lib/sistema/typing";

const seen = new Map<string, number>();
let lastRefresh = Date.now();
// 4.38.6 · Se ha llegado con atrás/adelante (no por un enlace)
let traversal = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { traversal = true; });

/**
 * Las pantallas se guardan en memoria para abrirse al instante. Al volver a una
 * pantalla ya vista, o al volver a la app tras un rato, se piden los datos nuevos
 * en segundo plano sin bloquear la pantalla.
 * 4.38.6 · Por un enlace, Next ya pide la pantalla si tiene más de 2 min (staleTimes en next.config.ts):
 * aquí solo se pide con atrás/adelante y al volver a la app, para no hacerla dos veces en el servidor.
 * 5.46.2 · Al volver a la app con algo escrito sin enviar, antes se mira que no haya versión nueva (se perdería).
 * 5.36.3 · Sin cobertura no se pide nada: si la petición falla, Next recarga la página entera.
 */
export function RefreshOnVisit() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const key = `${pathname}?${search}`;

  useEffect(() => {
    const seenAt = seen.get(key);
    const now = Date.now();
    seen.set(key, now);
    const back = traversal;
    traversal = false;
    if (navigator.onLine !== false && needsVisitRefresh({ traversal: back, seenAt, lastRefresh, now })) {
      lastRefresh = now;
      router.refresh();
    }
  }, [key, router]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false && Date.now() - lastRefresh > STALE_MS) {
        lastRefresh = Date.now();
        void safeToRefresh().then((ok) => { if (ok) router.refresh(); });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  return null;
}
