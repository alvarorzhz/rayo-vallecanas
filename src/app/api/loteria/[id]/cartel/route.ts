import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { mainSponsorLogos, posterDay } from "@/lib/imagenes/poster-sources";
import { drawRaffleSalePoster, type RaffleSalePosterData } from "@/lib/imagenes/raffle-sale-poster";
import { publicRaffleUrl } from "@/lib/loteria/public";
import type { Campaign } from "@/lib/loteria/types";
import { euros } from "@/lib/comun/format";
import { madridFormat } from "@/lib/comun/dates";

export const runtime = "nodejs";

const drawDay = madridFormat({ day: "numeric", month: "long" });

/** 5.19.0 · Cartel de una rifa a la venta, para compartir. ?formato=historia para la de 1080 × 1920. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const { data: c } = await supabase.from("lottery_campaigns").select("*").eq("id", id).maybeSingle<Campaign>();
  if (!c || c.kind !== "raffle" || c.status !== "active" || c.archived_at) return new Response("No encontrado", { status: 404 });

  const [{ crest }, sponsors] = await Promise.all([loadAssets(), mainSponsorLogos(supabase)]);
  const data: RaffleSalePosterData = {
    crest, sponsors,
    name: c.name,
    prize: c.prize_text?.trim() || null,
    price: euros(c.price_cents).replace(",00", ""),
    draw: c.draw_date ? drawDay.format(new Date(`${c.draw_date}T12:00:00Z`)) : null,
    drawLong: c.draw_date ? posterDay(c.draw_date) : null,
    total: c.total_shares,
    purpose: c.public_purpose?.trim() || null,
    url: c.public_enabled && c.public_slug ? publicRaffleUrl(c.public_slug) : null,
  };
  return imageResponse(req, `cartel-rifa-${format}`, data, () => drawRaffleSalePoster(data, format), "private, max-age=60");
}
