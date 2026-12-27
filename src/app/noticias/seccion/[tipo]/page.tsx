import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicNewsHead, PublicNewsList } from "@/components/news/public-head";
import { KINDS, NEWS_NAME } from "@/lib/noticias/news";
import { PUBLIC_MAX, loadPublicList } from "@/lib/noticias/news-public";

// Como la portada: se guarda hecha 5 min y se renueva al publicar
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ tipo: string }> };
const section = async (params: Props["params"]) => {
  const { tipo } = await params;
  return KINDS.find((k) => k.key === tipo);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const k = await section(params);
  // Es una lista de noticias que ya tienen su página: Google sigue los enlaces, pero no la guarda
  return { title: k ? `${k.plural} · ${NEWS_NAME}` : NEWS_NAME, robots: { index: false, follow: true } };
}

/** 5.45.0 · Una sección de La Voz en la web: todas las crónicas, todas las entrevistas… */
export default async function PublicSection({ params }: Props) {
  const k = await section(params);
  if (!k) notFound();
  const all = await loadPublicList(PUBLIC_MAX);
  const items = all.filter((a) => a.kind === k.key);
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] pb-8 sm:mx-0 sm:mt-0 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <PublicNewsHead items={all} kind={k.key} />
      <h1 className="news-head mt-6 text-[2.4rem] leading-none sm:text-5xl">{k.plural}</h1>
      {items.length ? <PublicNewsList items={items} /> : <p className="news-body py-10 text-[#141210]/70">Todavía no hay noticias en esta sección.</p>}
    </div>
  );
}
