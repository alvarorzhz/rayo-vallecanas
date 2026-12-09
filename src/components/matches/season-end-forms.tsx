"use client";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";
import type { SeasonEndState } from "@/app/(app)/partidos/season-actions";

/** 4.57.0 · Botón con un segundo toque para confirmar (sin ventanas del navegador). */
export function ConfirmAction({ label, confirm, run, testId, dark = true }: { label: string; confirm: string; run: () => Promise<SeasonEndState>; testId: string; dark?: boolean }) {
  const [ask, setAsk] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<SeasonEndState>();
  return (
    <div className="space-y-2" data-testid={testId}>
      {ask ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-rojo/5 p-2 ring-1 ring-rojo/15">
          <span className="min-w-0 flex-1 text-sm font-semibold">{confirm}</span>
          <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={pending}
            onClick={() => start(async () => { setState(await run()); setAsk(false); })}>
            {pending ? "Un momento…" : "Sí"}
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" disabled={pending} onClick={() => setAsk(false)}>No</button>
        </div>
      ) : (
        <button type="button" className={dark ? "btn-dark w-full sm:w-auto" : "btn-ghost w-full sm:w-auto"} onClick={() => { setState(undefined); setAsk(true); }}>{label}</button>
      )}
      <FormMessage state={state} />
    </div>
  );
}
