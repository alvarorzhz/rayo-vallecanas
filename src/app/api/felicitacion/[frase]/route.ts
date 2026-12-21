import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { embed } from "@/lib/imagenes/poster-sources";
import { drawNavidadPoster, type NavidadPosterData } from "@/lib/imagenes/navidad-poster";
import { frasesNavidad, navidadDe } from "@/lib/fiestas/felicitacion";
import { fetchMyPlayerId } from "@/lib/partidos/match-queries";
import { fetchRosterEntry } from "@/lib/plantilla/squad-queries";
import { lineOf, shirtName } from "@/lib/plantilla/squad";

export const runtime = "nodejs";

/**
 * 5.9.0 · Imagen de la felicitación de Navidad de quien la pide (siempre la suya), con la frase número `frase`.
 * ?formato=historia para la de 1080 × 1920. Fuera del 24 y el 25 de diciembre, 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ frase: string }> }) {
  const n = (await params).frase;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const no = () => new Response("No encontrado", { status: 404 });
  const year = navidadDe(new Date(), (await cookies()).get("rv-fiesta")?.value);
  if (!year || !/^\d{1,2}$/.test(n)) return no();
  const id = await fetchMyPlayerId(supabase, auth.claims.sub);
  const entry = id ? await fetchRosterEntry(supabase, seasonOf(), id) : null;
  if (!entry || entry.status === "left") return no();
  const line = lineOf(entry.position);
  const frase = frasesNavidad(line, year)[Number(n)];
  if (!frase) return no();

  const [{ crest }, photo] = await Promise.all([loadAssets(), embed(entry.player.photo_url, ["player-photos", "avatars"], { max: 0, photo: { w: 414, h: 428 } })]);
  const data: NavidadPosterData = {
    crest, year, frase,
    card: { name: shirtName(entry.player), number: entry.number, position: entry.position, goalkeeper: line === "GK", photo, goals: entry.goals, assists: entry.assists },
  };
  return imageResponse(req, `navidad-${format}`, data, () => drawNavidadPoster(data, format), "private, max-age=60");
}
