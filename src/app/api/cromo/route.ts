import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { embed, mainSponsorLogos } from "@/lib/imagenes/poster-sources";
import { CROMO_PHOTO, drawCromoPoster, type CromoPosterData } from "@/lib/imagenes/cromo-poster";
import { fetchMyPlayerId } from "@/lib/partidos/match-queries";
import { fetchHonours, fetchLastMvp, fetchRayoNegro, fetchRosterEntry } from "@/lib/plantilla/squad-queries";
import { ribbonText } from "@/lib/plantilla/ribbons";
import { STAT_LABEL, cardStats, lineOf, shirtName } from "@/lib/plantilla/squad";

export const runtime = "nodejs";

/**
 * 5.19.0 · Imagen del cromo de quien la pide, siempre el suyo: cada uno decide si publica su foto.
 * ?formato=historia para la de 1080 × 1920. Sin ficha en la plantilla de esta temporada, 404.
 */
export async function GET(req: Request) {
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const season = seasonOf();
  const id = await fetchMyPlayerId(supabase, auth.claims.sub);
  const entry = id ? await fetchRosterEntry(supabase, season, id) : null;
  if (!id || !entry || entry.status === "left") return new Response("No encontrado", { status: 404 });

  const [{ crest }, sponsors, photo, honours, black, lastMvp] = await Promise.all([
    loadAssets(),
    mainSponsorLogos(supabase),
    embed(entry.player.photo_url, ["player-photos", "avatars"], { max: 0, photo: CROMO_PHOTO }),
    fetchHonours(supabase, season),
    fetchRayoNegro(supabase),
    fetchLastMvp(supabase, season),
  ]);
  const line = lineOf(entry.position);
  const boot = !!honours.boot?.holders.includes(id);
  const ribbon = honours.ribbons.get(id) ?? null;
  const isBlack = black.has(id);
  const data: CromoPosterData = {
    crest, sponsors, season, photo,
    name: shirtName(entry.player), number: entry.number, position: entry.position, goalkeeper: line === "GK",
    stats: cardStats(line).map((k) => ({ label: STAT_LABEL[k].short, value: entry[k] })),
    look: isBlack ? "black" : lastMvp === id && entry.status === "active" ? "form" : "gold",
    medal: boot ? "boot" : ribbon?.step ?? null,
    armband: entry.armband === "captain" ? "C" : entry.armband === "vice" ? "2C" : null,
    honours: [isBlack && "El Rayo Negro", boot && "Bota de oro", ribbon && ribbonText(ribbon).title].filter((x): x is string => !!x).slice(0, 2),
  };
  return imageResponse(req, `cromo-${format}`, data, () => drawCromoPoster(data, format), "private, max-age=60");
}
