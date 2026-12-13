import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { mainSponsorLogos } from "@/lib/imagenes/poster-sources";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { drawSummaryPoster, drawWrappedCard, summaryPosterData } from "@/lib/imagenes/summary-poster";
import { loadWrapped } from "@/lib/temporada/wrapped-server";
import { SLIDE_KEYS, type SlideKey } from "@/lib/temporada/wrapped";

export const runtime = "nodejs";

/**
 * Imagen de una historia del Rayo Wrapped (4.23.0). La del título es el póster del resumen,
 * con el cromo. ?formato=historia para la de 1080 × 1920.
 */
export async function GET(req: Request, { params }: { params: Promise<{ jugador: string; alcance: string; historia: string }> }) {
  const { jugador, alcance, historia } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  if (!/^[0-9a-f-]{36}$/.test(jugador) || !SLIDE_KEYS.includes(historia as SlideKey)) return new Response("No encontrado", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });

  const [w, { crest }, sponsors] = await Promise.all([loadWrapped(supabase, jugador, alcance, auth.claims.sub), loadAssets(), mainSponsorLogos(supabase)]);
  const slide = w?.slides.find((s) => s.key === historia);
  if (!w || !slide) return new Response("No encontrado", { status: 404 });
  // 4.38.3 · Con los mismos datos no se vuelve a dibujar; el móvil pregunta siempre si ha cambiado (ver lib/imagenes/image-cache.ts)
  if (slide.key === "titulo") {
    const data = await summaryPosterData(w, crest, sponsors);
    return imageResponse(req, `resumen-${format}`, data, () => drawSummaryPoster(data, format), "private, no-cache");
  }
  const card = { crest, scope: w.scopeLabel.toUpperCase(), player: w.name, slide, sponsors };
  return imageResponse(req, `historia-${format}`, card, () => drawWrappedCard(card, format), "private, no-cache");
}
