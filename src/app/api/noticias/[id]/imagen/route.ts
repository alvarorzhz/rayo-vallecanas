import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { embed, mainSponsorLogos, rivalCrest } from "@/lib/imagenes/poster-sources";
import { drawNewsPoster, newsLayout, type NewsPosterData } from "@/lib/imagenes/news-poster";
import { drawQuotePoster, quoteLayout, type QuotePosterData } from "@/lib/imagenes/quote-image";
import { KIND_LABEL, teaser } from "@/lib/noticias/news";
import { quotesOf, who } from "@/lib/noticias/news-layout";
import { zoneBy } from "@/lib/noticias/mixed-zone";
import { fetchZones } from "@/lib/noticias/mixed-zone-server";
import { fetchArticle, fetchSpeakers } from "@/lib/noticias/news-queries";
import { CLUB_NAME, rivalColor, rivalShort } from "@/lib/partidos/matches";
import { madridFormat } from "@/lib/comun/dates";
import { SITE_URL } from "@/lib/comun/site";

export const runtime = "nodejs";

const dayFmt = madridFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** 5.19.0 · Portada de una noticia publicada de La Voz, para compartir. ?formato=historia para la de 1080 × 1920. ?cita=0: esa cita (5.41.0). ?zona=id: esa frase de la zona mixta (5.42.0). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });
  const a = await fetchArticle(supabase, id);
  if (!a || a.status !== "published" || !a.published_at) return new Response("No encontrado", { status: 404 });

  const publicUrl = a.is_public && a.public_slug ? `${SITE_URL.replace(/^https?:\/\//, "")}/noticias` : null;
  const cita = new URL(req.url).searchParams.get("cita");
  const zona = new URL(req.url).searchParams.get("zona");
  if (cita !== null || zona !== null) {
    const said = zona !== null && a.kind === "cronica" && a.match_id ? (await fetchZones(supabase, [a.match_id])).get(a.match_id)?.find((z) => z.id === zona) : undefined;
    const q = zona !== null ? said && { text: said.answer, by: zoneBy(said), photo: null }
      : /^\d{1,3}$/.test(cita!) ? quotesOf(a.body)[Number(cita)] : undefined;
    if (!q) return new Response("No encontrado", { status: 404 });
    // La foto que va con la frase, la cara de quien habla o la portada de la noticia
    const face = q.photo ? null : said ? said.photo : q.by ? (await fetchSpeakers(supabase, [a.body]))[who(q.by)]?.photo ?? null : a.kind === "entrevista" ? a.player?.photo_url ?? null : null;
    const [{ crest }, sponsors, photo] = await Promise.all([
      loadAssets(),
      mainSponsorLogos(supabase),
      embed(q.photo ?? face ?? a.cover_url, ["news-photos", "player-photos", "avatars"], { max: 0, cover: { ...quoteLayout(q.text, format).photo, top: !!face } }),
    ]);
    const data: QuotePosterData = { text: q.text, by: q.by, photo, crest, sponsors, url: publicUrl };
    return imageResponse(req, `cita-${format}`, data, () => drawQuotePoster(data, format), "private, max-age=60");
  }

  const summary = teaser(a, format === "story" ? 220 : 150) || null;
  const { photo: box } = newsLayout(a.title, summary, format);
  const m = a.kind === "cronica" || a.kind === "previa" ? a.match : null;
  const face = !a.cover_url && a.kind === "entrevista" ? a.player?.photo_url : null;
  const promo = !a.cover_url && a.kind === "promocion";
  const [{ crest }, sponsors, photo, them, logo] = await Promise.all([
    loadAssets(),
    // Una promoción ya habla de un patrocinador: no se mezcla con los logos de los demás
    a.kind === "promocion" ? [] : mainSponsorLogos(supabase),
    embed(a.cover_url ?? face, ["news-photos", "player-photos", "avatars"], { max: 0, cover: { ...box, top: !!face } }),
    m ? rivalCrest(m.rival.crest_url, 220) : null,
    promo ? embed(a.sponsor?.logo_url, ["sponsor-logos"], { max: 300 }) : null,
  ]);
  const us = { name: CLUB_NAME, short: "RVA", color: "#D20D17", crest };
  const rival = m && { name: m.rival.name, short: rivalShort(m.rival), color: rivalColor(m.rival), crest: them };
  const played = m?.status === "played" && m.goals_for != null && m.goals_against != null;
  const day = dayFmt.format(new Date(a.published_at));
  const data: NewsPosterData = {
    crest, sponsors, photo, logo, summary,
    kind: (a.kind === "comunicado" ? "Comunicado" : KIND_LABEL[a.kind]).toUpperCase(),
    kicker: a.kicker?.trim() || null,
    title: a.title,
    date: day.charAt(0).toUpperCase() + day.slice(1),
    byline: a.byline,
    match: m && rival ? {
      home: m.is_home ? us : rival, away: m.is_home ? rival : us,
      score: played ? (m.is_home ? `${m.goals_for}-${m.goals_against}` : `${m.goals_against}-${m.goals_for}`) : null,
    } : null,
    url: publicUrl,
  };
  return imageResponse(req, `noticia-${format}`, data, () => drawNewsPoster(data, format), "private, max-age=60");
}
