import type { Metadata } from "next";
import { NEWS_NAME } from "@/lib/noticias/news";
import { loadPublicList } from "@/lib/noticias/news-public";
import { Masthead } from "@/components/news/masthead";
import { LeadStory, StoryCard, StoryLine } from "@/components/news/story";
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

export default async function PublicNewsFront() {
  const items = await loadPublicList(30);
  const [lead, ...rest] = items;
  const href = (slug: string) => `/noticias/${slug}`;
  return (
    <div className="paper -mx-4 -mt-5 px-4 pb-8 pt-5 sm:mx-0 sm:mt-0 sm:rounded-sm sm:px-8 sm:pt-6 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)] lg:px-10">
      <JsonLd data={[CLUB_LD, NEWS_SITE_LD]} />
      <Masthead />
      {!lead ? (
        <p className="news-head py-16 text-center text-2xl font-black">Muy pronto, las primeras noticias.</p>
      ) : (
        <>
          <div className="news-rule mt-5 pt-5"><LeadStory a={lead} href={href(lead.id)} /></div>
          {rest.length > 0 && (
            <div className="news-rule mt-6 grid gap-6 pt-5 sm:grid-cols-2 lg:grid-cols-4 news-cols">
              {rest.slice(0, 4).map((a) => <StoryCard key={a.id} a={a} href={href(a.id)} />)}
            </div>
          )}
          {rest.length > 4 && (
            <section aria-label="Hemeroteca" className="news-rule mt-6 pt-3">
              <p className="news-kicker text-xs">Hemeroteca</p>
              <div className="grid divide-y divide-[#141210]/10 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-3">
                {rest.slice(4).map((a) => <StoryLine key={a.id} a={a} href={href(a.id)} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
