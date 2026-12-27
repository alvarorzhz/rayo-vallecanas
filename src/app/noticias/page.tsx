import type { Metadata } from "next";
import { NEWS_NAME } from "@/lib/noticias/news";
import { PUBLIC_MAX, loadPublicArticle, loadPublicList } from "@/lib/noticias/news-public";
import { PublicNewsHead } from "@/components/news/public-head";
import { NewsFrontPage } from "@/components/news/front";
import { fetchPublicZones } from "@/lib/noticias/mixed-zone-server";
import { loadPublicTeam } from "./front-data";
import { frontNumber, quoteItems } from "@/lib/noticias/news-layout";
import { splitExpired } from "@/lib/noticias/voice-box";
import { rivalRow } from "@/lib/liga/standings";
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
  const [all, { league, fixture }] = await Promise.all([loadPublicList(PUBLIC_MAX), loadPublicTeam()]);
  // Lo más antiguo está en las secciones
  const list = all.slice(0, 30);
  const over = splitExpired(list).result;
  // La lista llega sin el texto: hace falta el de las tres primeras (si no llevan entradilla, se enseña su principio)
  // y el de las piezas de las que puede salir la frase de la portada
  const quotable = quoteItems(list);
  const withBody = [...new Set([...list.slice(0, 3), ...quotable, ...(over ? [over] : [])])];
  const [full, zones] = await Promise.all([
    Promise.all(withBody.map((a) => loadPublicArticle(a.id))),
    fetchPublicZones(quotable.filter((a) => a.kind === "cronica").map((a) => a.id)),
  ]);
  const bodies = new Map(withBody.map((a, i) => [a.id, full[i]?.card.body]));
  const items = list.map((a) => ({ ...a, body: bodies.get(a.id) ?? a.body }));
  const m = over?.match;
  const sheet = over ? full[withBody.indexOf(over)]?.sheet?.facts : null;
  const result = m ? {
    goals: [...(sheet?.scorers ?? []).flatMap((x) => Array.from({ length: x.goals }, () => ({ name: x.name, own: false }))), ...Array.from({ length: sheet?.ownGoals ?? 0 }, () => ({ name: null, own: true }))],
    leader: m.competition === "league" && !!league && rivalRow(league.rows, { ...m.rival, ext_id: null })?.pos === 1,
    href: "/club/partidos",
  } : null;
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] pb-8 sm:mx-0 sm:mt-0 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <JsonLd data={[CLUB_LD, NEWS_SITE_LD]} />
      <PublicNewsHead items={all} front />
      {!items.length ? (
        <p className="news-head py-16 text-center text-2xl font-black">Muy pronto, las primeras noticias.</p>
      ) : (
        <NewsFrontPage items={items} base="/noticias" league={league} leagueHref="/club/clasificacion" extras={{ number: frontNumber([], league), fixture, zones, result }} />
      )}
    </div>
  );
}
