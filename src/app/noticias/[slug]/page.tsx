import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { NEWS_NAME, teaser } from "@/lib/noticias/news";
import { PUBLIC_MAX, loadPublicArticle, loadPublicList } from "@/lib/noticias/news-public";
import { AfterMatch } from "@/components/news/after-match";
import { fetchPublicZones } from "@/lib/noticias/mixed-zone-server";
import { isExpired } from "@/lib/noticias/voice-box";
import { ZoneBox } from "@/components/news/zone-box";
import { loadPublicTeam } from "../front-data";
import { ArticleView } from "@/components/news/article-view";
import { ShareButton } from "@/components/news/share-button";
import { JsonLd } from "@/components/seo/json-ld";
import { articleLd } from "@/lib/noticias/seo";

// 4.38.3 · Página pública: se guarda hecha 5 min (cada visita no gasta servidor). Al vender, sortear o
// publicar se renueva al momento (revalidatePath en las acciones).
export const revalidate = 300;
/** Ninguna se hace al construir: cada una se hace la primera vez que alguien la abre y luego se guarda. */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await loadPublicArticle((await params).slug);
  if (!p) return { title: "Noticia no encontrada", robots: { index: false } };
  const description = teaser(p.card, 200);
  return {
    title: `${p.card.title} · ${NEWS_NAME}`,
    description,
    // 4.52.0 · Las noticias públicas sí salen en Google, con su dirección única
    robots: { index: true, follow: true },
    alternates: { canonical: `/noticias/${p.card.id}` },
    openGraph: { type: "article", url: `/noticias/${p.card.id}`, title: p.card.title, description, siteName: `${NEWS_NAME} · Rayo Vallecañas`, publishedTime: p.card.published_at ?? undefined, locale: "es_ES" },
    twitter: { card: "summary_large_image", title: p.card.title, description },
  };
}

export default async function PublicArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, list] = await Promise.all([loadPublicArticle(slug), loadPublicList(4)]);
  if (!p) notFound();
  // La crónica del último partido acaba con la tabla y lo que viene
  const [team, zones] = p.card.kind === "cronica" ? await Promise.all([loadPublicTeam(), fetchPublicZones([slug])]) : [null, null];
  const report = isExpired(p.card) ? (await loadPublicList(PUBLIC_MAX)).find((x) => x.kind === "cronica" && x.match?.id === p.card.match!.id) : undefined;
  const zone = zones?.get(slug) ?? [];
  const isLast = !!team?.last && !!p.card.match && team.last.match_date === p.card.match.match_date && team.last.rival.name === p.card.match.rival.name;
  return (
    <>
    <JsonLd data={articleLd(p.card)} />
    <ArticleView a={p.card} sheet={p.sheet} player={p.player} others={list.filter((x) => x.id !== p.card.id).slice(0, 3)}
      home="/noticias" hrefOf={(x) => `/noticias/${x.id}`} sheetLink={false}
      sequel={report ? { href: `/noticias/${report.id}`, label: "Leer la crónica" } : { href: "/club/partidos", label: "Ver los resultados" }}
      zone={zone.length ? <ZoneBox zone={zone} /> : undefined}
      after={isLast ? <AfterMatch league={team!.league} fixture={team!.fixture} leagueHref="/club/clasificacion" /> : undefined}
      actions={<ShareButton title={p.card.title} />} share={<ShareButton title={p.card.title} />} />
    </>
  );
}
