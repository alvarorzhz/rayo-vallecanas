import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicNewsHead, PublicNewsList } from "@/components/news/public-head";
import { SearchResultLine } from "@/components/search-toggle";
import { matchesWords, searchWords } from "@/lib/comun/search";
import { NEWS_NAME } from "@/lib/noticias/news";
import { PUBLIC_MAX, loadPublicBodies, loadPublicList } from "@/lib/noticias/news-public";

export const metadata: Metadata = { title: `Buscar · ${NEWS_NAME}`, robots: { index: false, follow: true } };

/** 5.45.0 · El buscador de La Voz en la web: titular, entradilla, texto, firma, rival y entrevistado de lo público. */
export default async function PublicSearch({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q: raw } = await searchParams;
  const q = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 60);
  const words = searchWords(q);
  if (!words.length) redirect("/noticias");
  const [items, bodies] = await Promise.all([loadPublicList(PUBLIC_MAX), loadPublicBodies()]);
  const found = items.filter((a) => matchesWords(words, a.title, a.kicker, a.summary, bodies.get(a.id), a.byline, a.match?.rival.name, a.player?.nickname));
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] pb-8 sm:mx-0 sm:mt-0 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <PublicNewsHead items={items} q={q} />
      <h1 className="sr-only">Buscar en La Voz del Rayo</h1>
      <div className="mt-5">
        <SearchResultLine clearHref="/noticias">{found.length === 1 ? "1 noticia" : `${found.length} noticias`} con «{q}»</SearchResultLine>
      </div>
      {found.length ? <PublicNewsList items={found} /> : <p className="news-body py-10 text-center text-[#141210]/70">No hay ninguna noticia con esas palabras. Prueba con el rival o con la jornada.</p>}
    </div>
  );
}
