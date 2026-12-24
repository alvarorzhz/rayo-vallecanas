import type { Metadata } from "next";
import { NEWS_NAME } from "@/lib/noticias/news";
import { loadPublicList } from "@/lib/noticias/news-public";
import { Masthead } from "@/components/news/masthead";
import { NewsFrontPage, type FrontLeague } from "@/components/news/front";
import { getLeagueTableQuick } from "@/lib/liga/league-table";
import { loadClubSeason } from "@/app/club/club-data";
import { JsonLd } from "@/components/seo/json-ld";
import { CLUB_LD, NEWS_DESCRIPTION, NEWS_SITE_LD } from "@/lib/noticias/seo";

// 4.38.3 · Página pública: se guarda hecha 5 min (cada visita no gasta servidor). Al vender, sortear o
// publicar se renueva al momento (revalidatePath en las acciones).
export const revalidate = 300;
export const metadata: Metadata = {
  // 4.52.0 · « · Rayo Vallecañas» ya lo pone la plantilla del layout (antes salía dos veces)
  title: NEWS_NAME,
  description: NEWS_DESCRIPTION,
  // 4.52.0 · La Voz pública sí sale en Google
  robots: { index: true, follow: true },
  alternates: { canonical: "/noticias" },
  openGraph: {
    type: "website", url: "/noticias", title: `${NEWS_NAME} · Rayo Vallecañas`, description: NEWS_DESCRIPTION,
    siteName: `${NEWS_NAME} · Rayo Vallecañas`, locale: "es_ES", images: [{ url: "/escudo.png", alt: "Escudo del Rayo Vallecañas" }],
  },
  twitter: { card: "summary", title: `${NEWS_NAME} · Rayo Vallecañas`, description: NEWS_DESCRIPTION },
};

/** La clasificación de la portada. Es un añadido: si la web de la liga no contesta, la portada sale sin ella. */
async function publicLeague(): Promise<FrontLeague | null> {
  try {
    const { league } = await loadClubSeason();
    const table = league ? await getLeagueTableQuick(league.competition, 4_000) : null;
    return table && league ? { rows: table.rows, us: league.team } : null;
  } catch (e) {
    // Con la web cerrada, a mantenimiento ya lleva el layout
    console.error("La Voz: portada sin clasificación:", e instanceof Error ? e.message : e);
    return null;
  }
}

export default async function PublicNewsFront() {
  const [items, league] = await Promise.all([loadPublicList(30), publicLeague()]);
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] pb-8 sm:mx-0 sm:mt-0 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <JsonLd data={[CLUB_LD, NEWS_SITE_LD]} />
      <Masthead />
      {!items.length ? (
        <p className="news-head py-16 text-center text-2xl font-black">Muy pronto, las primeras noticias.</p>
      ) : (
        <NewsFrontPage items={items} base="/noticias" league={league} leagueHref="/club/clasificacion" />
      )}
    </div>
  );
}
