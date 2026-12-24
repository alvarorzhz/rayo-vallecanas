"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { saveSeenAction } from "@/app/account-actions";
import { afterSplash } from "@/components/fx/play";
import { madridDay } from "@/lib/comun/dates";
import { seenField, type TurnData } from "@/lib/temporada/relevo";

/**
 * La animación solo se descarga el día que hay que enseñarla. 5.31.2 · Mientras baja ya se la ve venir (#rv-relevo):
 * con mala cobertura, los sobres de los fichajes o el aviso de notificaciones se le colaban debajo.
 */
const TurnShow = dynamic(() => import("@/components/relevo/turn-show").then((m) => m.TurnShow), { ssr: false, loading: () => <div id="rv-relevo" hidden /> });

const KEY = "rv-relevo-visto";
/** 5.31.0 · Como mucho una al día: si coinciden varias, sale la más importante y las demás esperan a otro. */
const DAY = "rv-relevo-dia";
const slot = (key: string, me: string) => `${KEY}:${seenField(key)}:${me}`;

/**
 * 5.30.0 · «Se acabó el Apertura», «Empieza la Clausura» y (5.31.0) las demás escenas: salen solas la primera vez que cada uno entra en Inicio, una
 * vez por persona. Lo visto se apunta en el móvil y en su cuenta, para que no le vuelva a salir en otro.
 */
export function TurnOnEnter({ data, me }: { data: TurnData; me: string }) {
  // Se guarda lo que se está viendo: al apuntarlo, Inicio se vuelve a pintar ya sin ella
  const [show, setShow] = useState<TurnData | null>(null);
  useEffect(() => {
    try { if (localStorage.getItem(slot(data.key, me)) === data.key || localStorage.getItem(`${DAY}:${me}`) === madridDay()) return; } catch {}
    let t: ReturnType<typeof setTimeout>;
    // Espera a que se vaya el escudo y a que no haya otra ventana encima (tutorial, novedades, fichajes, gala…)
    const go = () => {
      if (document.querySelector("#rv-tour, #whats-new-title, #rv-fichaje, #rv-avisos, #rv-bombo, dialog[open], [role=dialog][aria-modal=true]")) t = setTimeout(go, 900);
      else setShow(data);
    };
    const stop = afterSplash(() => { t = setTimeout(go, 500); });
    return () => { stop(); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.key, me]);

  const saved = useRef<string | null>(null);
  const close = useCallback(() => {
    setShow(null);
    if (saved.current === data.key) return;
    saved.current = data.key;
    const keys = data.kind === "fichaje" && data.also ? [data.key, data.also] : [data.key];
    try {
      for (const k of keys) localStorage.setItem(slot(k, me), k);
      localStorage.setItem(`${DAY}:${me}`, madridDay());
    } catch {}
    saveSeenAction({ escenas: keys }).catch(() => {});
  }, [data, me]);

  return show && <TurnShow data={show} onClose={close} />;
}
