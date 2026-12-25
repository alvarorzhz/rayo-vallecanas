/**
 * 5.36.3 · Un toque en un enlace que al final no lleva a ninguna pantalla (mantener pulsado un cromo, contar toques en el
 * escudo). La app ya había empezado a «esperar» la pantalla y a los 12 s sacaba «Está tardando demasiado» sin motivo:
 * quien anula el toque avisa con esto (lo escuchan components/last-view.tsx y nav-progress.tsx).
 */
export const NAV_CANCEL = "rv-nav-anulada";

export function cancelNav(e: { preventDefault(): void }) {
  e.preventDefault();
  window.dispatchEvent(new Event(NAV_CANCEL));
}
