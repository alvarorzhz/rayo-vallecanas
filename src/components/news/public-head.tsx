import Link from "next/link";
import { Masthead } from "@/components/news/masthead";
import { StoryLine, StoryThumb } from "@/components/news/story";
import { SearchToggle } from "@/components/search-toggle";
import { KINDS, type NewsKind } from "@/lib/noticias/news";
import type { ArticleCard } from "@/lib/noticias/news-queries";

/** 5.45.0 · La cabecera de La Voz en la web, con sus secciones (solo las que tienen algo) y el buscador. */
export function PublicNewsHead({ items, kind = null, q, front = false }: { items: ArticleCard[]; kind?: NewsKind | null; q?: string; /** Es la portada. */ front?: boolean }) {
  const kinds = KINDS.filter((k) => k.key === kind || items.some((a) => a.kind === k.key));
  return (
    <>
      <Masthead href={front ? undefined : "/noticias"} />
      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 border-b border-[#141210]/20">
          <nav aria-label="Secciones" className="news-tabs flex min-w-0 flex-1 gap-4 overflow-x-auto [scrollbar-width:none]">
            <Link href="/noticias" aria-current={front ? "page" : undefined} className="shrink-0">Portada</Link>
            {kinds.map((k) => <Link key={k.key} href={`/noticias/seccion/${k.key}`} aria-current={kind === k.key ? "page" : undefined} className="shrink-0">{k.plural}</Link>)}
          </nav>
          <SearchToggle action="/noticias/buscar" value={q} label="Buscar en La Voz" placeholder="Buscar noticia, rival, jugador…" clearHref="/noticias" />
        </div>
      )}
    </>
  );
}

/** Una lista de noticias: con foto si la llevan y, si no, solo el titular. */
export function PublicNewsList({ items }: { items: ArticleCard[] }) {
  return (
    <ul className="mt-2 divide-y divide-[#141210]/15">
      {items.map((a) => <li key={a.id}>{a.cover_url ? <StoryThumb a={a} href={`/noticias/${a.id}`} /> : <StoryLine a={a} href={`/noticias/${a.id}`} />}</li>)}
    </ul>
  );
}
