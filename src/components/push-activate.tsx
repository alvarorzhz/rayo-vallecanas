"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing, Check, Lock } from "lucide-react";
import { enablePush, pushState, syncSubscription } from "@/lib/push/push-client";
import { pushMode, type PromptMode } from "@/lib/push/push-prompt-rules";
import { DeniedSteps, IosSteps } from "@/components/push-steps";

type View = PromptMode | "loading" | "on" | "old-ios" | "unsupported";

/** 5.37.0 · Mi perfil → Avisos: qué le falta a este móvil para recibirlos. Es adonde lleva el WhatsApp del gestor. */
export function PushActivate() {
  const [view, setView] = useState<View>("loading");
  const [ios, setIos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const st = pushState();
      // Con permiso, se asegura de que este dispositivo está apuntado antes de decir que todo va bien
      const synced = st.permission === "granted" ? await syncSubscription() : null;
      if (!alive) return;
      setIos(st.ios);
      if (synced) { setView(synced.ok ? "on" : "ask"); setError(synced.error ?? ""); return; }
      setView(pushMode(st) ?? (st.ios ? "old-ios" : "unsupported"));
    })();
    return () => { alive = false; };
  }, []);

  const activate = async () => {
    setBusy(true);
    setError("");
    const r = await enablePush();
    setBusy(false);
    if (r.ok) setView("on");
    else if (pushState().permission === "denied") setView("denied");
    else setError(r.error ?? "No se pudieron activar.");
  };

  const title = { loading: "Comprobando…", on: "¡Avisos activados!", ask: "Actívalos con un toque", ios: "Te faltan tres pasos", denied: "Los avisos están bloqueados", "old-ios": "Actualiza el iPhone", unsupported: "Este navegador no puede" }[view];
  return (
    <section className="overflow-hidden rounded-3xl bg-negro text-white shadow-xl">
      <div className="franja px-5 pt-6 pb-5 text-center" role="status">
        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rojo shadow-lg">
          {view === "on" ? <Check size={32} /> : view === "denied" ? <Lock size={30} /> : <BellRing size={30} />}
        </span>
        <h2 className="sport mt-3 text-2xl leading-tight font-black">{title}</h2>
        {view === "on" && <p className="mt-1 text-sm text-white/70">Ya te llegará todo lo del Rayo a este dispositivo.</p>}
        {view === "ask" && <p className="mt-1 text-sm text-white/70">Cuando el móvil te pregunte, di que sí.</p>}
      </div>
      <div className="space-y-4 px-5 pb-5">
        {view === "ios" && <IosSteps />}
        {view === "denied" && <DeniedSteps ios={ios} />}
        {view === "old-ios" && <p className="text-sm">Hace falta iOS 16.4 o más nuevo: Ajustes → General → Actualización de software.</p>}
        {view === "unsupported" && <p className="text-sm">Abre la app en Chrome o desde el icono del escudo. Dentro de otras apps (WhatsApp, Instagram…) no se pueden activar.</p>}
        {error && <p className="text-sm text-dorado" role="alert">{error}</p>}
        {view === "ask" && <button type="button" className="btn-primary w-full" disabled={busy} onClick={activate}><BellRing size={16} /> {busy ? "Activando…" : "Activar avisos"}</button>}
        {view === "on" && <Link href="/" className="btn w-full bg-white/10 text-white hover:bg-white/20">Ir a Inicio</Link>}
      </div>
    </section>
  );
}
