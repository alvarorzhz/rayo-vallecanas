/**
 * 5.32.2 · Imágenes de arranque del iPhone. Al tocar el icono, iOS enseña esto hasta que la página pinta algo; si no hay una
 * con la medida exacta del móvil, sale en blanco (no hace caso al color de fondo del manifiesto). Son la misma pantalla del
 * escudo (components/splash.tsx), para que el paso de una a otra no se note.
 * iPhone nuevo con otra medida: se añade aquí y se vuelven a hacer con `node scripts/imagenes-arranque.mjs`.
 */
export const IPHONES: [width: number, height: number, ratio: number][] = [
  [375, 667, 2], // SE (2ª y 3ª), 8
  [414, 736, 3], // 8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14, 16e, 17e
  [428, 926, 3], // 12 y 13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 16
  [430, 932, 3], // 14 y 15 Pro Max, 15 y 16 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [420, 912, 3], // Air
  [440, 956, 3], // 16 y 17 Pro Max
];

export const startupFile = (width: number, height: number, ratio: number) => `/arranque/${width * ratio}x${height * ratio}.png`;

/** Para `appleWebApp.startupImage` (src/app/layout.tsx). La app va siempre en vertical. */
export const STARTUP_IMAGES = IPHONES.map(([w, h, r]) => ({
  url: startupFile(w, h, r),
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
}));
