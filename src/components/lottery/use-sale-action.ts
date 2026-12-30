"use client";
import { useActionState, useRef } from "react";
import { unstable_rethrow } from "next/navigation";
import type { ActionState } from "@/app/(app)/loteria/actions";

/**
 * 5.48.0 · Guardar una venta sin que se repita. Cada venta lleva su identificador, que no cambia hasta que se sabe que
 * se ha guardado: si la red se corta, el formulario se queda como estaba y al pulsar otra vez el servidor reconoce el
 * mismo envío y devuelve la venta que ya había (lottery_register_sale, p_request_id).
 */
export function useSaleAction(action: (s: ActionState, f: FormData) => Promise<ActionState>, button: string) {
  const request = useRef<string | null>(null);
  return useActionState(async (s: ActionState, f: FormData): Promise<ActionState> => {
    request.current ??= crypto.randomUUID();
    f.set("request_id", request.current);
    try {
      const r = await action(s, f);
      if (!r?.error) request.current = null;
      return r;
    } catch (e) {
      try {
        unstable_rethrow(e); // ha ido bien y lleva a la venta
      } catch (nav) {
        request.current = null;
        throw nav;
      }
      return { error: `Se ha cortado la conexión y no sabemos si la venta se ha guardado. Cuando tengas cobertura, pulsa otra vez «${button}» sin salir de aquí: si ya estaba, no se repite.` };
    }
  }, undefined);
}
