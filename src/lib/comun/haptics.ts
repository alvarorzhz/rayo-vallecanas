/**
 * 4.55.0 · Vibración corta tipo silbato al confirmar algo en el móvil: «pi-piii», dos toques muy breves.
 * Solo donde el navegador sabe vibrar (Android); Safari del iPhone no tiene navigator.vibrate y no pasa nada.
 * Nunca lanza error: si el navegador lo bloquea (sin un toque previo del usuario, ahorro de batería…), se calla.
 * Un solo silbato por confirmación: si ya ha sonado hace menos de 1,5 s (el botón y el cartel de «guardado»
 * de la misma acción), no repite.
 */
export const WHISTLE: readonly number[] = [22, 60, 48];
const GAP_MS = 1500;
let last = -Infinity;

type Nav = { vibrate?: (pattern: number | number[]) => boolean } | undefined;

export function whistle(
  nav: Nav = typeof navigator === "undefined" ? undefined : (navigator as Nav),
  now: number = Date.now(),
): boolean {
  if (!nav || typeof nav.vibrate !== "function") return false;
  if (now - last < GAP_MS) return false;
  try {
    const ok = nav.vibrate([...WHISTLE]) === true;
    if (ok) last = now;
    return ok;
  } catch {
    return false;
  }
}
