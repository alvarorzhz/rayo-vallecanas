import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { NEWS_NAME, tallyReactions } from "@/lib/noticias/news";
import { Reactions } from "@/components/news/reactions";
import { fetchArticle, fetchMatchSheet, fetchNewsStrip, fetchPlayerFacts, fetchPublished, fetchSpeakers, type MatchSheet } from "@/lib/noticias/news-queries";
import { AfterMatch } from "@/components/news/after-match";
import { ArticleView } from "@/components/news/article-view";
import { ForgetLocalDraft } from "@/components/news/local-copies";
import { ShareButton } from "@/components/news/share-button";
import { ShareImageButton } from "@/components/matches/share-image";
import { PublicPanel } from "@/components/news/public-panel";
import { DonRayo, DonRayoTeaser } from "@/components/news/don-rayo";
import { Podium, type TopPlayer } from "@/components/news/boxes";
import { fetchRatingBoard } from "@/lib/mvp/mvp-server";
import { fetchZones } from "@/lib/noticias/mixed-zone-server";
import { isExpired } from "@/lib/noticias/voice-box";
import { fetchReportId } from "@/lib/noticias/voice-box-server";
import { ZoneBox } from "@/components/news/zone-box";
import { shirtName } from "@/lib/plantilla/squad";
import { PressDesk } from "@/components/news/press-desk";
import { readCues, splitSentences } from "@/lib/noticias/president";
import { reactNews, removePress, savePressText, setNewsPublic, voicePress, writePress } from "../actions";
import { BoardMessage } from "@/components/board-message";
import { MarkNewsRead } from "@/components/news/mark-read";
import { ReadersPanel } from "@/components/news/readers-panel";
import { readersSummary, type Member, type NewsRead } from "@/lib/noticias/news-reads";

// Escribir la rueda de prensa y ponerle voz llama a Gemini dos veces: hasta un minuto
export const maxDuration = 180; // 4.64.3 · la voz de Don Rayo puede tardar hasta ~2,5 min

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await fetchArticle(await createClient(), id);
  return { title: a ? `${a.title} · ${NEWS_NAME}` : NEWS_NAME };
}

/** Los tres mejores del partido, con la votación ya cerrada (la base de datos solo da esas tres notas). */
async function fetchTop(supabase: Awaited<ReturnType<typeof createClient>>, matchId: string, sheet: MatchSheet | null): Promise<TopPlayer[]> {
  if (!sheet?.report) return [];
  const board = await fetchRatingBoard(supabase, matchId);
  if (!board || board.open || !board.averages) return [];
  const avgs = board.averages;
  return sheet.report.appearances.flatMap(({ player }) => {
    const r = avgs[player.id];
    const name = shirtName(player);
    return r?.avg != null && r.pos != null ? [{ id: player.id, name, avg: r.avg, rank: r.pos, mvp: name === sheet.facts.mvp }] : [];
  }).sort((a, b) => a.rank - b.rank || Number(b.mvp) - Number(a.mvp));
}

/** La tabla y el próximo partido, solo si la crónica es la del último. Llega después, sin hacer esperar a la noticia. */
async function After({ matchId }: { matchId: string }) {
  const strip = await fetchNewsStrip(await createClient());
  return strip?.last?.id === matchId ? <AfterMatch league={strip.table} fixture={strip.fixture} leagueHref="/partidos?ver=clasificacion" /> : null;
}

export default async function ArticlePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ publicada?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requirePerm("news");
  const supabase = await createClient();
  const a = await fetchArticle(supabase, id);
  if (!a) notFound();
  const canEdit = s.can("news", "update") || (s.can("news", "create") && a.created_by === s.user.id);
  const isSuper = s.profile.role === "superadmin";
  const showReaders = isSuper && a.status === "published";
  const [sheet, facts, more, reacts, readers] = await Promise.all([
    a.match_id && (a.kind === "cronica" || a.kind === "previa") ? fetchMatchSheet(supabase, a.match_id, { standings: a.kind === "previa" }) : Promise.resolve(null),
    a.kind === "entrevista" && a.player_id ? fetchPlayerFacts(supabase, a.player_id) : Promise.resolve(null),
    fetchPublished(supabase, { limit: 4 }),
    a.status === "published"
      ? supabase.from("news_reactions").select("emoji, user_id, profile:profiles(full_name)").eq("article_id", a.id)
          .returns<{ emoji: string; user_id: string; profile: { full_name: string } | null }[]>().then((r) => r.data ?? [])
      : Promise.resolve([]),
    // 4.68.0 · Quién lo ha leído (solo superadministrador; null si falta el SQL)
    showReaders
      ? Promise.all([
          supabase.from("news_reads").select("user_id, first_read_at").eq("article_id", a.id).returns<NewsRead[]>(),
          supabase.from("member_directory").select("id, full_name, active").returns<Member[]>(),
        ]).then(([r, m]) => (r.error || m.error ? null : readersSummary(r.data ?? [], m.data ?? [])))
      : Promise.resolve(null),
  ]);
  const [speakers, top, zones, report] = await Promise.all([
    fetchSpeakers(supabase, [a.body]),
    a.kind === "cronica" && a.match_id ? fetchTop(supabase, a.match_id, sheet) : Promise.resolve([]),
    a.kind === "cronica" && a.match_id ? fetchZones(supabase, [a.match_id]) : Promise.resolve(null),
    isExpired(a) ? fetchReportId(supabase, a.match_id!) : Promise.resolve(null),
  ]);
  const zone = zones?.get(a.match_id!) ?? [];
  const writer = s.can("news", "create") || s.can("news", "update");
  const tally = tallyReactions(reacts.map((r) => ({ emoji: r.emoji, user_id: r.user_id, name: r.profile?.full_name?.split(" ")[0] ?? null })), s.user.id);
  // Don Rayo: solo en crónicas de un partido jugado
  const pressable = a.kind === "cronica" && !!a.match && a.match.status === "played" && a.match.goals_for != null && a.match.goals_against != null;
  const cues = a.press_text ? readCues(a.press_cues, splitSentences(a.press_text).length) : null;
  const voiced = !!(a.press_audio_url && cues);
  const desk = canEdit && pressable
    ? <PressDesk id={a.id} text={a.press_text ?? null} voiced={voiced} write={writePress} save={savePressText} voice={voicePress} remove={removePress} />
    : null;
  const score = a.match && a.match.goals_for != null ? `${a.match.goals_for}-${a.match.goals_against}` : null;
  const press = pressable && a.press_text
    ? <DonRayo key={`${a.press_text}|${a.press_audio_url ?? ""}`} text={a.press_text} audioUrl={voiced ? a.press_audio_url! : null} cues={voiced ? cues : null} score={score} column>{desk}</DonRayo>
    : desk && (
      <section className="mt-8 rounded-sm bg-negro px-4 py-4 text-white">
        <p className="sport text-[13px] font-black uppercase italic tracking-[0.2em] text-dorado">Sala de prensa</p>
        <p className="news-head mt-1 text-2xl font-black leading-none">¿Habla Don Rayo?</p>
        <p className="mt-1.5 text-sm text-white/70">El presidente del club da su rueda de prensa del partido, con su voz, dentro de esta crónica.</p>
        {desk}
      </section>
    );
  const player = facts && { name: facts.name, number: facts.number, position: facts.position, apps: facts.stats.apps, goals: facts.stats.goals };

  const image = a.status === "published" && (
    <ShareImageButton url={`/api/noticias/${a.id}/imagen`} name={`la-voz-${a.published_at?.slice(0, 10) ?? "rayo"}`} title="Portada de La Voz" label="Imagen" className="btn-ghost !px-3 !py-1.5 text-xs" />
  );

  return (
    <>
      {a.status === "published" && <MarkNewsRead id={a.id} />}
      {canEdit && <ForgetLocalDraft a={{ id: a.id, kind: a.kind, title: a.title, body: a.body, player_id: a.player_id, updated_at: a.updated_at, status: a.status }} />}
      <ArticleView a={a} sheet={sheet} player={player} others={more.filter((x) => x.id !== a.id).slice(0, 3)} home="/la-voz" hrefOf={(x) => `/la-voz/${x.id}`}
        notice={
          <>
            {sp.publicada && <BoardMessage className="mt-3">¡Publicada! Ya está en la portada de {NEWS_NAME}.</BoardMessage>}
            {showReaders && <ReadersPanel s={readers} />}
            {a.status === "draft" && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-600/20">Borrador: solo lo ve la redacción.</p>}
          </>
        }
        actions={
          <>
            {a.status === "published" && <ShareButton title={a.title} url={a.is_public && a.public_slug ? `/noticias/${a.public_slug}` : undefined} />}
            {image}
            {canEdit && <Link href={`/la-voz/${a.id}/editar`} className="btn-ghost !px-3 !py-1.5 text-xs"><Pencil size={14} /> Editar</Link>}
          </>
        }
        speakers={speakers}
        sequel={report ? { href: `/la-voz/${report}`, label: "Leer la crónica" } : a.match_id && s.can("matches") ? { href: `/partidos/${a.match_id}`, label: "Ver el partido" } : null}
        shareQuote={a.status === "published" ? (n) => <ShareImageButton url={`/api/noticias/${a.id}/imagen?cita=${n}`} name={`la-frase-${a.published_at?.slice(0, 10) ?? "rayo"}-${n + 1}`} title="La frase" label="Compartir" className="quote-share" /> : undefined}
        zone={zone.length ? (
          <ZoneBox zone={zone} share={a.status === "published" ? (z) => <ShareImageButton url={`/api/noticias/${a.id}/imagen?zona=${z.id}`} name={`zona-mixta-${a.published_at?.slice(0, 10) ?? "rayo"}`} title="Zona mixta" label="Compartir" className="quote-share" /> : undefined}
            manage={writer ? <Link href={`/la-voz/zona-mixta/partido/${a.match_id}`} className="inline-block py-2 text-sm font-bold text-rojo hover:underline">Llevar la zona mixta (solo la redacción)</Link> : undefined} />
        ) : undefined}
        podium={top.length ? <Podium top={top} /> : undefined}
        after={a.kind === "cronica" && a.match_id && s.can("matches") ? <Suspense fallback={null}><After matchId={a.match_id} /></Suspense> : undefined}
        press={press}
        pressTeaser={pressable && a.press_text ? <DonRayoTeaser seconds={cues ? Math.round(cues.duration) : null} /> : undefined}
        reactions={a.status === "published" ? <Reactions counts={tally.counts} names={tally.names} mine={tally.mine} action={reactNews.bind(null, a.id)} /> : undefined}
        share={a.status === "published" ? <span className="flex gap-2"><ShareButton title={a.title} url={a.is_public && a.public_slug ? `/noticias/${a.public_slug}` : undefined} />{image}</span> : undefined} />
      {/* Solo el superadministrador decide qué se lee fuera de la app */}
      {(isSuper || a.is_public) && a.status === "published" && (
        <PublicPanel slug={a.is_public ? a.public_slug ?? null : null} canToggle={isSuper}
          toggle={isSuper ? setNewsPublic.bind(null, a.id) : undefined} />
      )}
    </>
  );
}
