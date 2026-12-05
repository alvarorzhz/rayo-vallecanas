import { BoardMessage } from "@/components/board-message";

/** Resultado de un formulario: el cartel del cuarto árbitro, verde si ha ido bien y rojo si no (4.54.0). */
export function FormMessage({ state }: { state?: { error?: string; ok?: string } }) {
  if (state?.error) return <BoardMessage tone="error">{state.error}</BoardMessage>;
  if (state?.ok) return <BoardMessage>{state.ok}</BoardMessage>;
  return null;
}
