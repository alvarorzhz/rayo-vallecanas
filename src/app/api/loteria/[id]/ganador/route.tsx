import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { mainSponsorLogos, posterDay } from "@/lib/imagenes/poster-sources";
import { drawRafflePoster } from "@/lib/imagenes/raffle-poster";
import { padNumber, type RaffleDraw } from "@/lib/loteria/winner";
import { euros } from "@/lib/comun/format";
import { siteUrl } from "@/lib/loteria/receipt";
import { madridDay } from "@/lib/comun/dates";

export const runtime = "nodejs";

/**
 * 4.51.0 · Imagen del número ganador de una rifa sorteada, para compartir (cualquiera del equipo).
 * ?formato=historia para la de 1080 × 1920.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });

  const { data: rows } = await supabase.rpc("raffle_draws", { p_campaign_id: id });
  const r = ((rows ?? []) as RaffleDraw[])[0];
  if (!r) return new Response("No encontrado", { status: 404 });

  const [{ crest }, sponsors] = await Promise.all([loadAssets(), mainSponsorLogos(supabase)]);
  const data = {
    crest,
    sponsors,
    day: posterDay(madridDay(new Date(r.drawn_at))),
    name: r.name,
    number: padNumber(r.winning_number, r.total),
    prize: r.prize,
    sold: r.sold,
    soldCount: r.sold_count,
    raised: r.raised_cents > 0 ? euros(r.raised_cents) : null,
    url: r.public_slug ? `${siteUrl().replace(/^https?:\/\//, "")}/rifa/${r.public_slug}` : null,
  };
  return imageResponse(req, `rifa-${format}`, data, () => drawRafflePoster(data, format), "private, max-age=60");
}
