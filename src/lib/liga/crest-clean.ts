/**
 * Limpieza de escudos de rivales (4.59.0). Los de futormes llegan como un cuadrado con fondo
 * blanco, negro o crema; este código quita ese fondo, recorta lo que sobra y deja el escudo
 * centrado en un cuadrado transparente, para que todos se vean del mismo tamaño y sin caja.
 *
 * Funciona sobre píxeles RGBA sueltos (sin sharp ni canvas) para usarlo igual en el servidor
 * (al importar o guardar) y en el móvil (vista previa al subir uno a mano).
 *
 * Cómo decide el fondo: mira el marco de la imagen. Si casi todo el marco es de un mismo color
 * (o ya transparente), ese es el fondo, y se borra rellenando desde los bordes solo lo que toca
 * el marco y se parece a ese color; lo que está dentro del escudo, aunque sea del mismo color,
 * no se toca porque no está unido al borde. Si el marco no es de un color, no se borra nada.
 */

export type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };
export type CleanResult = Pixels & { removedBackground: boolean };

/** Diferencia de color aceptada como «fondo» (suma de diferencias R+G+B). */
export const TOLERANCE = 48;
/** Salto máximo entre dos píxeles vecinos para seguir un fondo en degradado. */
const GRADIENT_STEP = 12;
/** Proporción del marco que tiene que ser de un mismo color para tratarlo como fondo. */
const FRAME_SHARE = 0.6;

const dist = (d: ArrayLike<number>, i: number, r: number, g: number, b: number) =>
  Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);

/** Índices (píxel, no byte) del marco exterior de la imagen. */
function frame(w: number, h: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1);
  return out;
}

/** Color de fondo del marco, «transparente» o null si el marco no es de un solo color. */
export function frameColor({ data, width, height }: Pixels): [number, number, number] | "transparent" | null {
  const ring = frame(width, height);
  if (!ring.length) return null;
  const clear = ring.filter((p) => data[p * 4 + 3] < 40).length;
  if (clear / ring.length >= FRAME_SHARE) return "transparent";
  // Color más repetido del marco (agrupado de 16 en 16 para que el ruido del JPEG no lo parta)
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (const p of ring) {
    const i = p * 4;
    if (data[i + 3] < 40) continue;
    const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const s = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    s.n++; s.r += data[i]; s.g += data[i + 1]; s.b += data[i + 2];
    buckets.set(k, s);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const s of buckets.values()) if (!best || s.n > best.n) best = s;
  if (!best) return null;
  const ref: [number, number, number] = [best.r / best.n, best.g / best.n, best.b / best.n].map(Math.round) as [number, number, number];
  const near = ring.filter((p) => data[p * 4 + 3] < 40 || dist(data, p * 4, ...ref) <= TOLERANCE).length;
  return near / ring.length >= FRAME_SHARE ? ref : null;
}

/** Quita el fondo unido al borde. Devuelve una copia; la original no se toca. */
export function removeBackground(px: Pixels): CleanResult {
  const { width: w, height: h } = px;
  const data = new Uint8ClampedArray(px.data);
  const ref = frameColor(px);
  if (!ref || ref === "transparent") return { data, width: w, height: h, removedBackground: false };
  const [r, g, b] = ref;
  const gone = new Uint8Array(w * h);
  const stack: number[] = [];
  for (const p of frame(w, h)) {
    const i = p * 4;
    if (data[i + 3] < 40 || dist(data, i, r, g, b) <= TOLERANCE) { gone[p] = 1; stack.push(p); }
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p - x) / w;
    const next = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of next) {
      if (q < 0 || gone[q]) continue;
      const i = q * 4;
      // Parecido al fondo, o (para fondos en degradado, como una captura de pantalla) casi igual que el
      // píxel de fondo de al lado sin alejarse demasiado del color del fondo
      const d = dist(data, i, r, g, b);
      const step = dist(data, i, data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
      if (data[i + 3] < 40 || d <= TOLERANCE || (step <= GRADIENT_STEP && d <= TOLERANCE * 4)) { gone[q] = 1; stack.push(q); }
    }
  }
  let removed = 0;
  for (let p = 0; p < w * h; p++) if (gone[p]) removed++;
  // Si se iría casi todo, el «fondo» era el escudo: mejor no tocar nada
  if (removed === 0 || removed > w * h * 0.92) return { data: new Uint8ClampedArray(px.data), width: w, height: h, removedBackground: false };
  for (let p = 0; p < w * h; p++) if (gone[p]) data[p * 4 + 3] = 0;
  // Borde suave: los píxeles del escudo pegados al fondo que aún se parecen a él se aclaran en
  // proporción y se les quita el tinte del fondo (si no, queda un halo blanco o negro alrededor)
  for (let p = 0; p < w * h; p++) {
    if (gone[p]) continue;
    const x = p % w, y = (p - x) / w;
    const touches = (x > 0 && gone[p - 1]) || (x < w - 1 && gone[p + 1]) || (y > 0 && gone[p - w]) || (y < h - 1 && gone[p + w]);
    if (!touches) continue;
    const i = p * 4;
    const d = dist(data, i, r, g, b);
    if (d >= TOLERANCE * 2) continue;
    const a = Math.max(0.15, (d - TOLERANCE) / TOLERANCE);
    if (a >= 1) continue;
    data[i] = (data[i] - (1 - a) * r) / a;
    data[i + 1] = (data[i + 1] - (1 - a) * g) / a;
    data[i + 2] = (data[i + 2] - (1 - a) * b) / a;
    data[i + 3] = Math.round(data[i + 3] * a);
  }
  return { data, width: w, height: h, removedBackground: true };
}

/** Caja de lo que se ve (alfa > 16). Null si la imagen está vacía. */
export function visibleBox({ data, width, height }: Pixels): { x: number; y: number; w: number; h: number } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Recorta lo transparente y centra el escudo en un cuadrado transparente. */
export function squareCrop(px: Pixels): Pixels {
  const box = visibleBox(px) ?? { x: 0, y: 0, w: px.width, h: px.height };
  const side = Math.max(box.w, box.h);
  const out = new Uint8ClampedArray(side * side * 4);
  const ox = Math.floor((side - box.w) / 2), oy = Math.floor((side - box.h) / 2);
  for (let y = 0; y < box.h; y++) {
    const from = ((box.y + y) * px.width + box.x) * 4;
    out.set(px.data.subarray(from, from + box.w * 4), ((oy + y) * side + ox) * 4);
  }
  return { data: out, width: side, height: side };
}

/** Todo junto: quita el fondo (si se pide y se puede) y lo deja en un cuadrado justo. */
export function cleanCrest(px: Pixels, { keepBackground = false } = {}): CleanResult {
  const r = keepBackground ? { ...px, data: new Uint8ClampedArray(px.data), removedBackground: false } : removeBackground(px);
  return { ...squareCrop(r), removedBackground: r.removedBackground };
}

/** Marca en el nombre del archivo: escudo ya pasado por la limpieza (o guardado tal cual a propósito). */
export const CLEAN_TAG = "-limpio";
export const AS_IS_TAG = "-tal-cual";
export const crestIsProcessed = (url: string | null | undefined) => !!url && (url.includes(`${CLEAN_TAG}.`) || url.includes(`${AS_IS_TAG}.`));
