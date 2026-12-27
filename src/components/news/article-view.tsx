import Link from "next/link";
import { ExternalLink, Shirt } from "lucide-react";
import { KIND_LABEL, NEWS_NAME, plainText, readingMinutes } from "@/lib/noticias/news";
import type { ArticleCard, MatchSheet } from "@/lib/noticias/news-queries";
import { ArticleBody } from "@/components/news/article-body";
import { ScoreStrip } from "@/components/news/boxes";
import { MatchSheetBox } from "@/components/news/match-sheet";
import { Masthead } from "@/components/news/masthead";
import { ReadBar } from "@/components/news/read-bar";
import { KIND_TAG, StoryArt, StoryThumb } from "@/components/news/story";
import { leadSize } from "@/lib/noticias/news-front";
import type { Speakers } from "@/lib/noticias/news-layout";
import { isExpired, scoreOf } from "@/lib/noticias/voice-box";
import { madridFormat } from "@/lib/comun/dates";

const longDate = madridFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export type PlayerLine = { name: string; number: number | null; position: string; apps: number; goals: number };

/** La noticia entera, igual dentro de la app que en su página pública. */
export function ArticleView({ a, sheet, player, others, home, hrefOf, actions, share, notice, reactions, press, pressTeaser, sheetLink = true, speakers, shareQuote, zone, podium, after, sequel }: {
  a: ArticleCard;
  sheet: MatchSheet | null;
  player: PlayerLine | null;
  others: ArticleCard[];
  home: string;
  hrefOf: (a: ArticleCard) => string;
  actions?: React.ReactNode;
  /** El botón de compartir para la franja del final. */
  share?: React.ReactNode;
  notice?: React.ReactNode;
  /** Reacciones del equipo (solo dentro de la app). */
  reactions?: React.ReactNode;
  sheetLink?: boolean;
  /** 4.27.0 · La rueda de prensa de Don Rayo (después del texto) y su aviso bajo el titular. */
  press?: React.ReactNode;
  pressTeaser?: React.ReactNode;
  /** 5.41.0 · Foto y dorsal de quienes hablan, y el botón para compartir cada cita (solo dentro de la app). */
  speakers?: Speakers;
  shareQuote?: (n: number) => React.ReactNode;
  /** 5.42.0 · La zona mixta: lo que han dicho los jugadores al acabar el partido. */
  zone?: React.ReactNode;
  /** 5.41.0 · Los tres mejores con su nota (solo dentro de la app). */
  podium?: React.ReactNode;
  /** 5.41.0 · Cómo queda la tabla y el próximo partido, si la crónica es la del último. */
  after?: React.ReactNode;
  /** 5.45.0 · En la previa de un partido ya jugado: adónde seguir (la crónica o el partido). */
  sequel?: { href: string; label: string } | null;
}) {
  const official = a.kind === "comunicado";
  const promo = a.kind === "promocion";
  const showArt = a.cover_url || !official;
  // 5.41.0 · Crónicas, previas y entrevistas abren como la portada: la foto y, encima, el titular
  const hero = a.kind === "cronica" || a.kind === "previa" || a.kind === "entrevista";
  // Con foto, el resultado va en una franja debajo y la ficha no lo repite; sin foto, la portada ya es el marcador
  const strip = a.kind === "cronica" && !!a.cover_url && !!sheet?.facts.played;
  // En la previa, con foto, la ficha va antes del texto: contra quién, cuándo y dónde
  const sheetFirst = a.kind === "previa" && !!a.cover_url;
  const sheetBox = sheet && <MatchSheetBox sheet={sheet} link={sheetLink} score={!strip} />;
  const signature = (
    <>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 pt-3 ${hero ? "" : "news-rule-thin mt-4"}`}>
        <p className="news-meta min-w-0 flex-1 basis-full sm:basis-0">
          <span className="block text-sm font-bold text-[#141210]">{a.byline}</span>
          <span className="inline-block first-letter:uppercase">{a.published_at ? longDate.format(new Date(a.published_at)) : "Sin publicar"}</span> ({readingMinutes(a.summary, plainText(a.body))} min de lectura)
        </p>
        {actions}
      </div>
      {pressTeaser}
    </>
  );
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] pb-8 sm:mx-0 sm:mt-0 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <ReadBar target="noticia" />
      <Masthead size="sm" href={home} />
      <div className="pb-4 empty:hidden sm:pb-0">{notice}</div>

      <article id="noticia" className={`mx-auto max-w-3xl ${hero ? "sm:mt-6" : "mt-6"}`}>
        {hero ? (
          <>
            <header className="lead -mx-[var(--paper-x)] sm:mx-0">
              <div className="press-in-2 grid"><StoryArt a={a} tall /></div>
              <div className="lead-text press-in-3">
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className={`news-tag ${KIND_TAG[a.kind]}`}>{KIND_LABEL[a.kind]}</span>
                  {a.kicker?.trim() && <span className="news-kicker !text-dorado">{a.kicker}</span>}
                </p>
                <h1 className={`news-head lead-title mt-2 ${leadSize(a.title)} ${a.kind === "entrevista" ? "!normal-case" : ""}`}>{a.title}</h1>
                {a.summary && <p className="news-deck mt-3 max-w-[60ch] text-[1.1rem] leading-snug text-white/90 sm:text-xl">{a.summary}</p>}
              </div>
            </header>
            {strip && <ScoreStrip sheet={sheet!} />}
            {isExpired(a) && <PlayedBar score={scoreOf(a.match!)} sequel={sequel} />}
            {a.cover_url && a.cover_caption && <p className="news-caption mt-1.5">{a.cover_caption}</p>}
            {signature}
          </>
        ) : (
          <>
            <header className="press-in-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`news-tag ${KIND_TAG[a.kind]}`}>{KIND_LABEL[a.kind]}</span>
                {a.kicker && <p className="news-kicker text-base leading-none">{a.kicker}</p>}
                {official && <span className="news-seal ml-auto rounded-md px-2 py-0.5 text-xs">Comunicado oficial</span>}
              </div>
              <h1 className="news-head mt-2.5 text-[2.9rem] leading-[0.93] text-balance sm:text-[4.5rem]">{a.title}</h1>
              {a.summary && <p className="news-deck mt-3 text-[1.2rem] !font-semibold leading-snug text-[#141210]/80 sm:text-[1.35rem]">{a.summary}</p>}
              {signature}
            </header>
            {showArt && (
              <figure className="press-in-3 -mx-[var(--paper-x)] mt-5 sm:mx-0">
                <StoryArt a={a} tall />
                {a.cover_url && a.cover_caption && <figcaption className="news-caption mt-1.5 px-[var(--paper-x)] sm:px-0">{a.cover_caption}</figcaption>}
              </figure>
            )}
          </>
        )}

        <div className={`mt-2 ${sheet ? "lg:grid lg:grid-cols-[1fr_17rem] lg:gap-8" : ""}`}>
          {sheetBox && sheetFirst && <div className="mt-5 lg:hidden">{sheetBox}</div>}
          <div className="min-w-0">
            {player && <PlayerCard a={a} p={player} />}
            <ArticleBody body={a.body} drop={!official} speakers={speakers} share={shareQuote} title={a.kind === "previa" ? "La previa en 20 segundos" : undefined} />
            {zone}
            {podium}
            {official && (
              <div className="mt-8 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/escudo.png" alt="" width={42} height={50} className="w-10" />
                <p className="news-body text-sm italic">{a.byline}<br />Rayo Vallecañas</p>
              </div>
            )}
            {promo && a.sponsor && <SponsorBox s={a.sponsor} />}
            {press}
            {sheetBox && !sheetFirst && <div className="mt-8 lg:hidden">{sheetBox}</div>}
            {after}
          </div>
          {sheetBox && <div className="mt-6 hidden lg:sticky lg:top-[calc(var(--arriba)+1.5rem)] lg:block lg:self-start">{sheetBox}</div>}
        </div>

        {reactions}

        {share && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-negro px-4 py-3 text-white">
            <p className="sport text-lg font-black uppercase italic tracking-wide">¿Te ha gustado? <span className="text-dorado">Compártela</span></p>
            <div className="[&_button]:!bg-white [&_button]:!text-negro">{share}</div>
          </div>
        )}
      </article>

      {others.length > 0 && (
        <section aria-label={`Más de ${NEWS_NAME}`} className="news-rule mx-auto mt-10 max-w-3xl pt-3">
          <h2 className="news-head text-2xl leading-none">Más de {NEWS_NAME}</h2>
          <div className="divide-y divide-[#141210]/15">{others.map((x) => <StoryThumb key={x.id} a={x} href={hrefOf(x)} />)}</div>
        </section>
      )}
    </div>
  );
}

/** 5.45.0 · La previa ya es historia: cómo quedó el partido y la crónica. */
function PlayedBar({ score, sequel }: { score: string; sequel?: { href: string; label: string } | null }) {
  return (
    <aside aria-label="Resultado del partido" className="rojo-fijo -mx-[var(--paper-x)] flex items-center gap-4 bg-rojo px-[var(--paper-x)] py-3 text-white sm:mx-0 sm:px-6">
      <span className="news-head whitespace-nowrap text-[3.4rem] leading-[0.85] tabular-nums">{score}</span>
      <span className="min-w-0">
        <span className="news-head block text-xl leading-tight">Este partido ya se ha jugado</span>
        {sequel && <Link href={sequel.href} className="inline-block py-1 text-[15px] font-bold underline underline-offset-4 hover:text-dorado">{sequel.label}</Link>}
      </span>
    </aside>
  );
}

/** El entrevistado, como un cromo pequeño antes de las preguntas. */
function PlayerCard({ a, p }: { a: ArticleCard; p: PlayerLine }) {
  const photo = a.player?.photo_url;
  return (
    <div className="mt-5 flex items-center gap-3 rounded-sm bg-negro p-3 text-white">
      {photo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover object-top ring-2 ring-dorado" />
        : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/10 ring-2 ring-dorado"><Shirt size={24} className="text-dorado" /></span>}
      <div className="min-w-0 flex-1">
        <p className="sport truncate text-2xl font-black leading-none">{p.name}</p>
        <p className="mt-1 text-xs font-bold uppercase tracking-wider text-white/60">{p.number != null ? `Dorsal ${p.number} · ` : ""}{p.position}</p>
      </div>
      <div className="flex shrink-0 gap-3 text-center">
        <div><p className="sport text-2xl font-black leading-none text-dorado">{p.apps}</p><p className="text-[11px] font-bold uppercase text-white/60">Partidos</p></div>
        <div><p className="sport text-2xl font-black leading-none text-dorado">{p.goals}</p><p className="text-[11px] font-bold uppercase text-white/60">Goles</p></div>
      </div>
    </div>
  );
}

/** Al final de una promoción: el patrocinador con su logo y su web. */
function SponsorBox({ s }: { s: NonNullable<ArticleCard["sponsor"]> }) {
  return (
    <aside aria-label="Patrocinador" className="mt-8 overflow-hidden rounded-sm ring-1 ring-dorado/60">
      <p className="bg-gradient-to-r from-dorado to-[#ecd37a] px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-negro">
        {s.tier === "main" ? "Patrocinador principal" : "Colaborador"} del Rayo Vallecañas
      </p>
      <div className="flex flex-col items-center gap-3 bg-white/70 p-4 text-center sm:flex-row sm:gap-4 sm:text-left">
        {s.logo_url && (
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-white p-2 shadow ring-1 ring-black/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.logo_url} alt={s.name} className="max-h-full max-w-full object-contain" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="news-head text-2xl font-black leading-tight">{s.name}</p>
          <p className="news-body text-sm text-[#141210]/70">Gracias por apoyar al equipo del barrio.</p>
        </div>
        {s.website && (
          <a href={s.website} target="_blank" rel="noopener noreferrer sponsored" className="btn-primary w-full shrink-0 justify-center sm:w-auto">
            Visitar su web <ExternalLink size={16} />
          </a>
        )}
      </div>
    </aside>
  );
}
