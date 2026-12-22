"use client";
import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import type { RedoState } from "@/app/(app)/partidos/balance/actions";

/** Solo superadministradores: que Don Rayo lo cuente de otra forma. */
export function RedoBalance({ action }: { action: () => Promise<RedoState> }) {
  const [state, run, busy] = useActionState(action, undefined);
  return (
    <form action={run} className="-mt-2 px-1">
      <button disabled={busy} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-rojo disabled:opacity-60">
        <RefreshCw size={15} className={busy ? "animate-spin motion-reduce:animate-none" : ""} /> {busy ? "Grabando… puede tardar un par de minutos" : "Otra versión"}
      </button>
      <p role="status" className="text-xs text-negro/65">{state?.error ?? state?.ok ?? "Solo lo ves tú. Cambia lo que dice, no las notas."}</p>
    </form>
  );
}
