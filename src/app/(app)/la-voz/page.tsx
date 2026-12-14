import Link from "next/link";
import type { Metadata } from "next";
import { PenLine, Sparkles } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { KINDS, NEWS_NAME, kindOf } from "@/lib/noticias/news";
import { countPublished, fetchDrafts, fetchNewsStrip, fetchPendingChronicle, fetchPublished } from "@/lib/noticias/news-queries";
import { Masthead, editionStamp } from "@/components/news/masthead";
import { NewsStripBar } from "@/components/news/strip";
import { Rotativa } from "@/components/news/rotativa";
import { LeadStory, StoryCard, StoryLine, StoryThumb, kickerOf, newsDate } from "@/components/news/story";
import { matchesWords, searchWords } from "@/lib/comun/search";
import { SearchResultLine, SearchToggle } from "@/components/search-toggle";

export const metadata: Metadata = { title: NEWS_NAME };

export default async function NewsFront({ searchParams }: { searchParams: Promise<{ tipo?: string; eliminada?: string; q?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm("news");
  const supabase = await createClient();
  const kind = kindOf(sp.tipo);
  const writer = s.can("news", "create") || s.can("news", "update");
  // 4.70.0 · Buscador de la hemeroteca: titular, antetítulo, entradilla, texto, firma, rival y entrevistado
  const q = (sp.q ?? "").trim().slice(0, 60);
  const words = searchWords(q);
  const [items, total, drafts, pending, strip, newest, archive] = await Promise.all([
    fetchPublished(supabase, { kind, limit: 40 }),
    countPublished(supabase),
    writer ? fetchDrafts(supabase) : Promise.resolve([]),
    writer && s.can("news", "create") ? fetchPendingChronicle(supabase) : Promise.resolve(null),
    // 4.7.0: los tres datos del equipo bajo la cabecera (solo quien ve Partidos)
    s.can("matches") ? fetchNewsStrip(supabase) : Promise.resolve(null),
    // El sello de la edición va por la última pieza publicada, sea de la sección que sea
    kind ? fetchPublished(supabase, { limit: 1 }) : Promise.resolve(null),
    words.length ? fetchPublished(supabase, { kind, limit: 500 }) : Promise.resolve(null),
  ]);
  const found = archive?.filter((a) => matchesWords(words, a.title, a.kicker, a.summary, a.body, a.byline, a.match?.rival.name, a.player?.nickname)) ?? null;
  const clear = kind ? `/la-voz?tipo=${kind}` : "/la-voz";
  const [lead, ...rest] = items;
  const cards = rest.slice(0, 4);
  const lines = rest.slice(4);
  const stamp = editionStamp((newest ?? items)[0]?.published_at);

  return (
    <Rotativa frameClassName="-mx-4 -mt-5 sm:mt-0 sm:px-4" className="paper px-4 pb-8 pt-5 sm:rounded-sm sm:px-8 sm:pt-6 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)] lg:px-10">
      <Masthead count={total} stamp={stamp} />
      {strip && <NewsStripBar strip={strip} />}

      {/* Secciones del periódico */}
      <div className={`${strip ? "" : "news-rule-thin "}mt-3 flex flex-wrap items-center gap-2 pb-1 pt-2`}>
      <nav aria-label="Secciones" className="flex min-w-0 flex-1 gap-1 overflow-x-auto text-[13px] font-bold [scrollbar-width:none]">
        <Link href="/la-voz" className={`shrink-0 rounded-full px-3 py-1 ${!kind ? "bg-[#141210] text-white" : "hover:bg-black/5"}`}>Portada</Link>
        {KINDS.map((k) => (
          <Link key={k.key} href={`/la-voz?tipo=${k.key}`} className={`shrink-0 rounded-full px-3 py-1 ${kind === k.key ? "bg-[#141210] text-white" : "hover:bg-black/5"}`}>{k.plural}</Link>
        ))}
      </nav>
      <SearchToggle action="/la-voz" value={q} label="Buscar en La Voz" placeholder="Buscar noticia, rival, jugador…" hidden={{ tipo: kind }} clearHref={clear} />
      </div>

      {sp.eliminada && <p className="mt-3 rounded-lg bg-black/5 px-3 py-2 text-sm font-medium">Pieza eliminada.</p>}

      {/* La redacción: escribir y borradores */}
      {writer && (
        <section aria-label="Redacción" className="mt-4 rounded-sm border border-dashed border-[#141210]/30 bg-white/50 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="news-kicker mr-auto text-xs">Redacción</p>
            {pending && (
              <Link href={`/la-voz/nueva?tipo=cronica&partido=${pending.id}`} className="btn-dark !py-2 text-sm">
                <Sparkles size={16} /> Crónica vs {pending.rival}
              </Link>
            )}
            {s.can("news", "create") && <Link href="/la-voz/nueva" className="btn-primary !py-2 text-sm"><PenLine size={16} /> Escribir</Link>}
          </div>
          {drafts.length > 0 && (
            <ul className="mt-2 divide-y divide-[#141210]/10">
              {drafts.map((d) => (
                <li key={d.id}>
                  <Link href={`/la-voz/${d.id}/editar`} className="flex items-baseline gap-2 py-2 hover:text-rojo">
                    <span className="badge shrink-0 bg-amber-100 text-amber-800">Borrador</span>
                    <span className="news-head min-w-0 flex-1 truncate font-bold">{d.title}</span>
                    <span className="news-meta shrink-0">{kickerOf(d)} · {newsDate(d.updated_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {found ? (
        <section aria-label="Resultados de la búsqueda" className="mt-4">
          <SearchResultLine clearHref={clear}>{found.length === 1 ? "1 pieza" : `${found.length} piezas`} con «{q}»</SearchResultLine>
          {found.length ? (
            <div className="divide-y divide-[#141210]/10">{found.map((a) => <StoryThumb key={a.id} a={a} />)}</div>
          ) : (
            <p className="news-body py-10 text-center text-[#141210]/70">Nada en la hemeroteca con esas palabras.</p>
          )}
        </section>
      ) : !lead ? (
        <div className="py-16 text-center">
          <p className="news-head text-2xl font-black">{kind ? "Todavía no hay piezas de esta sección." : "La rotativa está a punto de arrancar."}</p>
          <p className="news-body mt-2 text-[#141210]/70">{writer ? "Escribe la primera pieza y saldrá aquí, en portada." : "Muy pronto, las crónicas de cada partido."}</p>
        </div>
      ) : (
        <>
          <div className="news-rule mt-5 pt-5"><LeadStory a={lead} /></div>
          {cards.length > 0 && (
            <div className="news-rule mt-6 grid gap-6 pt-5 sm:grid-cols-2 lg:grid-cols-4 news-cols">
              {cards.map((a) => <StoryCard key={a.id} a={a} />)}
            </div>
          )}
          {lines.length > 0 && (
            <section aria-label="Más noticias" className="news-rule mt-6 pt-3">
              <p className="news-kicker text-xs">Hemeroteca</p>
              <div className="grid divide-y divide-[#141210]/10 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-3">
                {lines.map((a) => <StoryLine key={a.id} a={a} />)}
              </div>
            </section>
          )}
        </>
      )}
    </Rotativa>
  );
}
