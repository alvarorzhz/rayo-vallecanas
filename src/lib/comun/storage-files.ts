import type { SupabaseClient } from "@supabase/supabase-js";

export type BucketFile = { path: string; size: number; at: string };

/** Todos los archivos de un cajón de Storage, carpetas incluidas. */
export async function listBucketFiles(admin: SupabaseClient, bucket: string): Promise<BucketFile[]> {
  const out: BucketFile[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (let offset = 0; ; offset += 1000) {
      const { data: items, error } = await admin.storage.from(bucket).list(dir, { limit: 1000, offset });
      if (error) throw new Error(`No se pudo leer ${bucket}/${dir}: ${error.message}`);
      for (const it of items ?? []) {
        const path = dir ? `${dir}/${it.name}` : it.name;
        if (!it.id) await walk(path); // carpeta
        else out.push({ path, size: Number(it.metadata?.size ?? 0), at: it.created_at ?? "" });
      }
      if (!items || items.length < 1000) break;
    }
  };
  await walk("");
  return out;
}
