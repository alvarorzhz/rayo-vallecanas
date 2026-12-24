"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { saveSeenAction } from "@/app/account-actions";
import { afterSplash } from "@/components/fx/play";
import type { TurnData } from "@/lib/temporada/relevo";

/** La animación solo se descarga el día que hay que enseñarla. */
const TurnShow = dynamic(() => import("@/components/relevo/turn-show").then((m) => m.TurnShow), { ssr: false });

const KEY = "rv-relevo-visto";

/**
 * 5.30.0 · «Se acabó el Apertura» y «Empieza la Clausura»: salen solas la primera vez que cada uno entra en Inicio, una
 * vez por persona. Lo visto se apunta en el móvil y en su cuenta, para que no le vuelva a salir en otro.
 */
export function TurnOnEnter({ data, me }: { data: TurnData; me: string }) {
  // Se guarda lo que se está viendo: al apuntarlo, Inicio se vuelve a pintar ya sin ella
  const [show, setShow] = useState<TurnData | null>(null);
  useEffect(() => {
    const k = `${KEY}:${me}`;
    try { if (localStorage.getItem(k) === data.key) return; } catch {}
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

  const close = useCallback(() => {
    setShow(null);
    try { localStorage.setItem(`${KEY}:${me}`, data.key); } catch {}
    saveSeenAction({ relevo: data.key }).catch(() => {});
  }, [data.key, me]);

  return show && <TurnShow data={show} onClose={close} />;
}
