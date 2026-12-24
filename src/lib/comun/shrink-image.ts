/** Reduce las fotos del móvil (varios MB) a 1600 px antes de subirlas; los PDF se suben tal cual. */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 600_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Lo que cabe de sobra en un envío de formulario (Next corta en 1 MB, contando los demás campos). */
export const FORM_IMAGE_MAX = 900_000;

/**
 * 5.28.0 · Logos y escudos: si pesan demasiado se reducen hasta que quepan, sin cambiar de formato (en PNG se conserva
 * el fondo transparente). null si la imagen no se puede leer y no cabe como está.
 */
export async function fitImage(file: File): Promise<File | null> {
  if (file.size <= FORM_IMAGE_MAX) return file;
  try {
    const bmp = await createImageBitmap(file);
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    for (const side of [1200, 900, 700, 500, 350]) {
      const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.88));
      if (blob && blob.size <= FORM_IMAGE_MAX) return new File([blob], file.name.replace(/\.\w+$/, "") + (type === "image/png" ? ".png" : ".jpg"), { type });
    }
  } catch {}
  return null;
}
