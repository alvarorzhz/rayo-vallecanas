import { NextResponse } from "next/server";
import { speakWithGemini, TTS_MODELS } from "@/lib/noticias/gemini";
import { closingFallback } from "@/lib/temporada/rayos-oro";
import { pressCues, rateOf, speechScript } from "@/lib/noticias/president";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/**
 * 4.64.3 · Prueba de la voz de Don Rayo con la clave de producción, sin guardar nada: dice qué modelo contesta,
 * cuánto tarda y cuántos segundos de voz salen (si saliera mucho más largo que el texto, estaría leyendo las notas).
 * Solo desde la dirección propia de un despliegue (rayo-vallecanas-xxxx-alvaro-cc85.vercel.app), que Vercel protege
 * con el inicio de sesión del dueño; desde rayo-vallecanas.vercel.app contesta 404. Gasta una voz del cupo gratis por llamada.
 * ?model=… prueba solo ese modelo. 5.46.4 · ?gala=1 prueba el discurso de reserva de los Rayos de Oro, con el tono y el tope de la gala.
 */
const PROTECTED_HOST = /^rayo-vallecanas-[a-z0-9]+-alvaro-cc85\.vercel\.app$/;
const SAMPLE = "¡Buenas noches, señores de la prensa! Tres a uno y para casa, que esto no es suerte, es oficio. Dani, el MVP, ha estado enorme. Y a los de arriba, que vayan haciendo sitio.";

export async function GET(req: Request) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (!PROTECTED_HOST.test(host)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const params = new URL(req.url).searchParams;
  const only = params.get("model");
  const gala = params.has("gala");
  const text = gala ? closingFallback(2026, "Dani") : SAMPLE;
  const t0 = Date.now();
  const v = await speakWithGemini(speechScript(text, gala ? "gala" : undefined), { only: only ?? undefined, ...(gala ? { budgetMs: 100_000 } : {}) });
  const secs = Math.round((Date.now() - t0) / 100) / 10;
  if (!v.pcm) return NextResponse.json({ ok: false, secs, models: TTS_MODELS(), error: v.error });
  const rate = rateOf(v.mime);
  const samples = new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2));
  const cues = pressCues(samples, rate, text);
  return NextResponse.json({ ok: true, secs, model: v.model, mime: v.mime, audioSecs: cues.duration, cues: cues.cues, chars: text.length });
}
