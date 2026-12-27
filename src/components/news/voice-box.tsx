import Link from "next/link";
import { MastheadTitle } from "@/components/news/masthead";
import { StoryArt, newsDate } from "@/components/news/story";
import { createClient } from "@/lib/supabase/server";
import { KIND_LABEL, NEWS_NAME, plainText, readingMinutes } from "@/lib/noticias/news";
import type { ArticleCard } from "@/lib/noticias/news-queries";
import { fetchMatchVoice, fetchPlayerVoice } from "@/lib/noticias/voice-box-server";
import { shirtName, type Player } from "@/lib/plantilla/squad";

/** 5.45.0 · Un trozo de La Voz en otra pantalla: la cabecera del periódico en pequeño y, debajo, lo que toque. */
function VoiceBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="voice-box paper overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5">
      <Link href="/la-voz" aria-label={NEWS_NAME} className="masthead rojo-fijo block"><MastheadTitle /></Link>
      <div className="divide-y divide-[#141210]/15 px-4 pb-1">{children}</div>
    </section>
  );
}

function Thumb({ a, note }: { a: ArticleCard; note: string }) {
  return (
    <Link href={`/la-voz/${a.id}`} className="group grid grid-cols-[6.75rem_1fr] items-center gap-3 py-4 sm:grid-cols-[9rem_1fr]">
      <span className="block overflow-hidden"><StoryArt a={a} /></span>
      <span className="min-w-0">
        <span className="news-kicker block text-sm leading-none">{KIND_LABEL[a.kind]}</span>
        <span className="news-head mt-1 block text-[1.35rem] leading-none group-hover:text-rojo">{a.title}</span>
        <span className="news-meta mt-1.5 block">{note}</span>
      </span>
    </Link>
  );
}

function Phrase({ text, href, strong, note }: { text: string; href: string; strong: string | null; note: string }) {
  return (
    <Link href={href} className="group block py-4">
      <span className="news-head block text-[1.6rem] leading-none text-balance group-hover:text-rojo">«{text}»</span>
      <span className="news-meta mt-2 block text-[13px]">{strong && <span className="font-bold text-rojo">{strong}</span>}{note}</span>
    </Link>
  );
}

/** En la página del partido: la crónica (o la previa, si aún no la hay), la mejor frase y lo demás. */
export async function MatchVoiceBox({ matchId }: { matchId: string }) {
  const v = await fetchMatchVoice(await createClient(), matchId);
  if (!v) return null;
  const main = (v.report ?? v.preview)!;
  const link = "py-3 text-[15px] font-bold text-rojo hover:underline";
  return (
    <VoiceBox label="Este partido en La Voz del Rayo">
      <Thumb a={main} note={`${readingMinutes(main.summary, plainText(main.body))} min de lectura`} />
      {v.quote && <Phrase text={v.quote.text} href={`/la-voz/${main.id}${v.quote.zone ? "#zona-mixta" : ""}`} strong={v.quote.by} note={v.quote.zone ? " en la zona mixta" : v.quote.by ? " en la crónica" : "En la crónica"} />}
      {v.report && (v.preview || v.report.press_text) && (
        <p className="flex flex-wrap gap-x-6">
          {v.preview && <Link href={`/la-voz/${v.preview.id}`} className={link}>La previa</Link>}
          {v.report.press_text && <Link href={`/la-voz/${v.report.id}#don-rayo`} className={link}>Don Rayo ha hablado</Link>}
        </p>
      )}
    </VoiceBox>
  );
}

/** En la ficha: lo que ha dicho el jugador en La Voz y sus entrevistas. */
export async function PlayerVoiceBox({ player, numbers }: { player: Pick<Player, "id" | "first_name" | "last_name" | "nickname">; numbers: (number | null)[] }) {
  const v = await fetchPlayerVoice(await createClient(), player, numbers);
  if (!v) return null;
  const title = v.said.length ? `Lo que ha dicho ${shirtName(player)}` : `${shirtName(player)}, en La Voz`;
  return (
    <VoiceBox label={title}>
      <h2 className="news-head pb-2.5 pt-4 text-[1.7rem] leading-none">{title}</h2>
      {v.said.map((q) => <Phrase key={q.id} text={q.text} href={q.href} strong={q.where} note={q.round ? `, ${q.round.toLowerCase()}` : q.at ? `, ${newsDate(q.at)}` : ""} />)}
      {v.interviews.map((a) => <Thumb key={a.id} a={a} note={newsDate(a.published_at)} />)}
    </VoiceBox>
  );
}
