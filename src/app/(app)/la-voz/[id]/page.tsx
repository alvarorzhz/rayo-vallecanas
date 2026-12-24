import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { NEWS_NAME, tallyReactions } from "@/lib/noticias/news";
import { Reactions } from "@/components/news/reactions";
import { fetchArticle, fetchMatchSheet, fetchPlayerFacts, fetchPublished } from "@/lib/noticias/news-queries";
import { ArticleView } from "@/components/news/article-view";
import { ForgetLocalDraft } from "@/components/news/local-copies";
import { ShareButton } from "@/components/news/share-button";
import { ShareImageButton } from "@/components/matches/share-image";
import { PublicPanel } from "@/components/news/public-panel";
import { DonRayo, DonRayoTeaser } from "@/components/news/don-rayo";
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
    ? <DonRayo key={`${a.press_text}|${a.press_audio_url ?? ""}`} text={a.press_text} audioUrl={voiced ? a.press_audio_url! : null} cues={voiced ? cues : null} score={score}>{desk}</DonRayo>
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
