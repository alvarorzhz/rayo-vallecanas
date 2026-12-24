"use client";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import type { ActionState } from "@/app/(app)/plantilla/actions";
import { confirmSubmit } from "@/components/confirm-dialog";
import { KeepForm } from "@/components/keep-form";

type A = (s: ActionState, f: FormData) => Promise<ActionState>;

/** Apuntar una sanción del comité: cuántos partidos y por qué. */
export function SuspensionForm({ action }: { action: A }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <KeepForm action={formAction} state={state} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="susp_matches">Partidos</label>
        <select id="susp_matches" name="matches" defaultValue="1" className="input w-auto">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "partido" : "partidos"}</option>)}
        </select>
        <label className="sr-only" htmlFor="susp_reason">Motivo</label>
        <input id="susp_reason" name="reason" maxLength={200} placeholder="Motivo (opcional): roja directa, protestar…" className="input min-w-0 flex-1 basis-48" />
      </div>
      <SubmitButton className="btn-dark" pendingText="Guardando…">Apuntar sanción</SubmitButton>
      <FormMessage state={state} />
    </KeepForm>
  );
}

/** Quitar una sanción apuntada por error o retirada por el comité. */
export function RemoveSuspensionForm({ action }: { action: () => Promise<ActionState> }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} onSubmit={(e) => confirmSubmit(e, "¿Quitar esta sanción?")}>
      <SubmitButton className="text-xs font-semibold text-negro/65 hover:text-rojo" pendingText="Quitando…">Quitar</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
