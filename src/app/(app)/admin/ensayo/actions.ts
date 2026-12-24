"use server";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { rehearseScene, rehearseTurnData } from "@/lib/temporada/relevo-server";
import type { TurnData } from "@/lib/temporada/relevo";
import { sendPush } from "@/lib/push/push";
import { geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { pressCues, rateOf, speechScript, wavFile, type PressCues } from "@/lib/noticias/president";

export type EnsayoState = { ok?: string; error?: string } | undefined;

/**
 * 4.61.0 · Modo ensayo: manda un aviso SOLO a los móviles de quien ensaya (el superadministrador de verdad).
 * Con la etiqueta «prueba» no se apunta en el registro de avisos de Gestión.
 */
export async function rehearsePush(_: EnsayoState, f: FormData): Promise<EnsayoState> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { error: "Solo un superadministrador puede ensayar" };
  const title = String(f.get("title") ?? "").trim().slice(0, 120);
  const body = String(f.get("body") ?? "").trim().slice(0, 400);
  const raw = String(f.get("url") ?? "/").trim();
  const url = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  if (!title || !body) return { error: "Escribe el título y el texto del aviso" };
  const devices = await sendPush([s.user.id], { title, body, url, tag: "prueba" });
  if (!devices) return { error: "No te ha llegado a ningún móvil: activa los avisos en Mi perfil desde el móvil donde quieras verlo" };
  return { ok: devices === 1 ? "Aviso enviado a tu móvil. A nadie más." : `Aviso enviado a tus ${devices} dispositivos. A nadie más.` };
}

export type GalaVoice = { ok: true; audio: string; cues: PressCues } | { ok: false; error: string };
/** 5.7.0 · Ensayo de la gala: pone un texto en la voz de Don Rayo, como hará la tarea del 31, sin guardar nada. */
export async function rehearseGalaVoice(text: string): Promise<GalaVoice> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { ok: false, error: "solo un superadministrador puede ensayar" };
  const t = String(text ?? "").trim().slice(0, 900);
  if (!t) return { ok: false, error: "no hay texto" };
  if (!geminiConfigured()) return { ok: false, error: "falta la clave de Gemini" };
  const v = await speakWithGemini(speechScript(t, "gala"), { budgetMs: 100_000 });
  if (!v.pcm) return { ok: false, error: v.error ?? "sin respuesta" };
  const rate = rateOf(v.mime);
  const cues = pressCues(new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2)), rate, t);
  // Vercel no deja contestar con más de 4,5 MB (en base64 ocupa un tercio más)
  if (cues.duration < 2 || v.pcm.byteLength > 3_200_000) return { ok: false, error: "la grabación ha salido mal" };
  return { ok: true, audio: Buffer.from(wavFile(v.pcm, rate)).toString("base64"), cues };
}

const NOTHING: Partial<Record<TurnData["kind"], string>> = {
  fichaje: "Hace falta alguien en la plantilla.", vuelta: "Hace falta alguien en la plantilla.", temporada: "Aún no hay partidos jugados esta temporada.",
  hito: "Aún no hay partidos con acta.", gol: "Aún no hay goles apuntados a nadie.", dia: "No hay ningún partido programado.",
};

/** 5.30.0 · Ensayo de las animaciones que se ven una sola vez. Solo lee. */
export async function rehearseTurn(kind: TurnData["kind"]): Promise<{ data: TurnData } | { error: string }> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { error: "Solo un superadministrador puede ensayar" };
  try {
    const supabase = await createClient();
    const data = kind === "cierre" || kind === "estreno"
      ? await rehearseTurnData(supabase, kind, seasonOf(), s.user.id) : await rehearseScene(supabase, kind, seasonOf(), s.user.id);
    return data ? { data } : { error: NOTHING[kind] ?? "Hace falta tener la liga guardada en Partidos → Liga y algún partido suyo." };
  } catch (e) {
    console.error("Ensayo del relevo:", e instanceof Error ? e.message : e);
    return { error: "No se han podido leer los partidos. Prueba en un rato." };
  }
}
