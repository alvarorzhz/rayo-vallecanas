/**
 * Cuánto hay que mover la barra inferior del móvil para que quede pegada al borde de abajo de lo visible
 * (components/nav.tsx, v4.12.1). Va aparte para poder probarlo sin navegador.
 *
 * 4.63.2 · En el iPhone (sobre todo en la app instalada) `visualViewport.height` se puede quedar con la altura
 * de cuando estaba el teclado abierto aunque ya se haya cerrado: es un fallo conocido de WebKit (iOS 26). La
 * versión anterior se lo creía y subía la barra unos 350 px, a media pantalla. Ahora:
 *  - Hacia abajo (la barra flota por encima del borde, el fallo original) se corrige como antes.
 *  - Hacia arriba solo se sube un poco (la barra de Safari, como mucho MAX_UP px) y nunca en la app instalada,
 *    donde no hay barra del navegador que tape nada: lo único que puede encoger lo visible ahí es el teclado.
 *    Un hueco más grande sin estar escribiendo es una medida vieja del teclado y se ignora.
 */
export const KEYBOARD_MIN = 120;
export const MAX_UP = 100;
export const MAX_DOWN = 400;

export type AnchorInput = {
  innerHeight: number;
  vvHeight: number;
  vvOffsetTop: number;
  vvScale: number;
  /** Hay un campo de texto con el foco. */
  typing: boolean;
  /** App instalada (display-mode: standalone). */
  standalone: boolean;
  /** Borde de abajo de la barra sin el desplazamiento que ya lleva puesto. */
  naturalBottom: number;
};

export function anchorShift(i: AnchorInput): { keyboard: boolean; shift: number } {
  const keyboard = i.typing && i.innerHeight - i.vvHeight > KEYBOARD_MIN;
  // Con zoom de pellizco o con el teclado no se toca: la barra va escondida o sigue a la página
  if (keyboard || i.vvScale >= 1.01) return { keyboard, shift: 0 };
  const gap = Math.round(i.vvOffsetTop + i.vvHeight - i.naturalBottom);
  if (gap >= 1 && gap < MAX_DOWN) return { keyboard, shift: gap };
  if (gap <= -1 && -gap <= MAX_UP && !i.standalone) return { keyboard, shift: gap };
  return { keyboard, shift: 0 };
}
