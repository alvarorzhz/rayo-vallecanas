import Link from "next/link";
import { Crest } from "@/components/matches/crest";
import { leadSize } from "@/lib/noticias/news-front";
import { KIND_LABEL, type NewsKind, readingMinutes, teaser, plainText } from "@/lib/noticias/news";
import { CLUB_SHORT, rivalShort } from "@/lib/partidos/matches";
import { shirtName } from "@/lib/plantilla/squad";
import type { ArticleCard } from "@/lib/noticias/news-queries";
import { madridFormat } from "@/lib/comun/dates";
import { CREST_ART, MATCH_ART, artLabel, artTilt, pickArt, type MatchArt } from "@/lib/noticias/news-art";

const when = madridFormat({ day: "numeric", month: "short" });
export const newsDate = (s: string | null) => (s ? when.format(new Date(s)).replace(".", "") : "");

/** Antetítulo: el que se escribió o, si no, el tipo de pieza. */
export const kickerOf = (a: ArticleCard) => a.kicker?.trim() || KIND_LABEL[a.kind];

/** El color de cada sección: la etiqueta lo lleva para que cada tipo de pieza se distinga a simple vista. */
export const KIND_TAG: Record<NewsKind, string> = {
  cronica: "rojo-fijo bg-rojo text-white",
  previa: "bg-dorado text-[#080808]",
  entrevista: "bg-white text-[#080808] ring-1 ring-inset ring-[#080808]",
  comunicado: "bg-white text-rojo ring-1 ring-inset ring-rojo",
  promocion: "bg-dorado text-[#080808]",
};

/** 5.3.0 · El fondo sale del titular: la misma noticia se ve igual dentro de la app y en la web pública (allí el id es el slug). */
const artKey = (a: ArticleCard) => `${a.kind}:${a.title}`;

/** Imagen de la pieza: la foto de portada o, si no hay, una portada hecha con los datos (marcador, jugador o sello). */
export function StoryArt({ a, tall = false, fill = false, bare = false }: { a: ArticleCard; tall?: boolean; /** Sin la etiqueta de la esquina. */ bare?: boolean; /** En ordenador, la foto ocupa todo el alto que quede. */ fill?: boolean }) {
  const ratio = fill ? "aspect-[4/3] sm:aspect-[16/9] xl:aspect-auto xl:min-h-[21rem]" : tall ? "aspect-[4/3] sm:aspect-[16/9]" : "aspect-[16/10]";
  if (a.cover_url)
    return (
      <div className={`news-photo ${ratio}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.cover_url} alt={a.cover_caption || a.title} className={`h-full w-full object-cover ${fill ? "xl:absolute xl:inset-0" : ""}`} />
      </div>
    );
  const m = a.match;
  if (m && (a.kind === "cronica" || a.kind === "previa")) {
    // 5.45.0 · La previa se queda en «vs» aunque ya se haya jugado: el resultado lo cuenta la franja de debajo
    const played = a.kind === "cronica" && m.status === "played" && m.goals_for != null;
    const left = m.is_home ? { us: true } : { rival: m.rival };
    const right = m.is_home ? { rival: m.rival } : { us: true };
    const score = played ? (m.is_home ? `${m.goals_for}-${m.goals_against}` : `${m.goals_against}-${m.goals_for}`) : "vs";
    // 5.3.0 · Cada noticia sale con uno de varios fondos (siempre el mismo para ella) y el marcador entra animado
    const art = pickArt(artKey(a), MATCH_ART);
    const label = bare ? null : artLabel(a.kind, a.kind === "previa" ? { ...m, status: "scheduled" } : m);
    return (
      <div className={`va va-${art} relative flex items-center justify-center gap-3 overflow-hidden text-white sm:gap-6 ${tall ? "va-tall" : ""} ${ratio}`}>
        <MatchBackdrop art={art} />
        {tall && label && <span className="va-label sport absolute left-0 top-2.5 bg-negro/85 py-0.5 pl-2.5 pr-3 text-[10px] font-black uppercase italic tracking-[0.14em] text-dorado sm:top-3 sm:text-xs">{label}</span>}
        <div className="va-l relative flex flex-col items-center gap-1.5">
          <Crest {...left} size={tall ? 72 : 44} />
          <span className="sport text-xs font-bold tracking-widest text-white/80">{"us" in left ? CLUB_SHORT : rivalShort(m.rival)}</span>
        </div>
        <span style={{ "--va-tilt": `${artTilt(artKey(a))}deg` } as React.CSSProperties} className={`va-score sport relative whitespace-nowrap font-black tabular-nums ${tall ? "text-6xl sm:text-7xl" : "text-4xl"} ${played ? "text-white" : "va-vs text-dorado"}`}>{score}</span>
        <div className="va-r relative flex flex-col items-center gap-1.5">
          <Crest {...right} size={tall ? 72 : 44} />
          <span className="sport text-xs font-bold tracking-widest text-white/80">{"us" in right ? CLUB_SHORT : rivalShort(m.rival)}</span>
        </div>
      </div>
    );
  }
  if (a.kind === "promocion" && a.sponsor)
    return (
      <div className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#f3e3a4] via-dorado to-[#a8841c] ${ratio}`}>
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.55),transparent_55%)]" />
        {a.sponsor.logo_url ? (
          <span className={`relative grid place-items-center rounded-2xl bg-white p-3 shadow-xl ${tall ? "h-36 w-36 sm:h-44 sm:w-44" : "h-20 w-20"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.sponsor.logo_url} alt={a.sponsor.name} className="max-h-full max-w-full object-contain" />
          </span>
        ) : (
          <span className={`news-head relative px-4 text-center font-black text-negro ${tall ? "text-4xl" : "text-xl"}`}>{a.sponsor.name}</span>
        )}
        <span className="news-seal promo absolute bottom-3 right-3 rounded-md bg-white/70 px-2 py-0.5 text-xs">Promoción</span>
      </div>
    );
  if (a.kind === "entrevista" && a.player?.photo_url)
    return (
      <div className={`news-photo ${ratio} bg-negro`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.player.photo_url} alt={shirtName(a.player)} className={`h-full w-full object-cover object-top ${fill ? "xl:absolute xl:inset-0" : ""}`} />
      </div>
    );
  // 5.3.0 · Sin foto ni marcador: el escudo sobre uno de varios fondos (papel, rayos, rojo o red de portería)
  const crestArt = pickArt(artKey(a), CREST_ART);
  const dark = crestArt !== "papel";
  return (
    <div className={`va va-${crestArt} relative flex items-center justify-center overflow-hidden ${ratio}`}>
      <div aria-hidden className="va-bg" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/escudo.png" alt="" width={84} height={100} className={`va-escudo relative ${tall ? "w-20 sm:w-24" : "w-14"} opacity-95 drop-shadow-lg`} />
      {a.kind === "comunicado" && <span className="news-seal va-seal absolute bottom-3 right-3 rounded-md px-2 py-0.5 text-xs">Oficial</span>}
      {a.kind === "entrevista" && a.player && <span className={`va-name sport absolute bottom-3 left-3 text-lg font-black ${dark ? "text-white/90" : "text-negro/80"}`}>{shirtName(a.player)}</span>}
    </div>
  );
}

/** 5.3.0 · Fondo del marcador. Lo que se mueve va en CSS (globals.css, «Portadas por defecto de La Voz»). */
function MatchBackdrop({ art }: { art: MatchArt }) {
  if (art === "cesped")
    return (
      <div aria-hidden className="va-bg">
        <svg className="va-chalk" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
          <rect x="8" y="10" width="304" height="180" />
          <line x1="160" y1="10" x2="160" y2="190" />
          <circle cx="160" cy="100" r="34" />
          <rect x="8" y="58" width="34" height="84" />
          <rect x="278" y="58" width="34" height="84" />
        </svg>
      </div>
    );
  if (art === "pizarra")
    return (
      <div aria-hidden className="va-bg">
        <svg className="va-chalk" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
          <path d="M28 40 l12 12 m0 -12 l-12 12" />
          <path d="M40 150 l12 12 m0 -12 l-12 12" />
          <circle cx="272" cy="52" r="8" />
          <circle cx="284" cy="150" r="8" />
          <path className="va-arrow" d="M58 60 C 120 20, 200 30, 258 58" />
          <path className="va-arrow" d="M60 150 C 130 182, 210 176, 270 150" />
        </svg>
      </div>
    );
  return <div aria-hidden className="va-bg" />;
}

function Meta({ a, read = false, className = "" }: { a: ArticleCard; read?: boolean; className?: string }) {
  return (
    <p className={`news-meta mt-2 ${className}`}>
      {a.byline}, {newsDate(a.published_at ?? a.updated_at)}{read ? ` (${readingMinutes(a.summary, plainText(a.body))} min de lectura)` : ""}
    </p>
  );
}

/** La noticia grande de la portada: la foto (o el marcador) y el titular encima, como en los diarios deportivos. */
export function LeadStory({ a, href = `/la-voz/${a.id}` }: { a: ArticleCard; href?: string }) {
  return (
    <Link href={href} className="group block min-w-0">
      <article className="lead h-full">
        <div className="press-in-2 grid flex-1"><StoryArt a={a} tall fill /></div>
        <div className="lead-text press-in-3">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={`news-tag ${KIND_TAG[a.kind]}`}>{KIND_LABEL[a.kind]}</span>
            {a.kicker?.trim() && <span className="news-kicker !text-dorado">{a.kicker}</span>}
          </p>
          <h2 className={`news-head lead-title mt-2 ${leadSize(a.title)} group-hover:underline group-hover:decoration-dorado group-hover:decoration-4 group-hover:underline-offset-4`}>{a.title}</h2>
          {(a.summary || a.body) && <p className="news-deck mt-2.5 max-w-[60ch] text-[17px] leading-snug text-white/90">{teaser(a, 220)}</p>}
          <Meta a={a} read className="!text-white/70" />
        </div>
      </article>
    </Link>
  );
}

/**
 * 5.45.0 · La portada cuando el último partido ya se ha jugado y nadie ha escrito aún la crónica: el resultado ocupa el
 * sitio de la previa.
 */
export function ResultLead({ a, title, goals, matchHref, previewHref }: { a: ArticleCard; title: string; goals: string; matchHref: string; previewHref: string }) {
  const round = a.match?.round?.trim();
  const btn = "inline-flex min-h-11 items-center px-4 text-[15px] font-bold";
  return (
    <article className="lead h-full min-w-0">
      <div className="press-in-2 grid flex-1"><StoryArt a={{ ...a, kind: "cronica", cover_url: null }} tall fill bare /></div>
      <div className="lead-text press-in-3">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="news-tag rojo-fijo bg-rojo text-white">Final</span>
          {round && <span className="news-kicker !text-dorado">{round}</span>}
        </p>
        <h2 className={`news-head lead-title mt-2 ${leadSize(title)}`}>{title}</h2>
        <p className="news-deck mt-2.5 max-w-[60ch] text-[17px] leading-snug text-white/90">{goals ? `${goals} ` : ""}La crónica está en camino.</p>
        <p className="mt-4 flex flex-wrap gap-2.5">
          <Link href={matchHref} className={`${btn} bg-dorado text-[#080808] hover:brightness-110`}>Ver el partido</Link>
          <Link href={previewHref} className={`${btn} text-white ring-2 ring-inset ring-white hover:bg-white/10`}>Leer la previa</Link>
        </p>
      </div>
    </article>
  );
}

/** Titular con entradilla y sin foto: los que acompañan a la noticia grande. */
export function StoryHeadline({ a, href = `/la-voz/${a.id}` }: { a: ArticleCard; href?: string }) {
  return (
    <Link href={href} className="group block py-3">
      <article>
        <p className="news-kicker text-[15px] leading-none">{kickerOf(a)}</p>
        <h3 className="news-head mt-1 text-[1.75rem] leading-[0.98] text-balance group-hover:text-rojo">{a.title}</h3>
        {(a.summary || a.body) && <p className="news-deck mt-1.5 text-[15px] leading-snug text-[#141210]/80">{teaser(a, 110)}</p>}
        <Meta a={a} />
      </article>
    </Link>
  );
}

/** Pieza mediana (con foto). */
export function StoryCard({ a, href = `/la-voz/${a.id}` }: { a: ArticleCard; href?: string }) {
  return (
    <Link href={href} className="group block min-w-0">
      <article>
        <StoryArt a={a} />
        <p className="news-kicker mt-2.5 text-sm leading-none">{kickerOf(a)}</p>
        <h3 className="news-head mt-1 text-[1.4rem] leading-none group-hover:text-rojo sm:text-[1.6rem]">{a.title}</h3>
        {(a.summary || a.body) && <p className="news-deck mt-1.5 hidden text-[15px] leading-snug text-[#141210]/80 sm:block">{teaser(a, 110)}</p>}
        <Meta a={a} />
      </article>
    </Link>
  );
}

/** Pieza pequeña, solo texto (la hemeroteca). */
export function StoryLine({ a, href = `/la-voz/${a.id}` }: { a: ArticleCard; href?: string }) {
  return (
    <Link href={href} className="group block py-3">
      <p className="news-kicker text-sm leading-none">{kickerOf(a)}</p>
      <h3 className="news-head mt-1 text-[1.35rem] leading-none group-hover:text-rojo">{a.title}</h3>
      <Meta a={a} />
    </Link>
  );
}

/** Pieza pequeña con foto a la izquierda (el «Más de La Voz del Rayo» del final de cada noticia). */
export function StoryThumb({ a, href = `/la-voz/${a.id}` }: { a: ArticleCard; href?: string }) {
  return (
    <Link href={href} className="group grid grid-cols-[7.5rem_1fr] items-center gap-3 py-3 sm:grid-cols-[9rem_1fr]">
      <div className="overflow-hidden transition duration-300 group-hover:brightness-105"><StoryArt a={a} /></div>
      <div className="min-w-0">
        <p className="news-kicker text-sm leading-none">{kickerOf(a)}</p>
        <h3 className="news-head mt-1 text-[1.35rem] leading-none group-hover:text-rojo">{a.title}</h3>
        <Meta a={a} />
      </div>
    </Link>
  );
}
