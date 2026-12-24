"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { saveSeenAction } from "@/app/account-actions";
import { afterSplash } from "@/components/fx/play";
import type { RosterEntry } from "@/lib/plantilla/squad";

/**
 * 4.46.2 · Lo que va en todas las pantallas es solo esta comprobación (¿hay fichajes sin presentar?).
 * La presentación (cromo, camiseta, confeti…) se descarga únicamente cuando hay alguno que enseñar.
 * 5.31.2 · Mientras baja ya deja su marca (#rv-fichaje), para que ninguna otra animación se le ponga encima.
 */
const SigningShow = dynamic(() => import("@/components/squad/signing-reveal").then((m) => m.SigningShow), { ssr: false, loading: () => <div id="rv-fichaje" hidden /> });

const KEY = "rv-fichajes-vistos";
/** Como mucho se presentan seguidos estos fichajes (si llegan muchos de golpe, el resto está en Plantilla). */
const MAX = 6;

// La marca va por usuario: en un móvil compartido cada uno ve sus presentaciones
const read = (me: string) => { try { return localStorage.getItem(`${KEY}:${me}`) ?? ""; } catch { return ""; } };
/** a es posterior a b (las fechas llegan con formatos distintos de la BD y del navegador). */
const later = (a: string, b: string) => !b || Date.parse(a) > Date.parse(b);

/**
 * La primera vez que alguien entra después de un fichaje (alta a mano o desde la web de la liga)
 * se le presenta. Lo ya visto se guarda en su cuenta para que no le vuelva a salir en otro móvil.
 * `init`: aún no tiene marca (primera vez con esta función): se pone la de ahora sin presentar
 * a la plantilla que ya estaba.
 */
const savedMarks = new Set<string>();

export function SigningsOnEnter({ entries, init, now, me }: { entries: RosterEntry[]; init: boolean; now: string; me: string }) {
  const [list, setList] = useState<RosterEntry[] | null>(null);
  const newest = entries.reduce((m, e) => (later(e.player.created_at, m) ? e.player.created_at : m), "");

  const save = useCallback((mark: string) => {
    try { localStorage.setItem(`${KEY}:${me}`, mark); } catch {}
    // 4.69.1 · Una vez por marca: si la sesión no se renovaba, la cuenta no se enteraba y se volvía a apuntar sin parar
    if (savedMarks.has(mark)) return;
    savedMarks.add(mark);
    saveSeenAction({ fichajes: mark }).catch(() => {});
  }, [me]);

  useEffect(() => {
    if (init) {
      save(read(me) || now);
      return;
    }
    const local = read(me);
    // 5.31.0 · A uno mismo no se le presenta: tiene su propia bienvenida en Inicio
    const fresh = entries.filter((e) => later(e.player.created_at, local) && e.player.user_id !== me)
      .sort((a, b) => a.player.created_at.localeCompare(b.player.created_at)).slice(-MAX);
    if (!fresh.length) return;
    // Espera a que se cierren el tutorial y las novedades para no amontonar ventanas
    let t: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      if (document.getElementById("rv-tour") || document.getElementById("whats-new-title") || document.getElementById("rv-relevo")) t = setTimeout(go, 900);
      else setList(fresh);
    };
    // 5.31.1 · Y a que se vaya el escudo: si no, la presentación empezaba debajo
    const stop = afterSplash(() => { t = setTimeout(go, 700); });
    return () => { stop(); clearTimeout(t); };
  }, [entries, init, now, me, save]);

  const close = useCallback(() => {
    setList(null);
    if (newest) save(newest);
  }, [newest, save]);

  if (!list) return null;
  return <SigningShow list={list} me={me} onClose={close} />;
}

