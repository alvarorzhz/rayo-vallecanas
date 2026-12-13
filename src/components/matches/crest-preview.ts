import { cleanCrest } from "@/lib/liga/crest-clean";

/** Lado máximo con el que se hace la vista previa (más no se nota y tarda más en el móvil). */
const MAX = 512;

/**
 * Vista previa en el móvil de cómo quedará un escudo subido a mano (4.59.0): la misma limpieza que
 * hace el servidor al guardarlo. Devuelve la imagen como data URL y si se le ha quitado fondo.
 */
export async function previewCrest(file: File, keepBackground: boolean): Promise<{ url: string; removed: boolean } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const src = document.createElement("canvas");
    src.width = w; src.height = h;
    const sctx = src.getContext("2d");
    if (!sctx) return null;
    sctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const img = sctx.getImageData(0, 0, w, h);
    const clean = cleanCrest({ data: img.data, width: w, height: h }, { keepBackground });
    const out = document.createElement("canvas");
    out.width = clean.width; out.height = clean.height;
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.putImageData(new ImageData(new Uint8ClampedArray(clean.data), clean.width, clean.height), 0, 0);
    return { url: out.toDataURL("image/png"), removed: clean.removedBackground };
  } catch {
    return null;
  }
}
