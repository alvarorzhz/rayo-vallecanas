"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing, Check, X } from "lucide-react";
import { enablePush, pushState } from "@/lib/push/push-client";
import { cardDecision, type PromptMode } from "@/lib/push/push-prompt-rules";
import { PUSH_GUIDE_PATH } from "@/lib/push/push-wa";
import { hasPush } from "@/app/(app)/perfil/push-actions";

const KEY = "rv-avisos-tarjeta";
const hide = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };

/**
 * 5.37.0 · En Inicio, bajo «Te toca», mientras este móvil no reciba avisos. Se activan con un toque; en iPhone sin instalar
 * o con el permiso bloqueado, lleva a los pasos. Se puede quitar unos días, pero vuelve hasta que se activan.
 */
export function PushCard() {
  const [mode, setMode] = useState<PromptMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    let hiddenAt = 0;
    try { hiddenAt = Number(localStorage.getItem(KEY)) || 0; } catch {}
    const m = cardDecision({ ...pushState(), touch: matchMedia("(pointer: coarse)").matches, hiddenAt, now: Date.now() });
    if (!m) return;
    // Quien ya los recibe en otro sitio (p. ej. la app instalada del iPhone) no necesita la tarjeta en este navegador
    hasPush().then((yes) => { if (yes) hide(); else if (alive) setMode(m); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!mode) return null;
  const activate = async () => {
    setBusy(true);
    setError("");
    const r = await enablePush();
    setBusy(false);
    if (r.ok) setDone(true);
    else if (pushState().permission === "denied") setMode("denied");
    else setError(r.error ?? "No se pudieron activar.");
  };

  return (
    <section aria-label="Avisos" className="mb-6 flex animate-fade-up items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-black/5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rojo text-white">{done ? <Check size={20} /> : <BellRing size={20} />}</span>
      <div className="min-w-0 flex-1" role="status">
        <p className="text-sm font-bold">{done ? "¡Avisos activados!" : mode === "denied" ? "Tienes los avisos bloqueados" : "No te llegan los avisos"}</p>
        <p className="text-xs text-negro/65">{error || (done ? "Ya te enterarás de todo lo del Rayo." : "Entérate al momento de la convocatoria y los cambios de hora.")}</p>
      </div>
      {!done && (mode === "ask"
        ? <button type="button" className="btn-primary shrink-0 px-3 py-2 text-sm" disabled={busy} onClick={activate}>{busy ? "Activando…" : "Activar"}</button>
        : <Link href={PUSH_GUIDE_PATH} prefetch={false} className="btn-primary shrink-0 px-3 py-2 text-sm">Ver cómo</Link>)}
      <button type="button" aria-label="Quitar unos días" onClick={() => { if (!done) hide(); setMode(null); }} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-negro/60 hover:text-rojo"><X size={18} /></button>
    </section>
  );
}
