import { BoardMessage } from "@/components/board-message";
import { Whistle } from "@/components/whistle";

/**
 * Resultado de un formulario: el cartel del cuarto árbitro, verde si ha ido bien y rojo si no (4.54.0).
 * 4.55.0 · Si ha ido bien, el móvil vibra corto como un silbato (donde se pueda; en el iPhone, nada).
 */
export function FormMessage({ state }: { state?: { error?: string; ok?: string } }) {
  if (state?.error) return <BoardMessage tone="error">{state.error}</BoardMessage>;
  if (state?.ok) return <><Whistle signal={state} /><BoardMessage>{state.ok}</BoardMessage></>;
  return null;
}
