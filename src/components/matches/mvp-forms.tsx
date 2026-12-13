"use client";
import { useState, useTransition } from "react";
import { badgeChanged } from "@/components/app-badge";
import { Clapperboard, Clock, Lock, LockOpen, Sparkles, Star, Vote } from "lucide-react";
import { Jersey } from "@/components/squad/jersey";
import { FormMessage } from "@/components/form-message";
import { whistle } from "@/lib/comun/haptics";
import { madridInput } from "@/lib/mvp/mvp";
import { Notify, UntilForm, type Until } from "@/components/until-form";
import { fecha } from "@/lib/comun/format";
import { askConfirm } from "@/components/confirm-dialog";
import { BallotDrop } from "@/components/fx/ballot-drop";

type S = { error?: string; ok?: string } | undefined;
export type MvpChoice = { id: string; name: string; number: number | null; goalkeeper: boolean; me: boolean };

/**
 * Rejilla de jugadores para votar al MVP (mode="vote", se puede cambiar hasta el cierre)
 * o para que un gestor desempate (mode="pick", sin vuelta atrás).
 */
export function MvpChoices({ choices, mine, action, mode, dark = false }: {
  choices: MvpChoice[]; mine: string | null; action: (id: string) => Promise<S>; mode: "vote" | "pick"; dark?: boolean;
}) {
  const [choice, setChoice] = useState<string | null>(mine);
  const [state, setState] = useState<S>();
  // 4.50.0 · Papeleta a la urna justo después de votar
  const [dropped, setDropped] = useState(0);
  const [pending, start] = useTransition();
  async function send(id: string) {
    if (mode === "pick" && !(await askConfirm(`¿${choices.find((c) => c.id === id)?.name} es el MVP del partido? No se puede cambiar después.`))) return;
    const before = choice;
    setChoice(id);
    start(async () => {
      const r = await action(id);
      if (r?.error) setChoice(before);
      else { badgeChanged(); whistle(); if (mode === "vote") setDropped((n) => n + 1); }
      setState(r);
    });
  }
  const picked = choices.find((c) => c.id === choice);
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label={mode === "vote" ? "Tu voto al MVP" : "Elige al MVP"} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {choices.map((c) => {
          const on = choice === c.id;
          return (
            <button key={c.id} type="button" role="radio" aria-checked={on} disabled={pending || c.me} onClick={() => send(c.id)}
              title={c.me ? "No puedes votarte a ti mismo" : undefined}
              className={`flex min-h-12 items-center gap-2 rounded-xl p-2 text-left text-sm font-bold ring-2 transition active:scale-95 disabled:cursor-not-allowed ${
                on ? "scale-[1.02] bg-dorado text-negro shadow-lg ring-dorado"
                  : c.me ? (dark ? "bg-white/5 text-white/45 ring-white/10" : "bg-gris text-negro/60 ring-transparent")
                  : dark ? "bg-white/10 text-white ring-white/15 hover:bg-white/20" : "bg-white text-negro ring-black/10 hover:ring-negro/30"
              }`}>
              {on ? <Star size={22} className="shrink-0 fill-negro text-negro" /> : <span className="shrink-0"><Jersey number={c.number} goalkeeper={c.goalkeeper} size={24} dim={c.me} /></span>}
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {c.me && <span className="text-[11px] font-black uppercase tracking-wider">Tú</span>}
            </button>
          );
        })}
      </div>
      {pending ? (
        <p className={`text-sm ${dark ? "text-white/80" : "text-negro/65"}`}>Guardando…</p>
      ) : state?.error ? (
        <FormMessage state={state} />
      ) : mode === "vote" && picked ? (
        <p className={`flex items-center gap-1.5 text-sm ${dark ? "text-white/80" : "text-negro/65"}`}>{dropped > 0 ? <BallotDrop key={dropped} /> : <Vote size={15} className="shrink-0 text-dorado" />} <span>Has votado a <b>{picked.name}</b>. Puedes cambiarlo hasta el cierre.</span></p>
      ) : null}
    </div>
  );
}

/** Botón para que un gestor abra la votación a mano. */
export function OpenMvpButton({ action }: { action: () => Promise<S> }) {
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} className="btn-primary" onClick={() => start(async () => setState(await action()))}>
        <Star size={16} className="fill-dorado text-dorado" /> {pending ? "Abriendo…" : "Abrir votación del MVP"}
      </button>
      <FormMessage state={state} />
    </div>
  );
}

export type MvpSuperActions = {
  close: () => Promise<S>;
  setClose: Until;
  reopen: Until;
  gala: (notify: boolean) => Promise<S>;
};

const darkBtn = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95 disabled:opacity-60";
const lightBtn = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-negro ring-1 ring-black/15 transition hover:ring-negro/40 active:scale-95 disabled:opacity-60";
const onBtn = "!bg-dorado !text-negro !ring-dorado";

/**
 * 4.38.7–4.38.8 · Palancas del superadministrador en la votación del MVP (y las notas, que cierran a la vez).
 * Abierta: cerrarla ya o cambiar la hora de cierre. Cerrada: reabrirla o repetir la gala del ganador.
 */
export function MvpSuperPanel({ open, voters, eligible, closesAt, reopenAt, shortcuts, hasWinner, actions, dark = false }: {
  open: boolean; voters: number; eligible: number; closesAt: string; reopenAt: string;
  shortcuts: { label: string; value: string }[]; hasWinner: boolean; actions: MvpSuperActions; dark?: boolean;
}) {
  const [form, setForm] = useState<"time" | "reopen" | "gala" | null>(null);
  const [state, setState] = useState<S>();
  const [notifyGala, setNotifyGala] = useState(true);
  const [pending, start] = useTransition();
  const btn = dark ? darkBtn : lightBtn;
  const toggle = (f: typeof form) => { setState(undefined); setForm(form === f ? null : f); };
  const done = (r: S) => { setForm(null); setState(r); };

  async function close() {
    const left = Math.max(0, eligible - voters);
    const extra = left ? ` Aún faltan ${left} ${left === 1 ? "persona" : "personas"} por votar.` : "";
    if (!(await askConfirm(`¿Cerrar ya la votación del MVP y las notas?${extra} Se hace el recuento y sale el ganador. Si hiciera falta, podrás reabrirla.`))) return;
    setForm(null);
    start(async () => setState(await actions.close()));
  }

  return (
    <div className={`space-y-2 border-t pt-3 ${dark ? "border-white/10" : "border-black/10"}`}>
      <div className="flex flex-wrap gap-2">
        {open ? (
          <>
            <button type="button" disabled={pending} onClick={close} className={btn}>
              <Lock size={15} className="text-dorado" /> {pending ? "Cerrando…" : "Cerrar la votación ya"}
            </button>
            <button type="button" aria-expanded={form === "time"} onClick={() => toggle("time")} className={`${btn} ${form === "time" ? onBtn : ""}`}>
              <Clock size={15} className={form === "time" ? "" : "text-dorado"} /> Cambiar la hora
            </button>
          </>
        ) : (
          <>
            <button type="button" aria-expanded={form === "reopen"} onClick={() => toggle("reopen")} className={`${btn} ${form === "reopen" ? onBtn : ""}`}>
              <LockOpen size={15} className={form === "reopen" ? "" : "text-rojo"} /> Reabrir la votación
            </button>
            {hasWinner && (
              <button type="button" aria-expanded={form === "gala"} onClick={() => toggle("gala")} className={`${btn} ${form === "gala" ? onBtn : ""}`}>
                <Clapperboard size={15} className={form === "gala" ? "" : "text-rojo"} /> Repetir la gala
              </button>
            )}
          </>
        )}
      </div>

      {form === "time" && (
        <UntilForm initial={madridInput(closesAt)} shortcuts={shortcuts} notifyDefault={false} label="Guardar la hora" busyLabel="Guardando…" dark={dark}
          help={`Ahora se cierra el ${fecha(closesAt, true)}. Las notas se cierran a la vez.`} action={actions.setClose} onDone={done} />
      )}
      {form === "reopen" && (
        <UntilForm initial={reopenAt} shortcuts={shortcuts} notifyDefault label="Reabrir la votación" busyLabel="Reabriendo…" dark={dark}
          help="Se quedan los votos y las notas que había y cada uno puede cambiarlos. Hasta el nuevo recuento no hay MVP; al cerrarse, sale otra vez la gala."
          action={actions.reopen} onDone={done} />
      )}
      {form === "gala" && (
        <form className="space-y-2 rounded-xl bg-gris p-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await actions.gala(notifyGala); setState(r); if (!r?.error) setForm(null); }); }}>
          <p className="text-xs text-negro/65">A todos les vuelve a salir la gala sola al entrar en este partido (y en Inicio, si es el último jugado), como el primer día. El ganador, los votos y las notas no cambian.</p>
          <Notify on={notifyGala} set={setNotifyGala} dark={false} />
          <button type="submit" disabled={pending} className="btn-primary"><Sparkles size={16} /> {pending ? "Preparando…" : "Repetir la gala"}</button>
        </form>
      )}

      {state ? <FormMessage state={state} /> : <p className={`text-xs ${dark ? "text-white/55" : "text-negro/60"}`}>Solo lo ves tú, como superadministrador.</p>}
    </div>
  );
}
