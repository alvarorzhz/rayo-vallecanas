"use client";
import { useState, useTransition } from "react";
import { Play } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { askConfirm } from "@/components/confirm-dialog";

type S = { ok?: string; error?: string } | undefined;

/** 4.39.0 · «Lanzar ahora» de una tarea automática (panel de salud). */
export function RunCronButton({ label, action }: { label: string; action: () => Promise<S> }) {
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} className="btn-dark !px-3 !py-1.5 text-sm"
        onClick={async () => { if ((await askConfirm(`¿Lanzar ahora «${label}»? Hace lo mismo que cuando la lanza la app sola (puede mandar avisos).`))) start(async () => setState(await action())); }}>
        <Play size={14} /> {pending ? "Lanzando…" : "Lanzar ahora"}
      </button>
      <FormMessage state={state} />
    </div>
  );
}
