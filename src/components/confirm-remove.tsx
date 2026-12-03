"use client";
import { useState, useTransition, type ReactNode } from "react";
import { FormMessage } from "@/components/form-message";
import { askConfirm } from "@/components/confirm-dialog";

type Result = { error?: string; ok?: string } | void;

/**
 * 4.32.4 · Botón de quitar que pregunta antes y, si no se puede, lo dice
 * (antes estos botones borraban al primer toque y fallaban en silencio).
 */
export function ConfirmRemove({ action, question, label, className, children }: {
  action: () => Promise<Result>;
  /** Lo que se pregunta antes de quitar. */
  question: string;
  /** Texto para lectores de pantalla. */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ error?: string }>();
  return (
    <div className="relative shrink-0">
      <button type="button" aria-label={label} disabled={pending} className={className}
        onClick={async () => {
          if (!(await askConfirm(question))) return;
          setState(undefined);
          start(async () => {
            const r = await action().catch(() => ({ error: "No se ha podido quitar. Comprueba la conexión y prueba otra vez." }));
            if (r?.error) setState({ error: r.error });
          });
        }}>
        {children}
      </button>
      {state?.error && (
        // Flotando debajo del botón, para no descolocar la fila en la que está
        <div className="absolute right-0 top-full z-20 mt-1 w-64 max-w-[80vw] rounded-xl bg-white shadow-lg">
          <FormMessage state={state} />
        </div>
      )}
    </div>
  );
}
