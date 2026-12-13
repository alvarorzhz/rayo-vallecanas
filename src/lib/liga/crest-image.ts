import "server-only";
import { AS_IS_TAG, CLEAN_TAG, cleanCrest, crestIsProcessed } from "@/lib/liga/crest-clean";
import { logDbError } from "@/lib/comun/db-result";
import type { SupabaseClient } from "@supabase/supabase-js";

type Sharp = (typeof import("sharp"))["default"];
let sharpP: Promise<Sharp | null> | null = null;
const sharpLib = () => (sharpP ??= import("sharp").then((m) => (m.default ?? m) as Sharp).catch(() => null));

/** Lado del cuadrado final: los pequeños se amplían a 256 px y los grandes se quedan en 512. */
const MIN_SIDE = 256;
const MAX_SIDE = 512;

/**
 * Escudo listo para guardar: sin fondo (salvo keepBackground), recortado, cuadrado y en PNG.
 * Devuelve null si sharp no está o la imagen no se puede leer (entonces se guarda la original).
 */
export async function prepareCrest(input: ArrayBuffer | Buffer, opts: { keepBackground?: boolean } = {}): Promise<Buffer | null> {
  const sharp = await sharpLib();
  if (!sharp) return null;
  try {
    const { data, info } = await sharp(Buffer.from(input as ArrayBuffer)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const clean = cleanCrest({ data, width: info.width, height: info.height }, opts);
    const side = Math.min(MAX_SIDE, Math.max(MIN_SIDE, clean.width));
    return await sharp(Buffer.from(clean.data.buffer, clean.data.byteOffset, clean.data.byteLength), { raw: { width: clean.width, height: clean.height, channels: 4 } })
      .resize(side, side, { kernel: "lanczos3", fit: "fill" })
      .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
      .toBuffer();
  } catch {
    return null;
  }
}

export const crestPath = (rivalId: string, keepBackground = false) => `${rivalId}/${Date.now()}${keepBackground ? AS_IS_TAG : CLEAN_TAG}.png`;

/**
 * Repasa los escudos guardados antes de la 4.59.0 (o subidos sin pasar por la limpieza): los
 * descarga, los limpia y los vuelve a guardar. Va por tandas para no alargar la sincronización.
 * Devuelve cuántos ha arreglado.
 */
export async function cleanStoredCrests(admin: SupabaseClient, limit = 25): Promise<number> {
  const { data: rivals } = await admin.from("rivals").select("id, crest_url").not("crest_url", "is", null);
  const todo = (rivals ?? []).filter((r) => !crestIsProcessed(r.crest_url)).slice(0, limit);
  let fixed = 0;
  for (const r of todo) {
    try {
      const res = await fetch(r.crest_url as string, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const png = await prepareCrest(await res.arrayBuffer());
      if (!png) continue;
      const path = crestPath(r.id);
      const { data: old } = await admin.storage.from("rival-crests").list(r.id);
      const up = await admin.storage.from("rival-crests").upload(path, png, { contentType: "image/png", upsert: true });
      if (up.error) continue;
      const url = admin.storage.from("rival-crests").getPublicUrl(path).data.publicUrl;
      if (logDbError(await admin.from("rivals").update({ crest_url: url }).eq("id", r.id), "liga (limpiar escudo)")) {
        await admin.storage.from("rival-crests").remove([path]);
        continue;
      }
      if (old?.length) await admin.storage.from("rival-crests").remove(old.map((o) => `${r.id}/${o.name}`));
      fixed++;
    } catch {
      /* se intenta en la próxima sincronización */
    }
  }
  return fixed;
}
