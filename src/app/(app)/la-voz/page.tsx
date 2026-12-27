import Link from "next/link";
import type { Metadata } from "next";
import { Mic, Newspaper, PenLine, Sparkles } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { KINDS, NEWS_NAME, kindOf } from "@/lib/noticias/news";
import { countPublished, fetchDrafts, fetchNewsStrip, fetchPendingChronicle, fetchPublished, fetchRecentGoals } from "@/lib/noticias/news-queries";
import { Masthead, editionStamp } from "@/components/news/masthead";
import { NewsStripBar } from "@/components/news/strip";
import { Rotativa } from "@/components/news/rotativa";
import { fetchLatestZone, fetchZones } from "@/lib/noticias/mixed-zone-server";
import { frontNumber, quoteItems } from "@/lib/noticias/news-layout";
import { splitExpired } from "@/lib/noticias/voice-box";
import { fetchGoalNames } from "@/lib/noticias/voice-box-server";
import { rivalRow } from "@/lib/liga/standings";
import { fetchSpecials } from "@/lib/noticias/special-server";
import { PastSpecials, SpecialBanner } from "@/components/news/special";
import { NewsFrontPage } from "@/components/news/front";
import { StoryThumb, kickerOf, newsDate } from "@/components/news/story";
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
  const [items, total, drafts, pending, strip, newest, archive, goals, zoneNow, specials] = await Promise.all([
    fetchPublished(supabase, { kind, limit: 40 }),
    countPublished(supabase),
    writer ? fetchDrafts(supabase) : Promise.resolve([]),
    writer && s.can("news", "create") ? fetchPendingChronicle(supabase) : Promise.resolve(null),
    // 4.7.0: los tres datos del equipo bajo la cabecera (solo quien ve Partidos)
    s.can("matches") ? fetchNewsStrip(supabase) : Promise.resolve(null),
    // El sello de la edición va por la última pieza publicada, sea de la sección que sea
    kind ? fetchPublished(supabase, { limit: 1 }) : Promise.resolve(null),
    words.length ? fetchPublished(supabase, { kind, limit: 500 }) : Promise.resolve(null),
    // 5.41.0 · El número de la portada: quién lleva la racha de goles
    !kind && !words.length && s.can("matches") ? fetchRecentGoals(supabase) : Promise.resolve([]),
    writer ? fetchLatestZone(supabase) : Promise.resolve(null),
    // 5.46.0 · Los números especiales de cada liga acabada
    !kind && !words.length && s.can("matches") ? fetchSpecials() : Promise.resolve([]),
  ]);
  // 5.42.0 · La frase de la portada, mejor de la zona mixta: hace falta saber de qué partidos son las primeras crónicas
  const reports = !kind && !words.length ? quoteItems(items).filter((a) => a.kind === "cronica" && a.match_id) : [];
  // 5.45.0 · Si el último partido ya se ha jugado y no hay crónica, la portada abre con el resultado
  const over = !kind && !words.length ? splitExpired(items).result?.match ?? null : null;
  const [said, scored] = await Promise.all([
    fetchZones(supabase, reports.map((a) => a.match_id)),
    over && s.can("matches") ? fetchGoalNames(supabase, over.id) : Promise.resolve([]),
  ]);
  const result = over && s.can("matches")
    ? { goals: scored, leader: over.competition === "league" && !!strip?.table && rivalRow(strip.table.rows, { ...over.rival, ext_id: null })?.pos === 1, href: `/partidos/${over.id}` }
    : null;
  const zones = new Map(reports.map((a) => [a.id, said.get(a.match_id!) ?? []]));
  const found = archive?.filter((a) => matchesWords(words, a.title, a.kicker, a.summary, a.body, a.byline, a.match?.rival.name, a.player?.nickname)) ?? null;
  const special = specials.find((x) => x.front);
  const rehearsal = s.profile.role === "superadmin" ? specials.find((x) => x.preview) : undefined;
  const clear = kind ? `/la-voz?tipo=${kind}` : "/la-voz";
  const stamp = editionStamp((newest ?? items)[0]?.published_at);

  return (
    <Rotativa frameClassName="-mx-4 -mt-5 sm:mt-0 sm:px-4" className="paper px-[var(--paper-x)] pb-8 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <Masthead count={total} stamp={stamp} />
      {strip && <NewsStripBar strip={strip} />}

      {/* Secciones del periódico */}
      <div className="flex flex-wrap items-center gap-x-3 border-b border-[#141210]/20">
      <nav aria-label="Secciones" className="news-tabs flex min-w-0 flex-1 gap-4 overflow-x-auto [scrollbar-width:none]">
        <Link href="/la-voz" aria-current={!kind ? "page" : undefined} className="shrink-0">Portada</Link>
        {KINDS.map((k) => (
          <Link key={k.key} href={`/la-voz?tipo=${k.key}`} aria-current={kind === k.key ? "page" : undefined} className="shrink-0">{k.plural}</Link>
        ))}
      </nav>
      <SearchToggle action="/la-voz" value={q} label="Buscar en La Voz" placeholder="Buscar noticia, rival, jugador…" hidden={{ tipo: kind }} clearHref={clear} />
      </div>

      {sp.eliminada && <p className="mt-3 rounded-lg bg-black/5 px-3 py-2 text-sm font-medium">Pieza eliminada.</p>}

      {/* La redacción: escribir y borradores */}
      {writer && (
        <section aria-label="Redacción" className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="news-kicker mr-auto text-lg !text-[#141210]">Redacción</p>
            {zoneNow && (
              <Link href={`/la-voz/zona-mixta/partido/${zoneNow.matchId}`} className="btn-ghost !py-2 text-sm"><Mic size={16} /> Zona mixta ({zoneNow.answered} de {zoneNow.asked})</Link>
            )}
            {rehearsal && <Link href={`/la-voz/especial/${rehearsal.competition}`} className="btn-ghost !py-2 text-sm"><Newspaper size={16} /> Cómo va el especial</Link>}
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
                    <span className="news-head min-w-0 flex-1 truncate text-lg leading-tight">{d.title}</span>
                    <span className="news-meta shrink-0">{kickerOf(d)}, {newsDate(d.updated_at)}</span>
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
      ) : !items.length ? (
        <div className="py-16 text-center">
          <p className="news-head text-2xl font-black">{kind ? "Todavía no hay piezas de esta sección." : "La rotativa está a punto de arrancar."}</p>
          <p className="news-body mt-2 text-[#141210]/70">{writer ? "Escribe la primera pieza y saldrá aquí, en portada." : "Muy pronto, las crónicas de cada partido."}</p>
        </div>
      ) : (
        <>
        {special && <SpecialBanner s={special} />}
        <NewsFrontPage items={items} base="/la-voz" league={strip?.table ?? null} leagueHref="/partidos?ver=clasificacion"
          extras={kind ? undefined : { number: frontNumber(goals, strip?.table ?? null), fixture: strip?.fixture ?? null, zones, result }} />
        <PastSpecials list={specials.filter((x) => x.out && !x.front)} />
        </>
      )}
    </Rotativa>
  );
}
