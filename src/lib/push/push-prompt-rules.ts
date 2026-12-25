/** Cuándo se piden los avisos: la pantalla al entrar y la tarjeta de Inicio (sin agobiar). Puro, con pruebas. */
export type PromptMode = "ask" | "ios" | "denied";

/** 5.37.0 · A quien no recibe avisos en ningún dispositivo, la pantalla vuelve a la semana y hasta cuatro veces. */
export const PROMPT_PAUSE_DAYS = 7;
export const PROMPT_MAX_TIMES = 4;
/** A quien ya los recibe en otro dispositivo se le pregunta mucho menos por este. */
export const OTHER_PAUSE_DAYS = 30;
export const OTHER_MAX_TIMES = 2;
/** La tarjeta de Inicio se puede quitar unos días, pero vuelve hasta que se activan. */
export const CARD_PAUSE_DAYS = 4;

export type PushState = {
  supported: boolean;
  permission: NotificationPermission | null;
  ios: boolean;
  standalone: boolean;
};

/** Qué le falta a este dispositivo para recibir avisos (null = nada, o no se puede). */
export function pushMode(o: PushState): PromptMode | null {
  if (o.supported) return o.permission === "default" ? "ask" : o.permission === "denied" ? "denied" : null;
  // En iPhone los avisos solo funcionan con la app instalada en la pantalla de inicio
  return o.ios && !o.standalone ? "ios" : null;
}

export function promptDecision(o: PushState & {
  /** Última vez que se cerró la pantalla (ms) y cuántas veces. */
  lastAt: number;
  times: number;
  now: number;
  /** Ya recibe los avisos en otro dispositivo. */
  elsewhere?: boolean;
}): PromptMode | null {
  const mode = pushMode(o);
  if (!mode) return null;
  if (o.times >= (o.elsewhere ? OTHER_MAX_TIMES : PROMPT_MAX_TIMES)) return null;
  if (o.lastAt && o.now - o.lastAt < (o.elsewhere ? OTHER_PAUSE_DAYS : PROMPT_PAUSE_DAYS) * 864e5) return null;
  // Bloqueado: la pantalla lo explica una sola vez (luego queda la tarjeta de Inicio)
  if (mode === "denied" && o.times > 0) return null;
  return mode;
}

/** Tarjeta de Inicio: solo en el móvil o la tableta, y solo si no se ha quitado hace poco. */
export function cardDecision(o: PushState & { touch: boolean; hiddenAt: number; now: number }): PromptMode | null {
  if (!o.touch) return null;
  if (o.hiddenAt && o.now - o.hiddenAt < CARD_PAUSE_DAYS * 864e5) return null;
  return pushMode(o);
}
