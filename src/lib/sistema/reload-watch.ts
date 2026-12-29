/**
 * 5.47.2 · La recarga por versión nueva que se queda a medias. El 29-12, en un iPhone: el servidor tuvo Inicio listo a los
 * ~5 s y a los 12 s la app seguía en la página vieja, con el escudo puesto; al darle a «Recargar» entró a la primera.
 * Aquí se decide, sin navegador para poder probarlo, si esa recarga se ha perdido y hay que volver a pedirla.
 */

/** Lo que sabe el service worker de la última página que ha pedido el móvil (public/sw.js, mensaje rv-nav?). Horas del móvil. */
export type NavState = { at: number; answered: number | null } | null;
export type ReloadState = "sin-pedir" | "esperando" | "contestada";

/** Con la respuesta ya en el móvil, lo que se le deja para cambiar de página. */
export const HANDOVER_MS = 3000;
/** Lo que se espera a que la petición salga del móvil. */
export const LEAVE_MS = 4000;

/** Cómo va la recarga pedida en `since`. Una petición de antes no cuenta. */
export function reloadState(nav: NavState, since: number): ReloadState {
  if (!nav || nav.at < since - 50) return "sin-pedir";
  return nav.answered === null ? "esperando" : "contestada";
}

/** ¿Se ha perdido? Si el servidor aún no ha contestado, no: pedirla otra vez solo le daría más trabajo. */
export function reloadLost(nav: NavState, since: number, now: number): boolean {
  const st = reloadState(nav, since);
  if (st === "sin-pedir") return now - since >= LEAVE_MS;
  return st === "contestada" && now - nav!.answered! >= HANDOVER_MS;
}
