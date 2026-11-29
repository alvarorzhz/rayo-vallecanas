"use client";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";

type S = { error?: string; ok?: string } | undefined;
export type Until = (until: string, notify: boolean) => Promise<S>;

/** Avisar al equipo (casilla). */
export function Notify({ on, set, dark }: { on: boolean; set: (v: boolean) => void; dark: boolean }) {
  return (
    <label className={`flex min-h-11 items-center gap-2 text-sm ${dark ? "text-white/85" : "text-negro/80"}`}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5 accent-[#d20d17]" />
      Avisar al equipo con una notificación
    </label>
  );
}

/** Día y hora de cierre (hora de Madrid), con atajos. */
export function UntilForm({ initial, shortcuts, notifyDefault, label, busyLabel, help, action, dark, onDone }: {
  initial: string; shortcuts: { label: string; value: string }[]; notifyDefault: boolean; label: string; busyLabel: string;
  help: string; action: Until; dark: boolean; onDone: (s: S) => void;
}) {
  const [until, setUntil] = useState(initial);
  const [notify, setNotify] = useState(notifyDefault);
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition active:scale-95 ${
    on ? "bg-dorado text-negro ring-dorado" : dark ? "bg-white/10 text-white ring-white/20 hover:bg-white/20" : "bg-white text-negro ring-black/15 hover:ring-negro/40"}`;
  return (
    <form className={`space-y-2 rounded-xl p-3 ${dark ? "bg-white/5 ring-1 ring-white/10" : "bg-gris"}`}
      onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await action(until, notify); setState(r); if (!r?.error) onDone(r); }); }}>
      <p className={`text-xs ${dark ? "text-white/70" : "text-negro/65"}`}>{help}</p>
      <div className="flex flex-wrap gap-1.5">
        {shortcuts.map((x) => <button key={x.label} type="button" className={chip(until === x.value)} onClick={() => setUntil(x.value)}>{x.label}</button>)}
      </div>
      <label className={`block text-xs font-bold ${dark ? "text-white/80" : "text-negro/70"}`}>
        Se cierra el (hora de Madrid)
        <input type="datetime-local" required value={until} onChange={(e) => setUntil(e.target.value)}
          className="input mt-1 block w-full max-w-xs !text-negro" />
      </label>
      <Notify on={notify} set={setNotify} dark={dark} />
      <button type="submit" disabled={pending} className="btn-primary">{pending ? busyLabel : label}</button>
      <FormMessage state={state?.error ? state : undefined} />
    </form>
  );
}

