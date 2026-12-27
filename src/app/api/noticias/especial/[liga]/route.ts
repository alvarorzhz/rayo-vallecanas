import { imageResponse } from "@/lib/imagenes/image-cache";
import { drawNewsPoster, newsLayout, type NewsPosterData } from "@/lib/imagenes/news-poster";
import { embed, mainSponsorLogos } from "@/lib/imagenes/poster-sources";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { madridFormat } from "@/lib/comun/dates";
import { pointsText, specialTitle } from "@/lib/noticias/special";
import { findSpecial, loadSpecial } from "@/lib/noticias/special-server";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const dayFmt = madridFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** 5.46.0 · La portada del número especial, para compartir. ?formato=historia para la de 1080 × 1920. */
export async function GET(req: Request, { params }: { params: Promise<{ liga: string }> }) {
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const s = await getSession();
  const ref = s.can("news") && s.can("matches") && !s.off("news") ? await findSpecial((await params).liga, s.profile.role === "superadmin") : null;
  if (!ref) return new Response("No encontrado", { status: 404 });
  const d = await loadSpecial(supabase, ref);
  const title = specialTitle(ref.league);
  const top = d.scorers.top[0], mvp = d.mvps.top[0];
  const summary = [
    `${d.points} ${pointsText(d.points, d.row)}.`,
    top && d.scorers.top[1]?.n !== top.n ? `Máximo goleador, ${top.name}, con ${top.n}.` : null,
    mvp && d.mvps.top[1]?.n !== mvp.n ? `El más votado, ${mvp.name}.` : null,
  ].filter(Boolean).join(" ");
  const [{ crest }, sponsors, photo] = await Promise.all([
    loadAssets(), mainSponsorLogos(supabase),
    // Recortada por abajo: suele ser la foto del equipo, y las cabezas están arriba
    embed(d.hero?.cover_url, ["news-photos"], { max: 0, cover: { ...newsLayout(title, summary, format).photo, top: true } }),
  ]);
  const day = dayFmt.format(new Date());
  const data: NewsPosterData = {
    crest, sponsors, photo, summary, title, logo: null, match: null, url: null,
    kind: "NÚMERO ESPECIAL", kicker: ref.season, date: day.charAt(0).toUpperCase() + day.slice(1), byline: "Redacción",
  };
  return imageResponse(req, `especial-${format}`, data, () => drawNewsPoster(data, format), "private, max-age=60");
}
