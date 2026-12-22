import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { listBucketFiles } from "@/lib/comun/storage-files";
import { wavFile } from "@/lib/noticias/president";
import { checkMp3, encodeMp3, readWav, shiftCues } from "@/lib/noticias/voice-file";

/**
 * 5.11.1 · El almacén de la voz de Don Rayo (cajón news-press): crónicas, previas, cumpleaños, bombo y gala.
 * Todo se guarda en MP3; si algo falla al comprimir, se guarda el WAV de siempre: nunca se pierde una voz por esto.
 */
const BUCKET = "news-press";
const CACHE = "31536000";
type Meta = Record<string, string>;
const asBlob = (b: Uint8Array, type: string) => new Blob([b as BlobPart], { type });

/** Lo que va en los metadatos según el formato: en el bombo, los tiempos cambian un poco con el MP3. */
export type VoiceMeta = (format: "mp3" | "wav") => Meta;

/** Guarda una voz. `base` es la ruta sin extensión. Devuelve null si no se ha podido guardar de ninguna forma. */
export async function saveVoice(base: string, pcm: Uint8Array, rate: number, opts: { upsert?: boolean; metadata?: VoiceMeta } = {}): Promise<{ path: string; url: string } | null> {
  const store = createAdminClient().storage.from(BUCKET);
  const put = async (format: "mp3" | "wav", body: Uint8Array) => {
    const path = `${base}.${format}`, type = format === "mp3" ? "audio/mpeg" : "audio/wav";
    const { error } = await store.upload(path, asBlob(body, type), { contentType: type, cacheControl: CACHE, upsert: !!opts.upsert, metadata: opts.metadata?.(format) });
    if (error) console.error(`[voz] ${path}: ${error.message}`);
    return error ? null : { path, url: store.getPublicUrl(path).data.publicUrl };
  };
  try {
    const samples = new Int16Array(pcm.slice(0, pcm.length & ~1).buffer);
    const mp3 = encodeMp3(samples, rate);
    const check = await checkMp3(samples, rate, mp3);
    const saved = check.ok ? await put("mp3", mp3) : null;
    if (saved) return saved;
    console.error(`[voz] ${base}: se guarda sin comprimir (parecido ${check.total.toFixed(3)}, peor ${check.worst.toFixed(3)})`);
  } catch (e) {
    console.error(`[voz] ${base}: se guarda sin comprimir: ${(e as Error).message}`);
  }
  return put("wav", wavFile(pcm, rate));
}

/** Una voz con nombre fijo (previa, bombo) y sus metadatos: en MP3 o, si es de antes, en WAV. */
export async function findVoice(base: string): Promise<{ url: string; metadata: Record<string, unknown> } | null> {
  const store = createAdminClient().storage.from(BUCKET);
  for (const ext of ["mp3", "wav"]) {
    const { data, error } = await store.info(`${base}.${ext}`);
    if (!error && data) return { url: store.getPublicUrl(`${base}.${ext}`).data.publicUrl, metadata: (data.metadata ?? {}) as Record<string, unknown> };
  }
  return null;
}

/** Dónde se apunta la dirección de cada voz. Las previas y el bombo no están: se buscan por su nombre. */
const REFS = [
  ["news_articles", "press_audio_url"],
  ["birthday_greetings", "audio_url"],
  ["gala_scripts", "welcome_url"],
  ["gala_scripts", "closing_url"],
] as const;

export type CompressReport = { done: number; kept: number; left: number; saved: number; problems: string[] };

/**
 * Pasa a MP3 las voces que siguen en WAV. Una a una, y el original solo se borra al final del todo:
 *   1. se comprime, se vuelve a abrir y se compara con el original;
 *   2. se sube y se baja otra vez para comprobar que ha llegado entera;
 *   3. se cambia la dirección donde esté apuntada.
 * Si algo no cuadra, esa voz se queda como estaba. Se puede llamar las veces que haga falta: solo hace lo que falta.
 */
export async function compressVoices({ budgetMs = 90_000, minAgeMs = 3600_000 } = {}): Promise<CompressReport> {
  const start = Date.now();
  const admin = createAdminClient();
  const store = admin.storage.from(BUCKET);
  const out: CompressReport = { done: 0, kept: 0, left: 0, saved: 0, problems: [] };
  // Fuera los «turnos» (WAV vacíos) y lo de hace menos de una hora: puede que aún se esté guardando
  const wavs = (await listBucketFiles(admin, BUCKET)).filter((f) => f.path.endsWith(".wav") && f.size > 1000 && !(Date.now() - Date.parse(f.at) < minAgeMs));
  for (const [i, f] of wavs.entries()) {
    if (Date.now() - start > budgetMs) { out.left = wavs.length - i; break; }
    const to = f.path.replace(/\.wav$/, ".mp3");
    const keep = (why: string) => { out.kept++; out.problems.push(`${f.path}: ${why}`); console.error(`[voz] ${f.path} se queda en WAV: ${why}`); };
    try {
      const { data: blob, error } = await store.download(f.path);
      const wav = blob && !error ? readWav(new Uint8Array(await blob.arrayBuffer())) : null;
      if (!wav) { keep("no se ha podido leer"); continue; }
      const mp3 = encodeMp3(wav.pcm, wav.rate);
      const check = await checkMp3(wav.pcm, wav.rate, mp3);
      if (!check.ok) { keep(`comprimida no suena igual (${check.total.toFixed(3)} / ${check.worst.toFixed(3)})`); continue; }

      // Lo que dice y sus tiempos van con el archivo (previas y bombo)
      const info = await store.info(f.path);
      if (info.error) { keep("no se han podido leer sus datos"); continue; }
      const metadata = { ...(info.data?.metadata as Meta | undefined) };
      if (f.path.startsWith("bombo/") && metadata.cues) metadata.cues = JSON.stringify(shiftCues(JSON.parse(metadata.cues), wav.rate));
      const up = await store.upload(to, asBlob(mp3, "audio/mpeg"), { contentType: "audio/mpeg", cacheControl: CACHE, upsert: true, metadata });
      if (up.error) { keep(`no se ha podido subir (${up.error.message})`); continue; }
      const back = await store.download(to);
      if (back.error || !Buffer.from(await back.data.arrayBuffer()).equals(Buffer.from(mp3))) {
        await store.remove([to]);
        keep("no ha llegado entera");
        continue;
      }

      const url = store.getPublicUrl(f.path).data.publicUrl, next = store.getPublicUrl(to).data.publicUrl;
      let failed = "";
      for (const [table, column] of REFS) {
        const r = await admin.from(table).update({ [column]: next }).eq(column, url);
        if (r.error) { failed = `${table}: ${r.error.message}`; break; }
      }
      // A medias: las dos existen y suenan igual; se acaba en la próxima vuelta
      if (failed) { keep(failed); continue; }
      const gone = await store.remove([f.path]);
      if (gone.error) { keep(`comprimida, pero no se ha borrado el original (${gone.error.message})`); continue; }
      out.done++;
      out.saved += f.size - mp3.length;
    } catch (e) {
      keep((e as Error).message);
    }
  }
  return out;
}
