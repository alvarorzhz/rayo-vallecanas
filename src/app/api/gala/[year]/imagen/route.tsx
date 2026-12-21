import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { embed, mainSponsorLogos } from "@/lib/imagenes/poster-sources";
import { drawGalaPoster, type GalaPosterData } from "@/lib/imagenes/gala-poster";
import { lineOf } from "@/lib/plantilla/squad";
import { galaStage, joinNames } from "@/lib/temporada/rayos-oro";
import { fetchEdition, fetchGalaShow } from "@/lib/temporada/rayos-oro-server";

export const runtime = "nodejs";

/** 5.4.0 · Imagen del palmarés de la gala, para compartir. ?formato=historia para la de 1080 × 1920. Antes de la gala, 404. */
export async function GET(req: Request, { params }: { params: Promise<{ year: string }> }) {
  const year = Number((await params).year);
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const e = Number.isInteger(year) ? await fetchEdition(supabase, year) : null;
  if (!e || galaStage(e) !== "open") return new Response("No encontrado", { status: 404 });

  const [{ crest }, sponsors, g] = await Promise.all([loadAssets(), mainSponsorLogos(supabase), fetchGalaShow(supabase, e, auth.claims.sub)]);
  if (!g.awards.length) return new Response("No encontrado", { status: 404 });
  const winners = (key: string) => (g.awards.find((a) => a.key === key)?.nominees ?? []).filter((n) => n.winner);
  const names = (key: string) => joinNames([...new Set(winners(key).map((n) => n.name))]);
  const best = winners("rayo_oro");
  const entry = best.length === 1 ? best[0].entry : null;
  const data: GalaPosterData = {
    crest, sponsors, year: e.year,
    star: entry ? {
      name: best[0].name, number: entry.number, position: entry.position, goalkeeper: lineOf(entry.position) === "GK",
      photo: await embed(entry.player.photo_url, ["player-photos", "avatars"], { max: 0, photo: { w: 311, h: 321 } }), goals: entry.goals, assists: entry.assists,
    } : null,
    starNames: best.length ? names("rayo_oro") : null,
    rows: g.awards.filter((a) => a.key !== "rayo_oro").map((a) => ({ label: a.label, names: names(a.key) })),
    numbers: g.numbers.map((n) => ({ label: n.app ? n.label : `${n.label} · ${n.value}`, names: n.names })),
    mentions: g.mentions.map((m) => m.name),
  };
  return imageResponse(req, `gala-${format}`, data, () => drawGalaPoster(data, format), "private, max-age=60");
}
