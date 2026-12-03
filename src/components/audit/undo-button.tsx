"use client";
import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { askConfirm } from "@/components/confirm-dialog";

type S = { ok?: string; error?: string } | undefined;

/** 4.39.0 · «Volver a como estaba» en un cambio de la auditoría (solo superadministrador). */
export function UndoButton({ label, question, action }: { label: string; question: string; action: () => Promise<S> }) {
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  if (state?.ok) return <div className="mt-1.5"><FormMessage state={state} /></div>;
  return (
    <div className="mt-1.5 space-y-1.5">
      <button type="button" disabled={pending} onClick={async () => { if ((await askConfirm(question))) start(async () => setState(await action())); }}
        className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-900 disabled:opacity-60">
        <Undo2 size={13} /> {pending ? "Deshaciendo…" : label}
      </button>
      <FormMessage state={state} />
    </div>
  );
}
