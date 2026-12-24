/**
 * ¿Es un iPhone o un iPad? 5.28.0 · El iPad se presenta como un Mac («Macintosh») desde iPadOS 13: se le distingue
 * porque su pantalla es táctil, y ningún Mac la tiene.
 */
export const isAppleTouch = (userAgent: string, touchPoints = 0) =>
  /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1);
