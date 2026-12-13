import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { rateOf, wavFile } from "@/lib/noticias/president";
import { bomboScript, readBomboCues, splitTake, TAKES, type BomboVoice, type Cue } from "@/lib/lottery/bombo-voice";

/**
 * 4.64.0 · La voz del bombo se graba una sola vez para todas las rifas (dos llamadas a Gemini, gratis) y se
 * guarda como un único audio con dónde empieza cada pieza en sus metadatos, en el almacén de Don Rayo
 * (news-press/bombo/v1/voz.wav): sin tablas nuevas ni SQL. Como la previa (4.37.0), el primero que la pide
 * deja un «turno» de 3 horas para que dos no la creen a la vez; si falla, se reintenta en el turno siguiente.
 */
const BUCKET = "news-press";
const DIR = "bombo/v1";
const FILE = `${DIR}/voz.wav`;
const SLOT_MS = 3 * 3600_000;
/** Silencio entre una pieza y la siguiente dentro del audio guardado. */
const JOIN_SECS = 0.15;

export async function readBomboVoice(): Promise<BomboVoice | null> {
  const store = createAdminClient().storage.from(BUCKET);
  const { data, error } = await store.info(FILE);
  const meta = data?.metadata as { cues?: unknown } | undefined;
  if (error || typeof meta?.cues !== "string") return null;
  try {
    const cues = readBomboCues(JSON.parse(meta.cues));
    return cues ? { url: store.getPublicUrl(FILE).data.publicUrl, cues } : null;
  } catch {
    return null;
  }
}

export async function ensureBomboVoice(): Promise<"ok" | "busy" | "skip" | "error"> {
  if (!geminiConfigured()) return "skip";
  if (await readBomboVoice()) return "ok";
  const store = createAdminClient().storage.from(BUCKET);
  const slot = Math.floor(Date.now() / SLOT_MS);
  const { error: busy } = await store.upload(`${DIR}/turno-${slot}.wav`, new Blob([wavFile(new Uint8Array(0), 24000) as BlobPart], { type: "audio/wav" }), { contentType: "audio/wav", upsert: false });
  if (busy) return "busy";

  // Las dos tomas a la vez (cada una tarda ~10 s)
  const takes = await Promise.all(TAKES.map((t) => speakWithGemini(bomboScript(t.clips.map((c) => c.text)))));
  const parts: { pcm: Int16Array; rate: number }[] = [];
  for (const v of takes) {
    if (!v.pcm) { console.error(`[bombo-voz] ${v.error}`); return "error"; }
    parts.push({ pcm: new Int16Array(v.pcm.buffer.slice(v.pcm.byteOffset, v.pcm.byteOffset + (v.pcm.byteLength & ~1))), rate: rateOf(v.mime) });
  }
  const rate = parts[0].rate;
  if (parts.some((p) => p.rate !== rate)) return "error";

  // Se cortan y se pegan solo las piezas (sin los silencios largos de la grabación), apuntando dónde cae cada una
  const cues: Record<string, Cue> = {};
  const chunks: Int16Array[] = [];
  const gap = new Int16Array(Math.round(JOIN_SECS * rate));
  let offset = 0;
  for (const [i, t] of TAKES.entries()) {
    const cut = splitTake(parts[i].pcm, rate, t.clips.length);
    if (!cut) { console.error(`[bombo-voz] la toma «${t.name}» no se ha podido cortar en ${t.clips.length} piezas`); return "error"; }
    t.clips.forEach((c, k) => {
      const piece = parts[i].pcm.subarray(Math.floor(cut[k].start * rate), Math.ceil(cut[k].end * rate));
      cues[c.key] = { start: +(offset / rate).toFixed(3), end: +((offset + piece.length) / rate).toFixed(3) };
      chunks.push(piece, gap);
      offset += piece.length + gap.length;
    });
  }
  const all = new Int16Array(offset);
  let p = 0;
  for (const c of chunks) { all.set(c, p); p += c.length; }
  const { error } = await store.upload(FILE, new Blob([wavFile(new Uint8Array(all.buffer), rate) as BlobPart], { type: "audio/wav" }), {
    contentType: "audio/wav", cacheControl: "31536000", upsert: true,
    metadata: { cues: JSON.stringify(cues) },
  });
  return error ? "error" : "ok";
}
