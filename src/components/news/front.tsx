import Link from "next/link";
import { Crest } from "@/components/matches/crest";
import { FixtureBox, LeagueBox, NumberBox, PressBox, QuoteBox, type FrontLeague } from "@/components/news/boxes";
import { LeadStory, ResultLead, StoryCard, StoryHeadline, StoryLine } from "@/components/news/story";
import { frontQuote, planFront, type FrontNumber } from "@/lib/noticias/news-layout";
import { zoneBy, type ZoneQuote } from "@/lib/noticias/mixed-zone";
import type { ArticleCard, Fixture } from "@/lib/noticias/news-queries";
import { splitSentences } from "@/lib/noticias/president";
import { goalsLine, resultTitle, splitExpired, type ResultGoal } from "@/lib/noticias/voice-box";

export type { FrontLeague };
/** 5.41.0 · Lo que acompaña a las noticias en la portada. En una sección (Crónicas, Previas…) no sale. */
export type FrontExtras = { number: FrontNumber | null; fixture: Fixture | null; /** 5.42.0 · Lo dicho en la zona mixta, por pieza. */ zones?: Map<string, ZoneQuote[]>; /** 5.45.0 · Del partido recién jugado: nuestros goles, si el rival va primero y dónde verlo. */ result?: { goals: ResultGoal[]; leader: boolean; href: string } | null };

/**
 * La portada de La Voz, igual en la app que en la web.
 * 5.41.0 · La noticia del día a lo grande, la frase, el número, la columna de Don Rayo (solo en la app), el próximo
 * partido, la clasificación y las crónicas partido a partido. Lo que no tiene datos, no sale.
 */
export function NewsFrontPage({ items, base, league, leagueHref, extras }: { items: ArticleCard[]; base: string; league: FrontLeague | null; leagueHref: string; extras?: FrontExtras }) {
  // 5.45.0 · En la portada, la previa de un partido ya jugado deja el sitio al resultado (en su sección sale como siempre)
  const { fresh, expired, result } = extras ? splitExpired(items) : { fresh: items, expired: [], result: null };
  const { lead, heads, cards, reports, lines } = planFront(fresh, { result: !!result, expired });
  if (!lead && !result) return null;
  const href = (a: ArticleCard) => `${base}/${a.id}`;
  const quote = extras ? frontQuote(items, undefined, (a) => (extras.zones?.get(a.id) ?? []).map((z) => ({ text: z.answer, by: zoneBy(z) }))) : null;
  // Don Rayo, si ha hablado del último partido contado
  const spoken = extras ? items.slice(0, 3).find((a) => a.kind === "cronica" && a.press_text) : undefined;
  const boxes = [
    extras?.number && <NumberBox key="numero" n={extras.number} />,
    spoken && <PressBox key="don-rayo" sentences={splitSentences(spoken.press_text!)} href={`${href(spoken)}#don-rayo`} />,
    extras?.fixture && <FixtureBox key="proximo" f={extras.fixture} />,
  ].filter(Boolean);
  const side = !!quote || heads.length > 0;
  return (
    <>
      <div className={`-mx-[var(--paper-x)] sm:mx-0 sm:mt-5 ${side ? "xl:grid xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-6" : ""}`}>
        {result
          ? <ResultLead a={result} title={resultTitle(result.match!, result.match!.rival.name, extras?.result?.leader)} goals={goalsLine(extras?.result?.goals ?? [])}
              matchHref={extras?.result?.href ?? href(result)} previewHref={href(result)} />
          : <LeadStory a={lead!} href={href(lead!)} />}
        {side && (
          <div>
            {quote && <QuoteBox text={quote.text} by={quote.by} label={quote.label} href={`${href(quote.item)}${quote.zone ? "#zona-mixta" : ""}`} />}
            {heads.length > 0 && <div className={`divide-y divide-[#141210]/15 px-[var(--paper-x)] sm:px-0 ${quote ? "" : "xl:-mt-3"}`}>{heads.map((a) => <StoryHeadline key={a.id} a={a} href={href(a)} />)}</div>}
          </div>
        )}
      </div>
      {boxes.length > 0 && <div className={`-mx-[var(--paper-x)] mt-5 grid sm:mx-0 ${boxes.length > 1 ? "md:grid-cols-2" : ""} ${boxes.length > 2 ? "md:max-xl:[&>*:last-child]:col-span-2 xl:grid-cols-3" : ""}`}>{boxes}</div>}
      {cards.length > 0 && (
        <div className={`news-rule mt-7 grid grid-cols-2 gap-x-4 gap-y-6 pt-4 xl:gap-x-5 news-cols ${cards.length % 2 ? "max-xl:[&>*:first-child]:col-span-2" : ""} ${["", "xl:grid-cols-2", "xl:grid-cols-2", "xl:grid-cols-3", "xl:grid-cols-4"][cards.length]}`}>
          {cards.map((a) => <StoryCard key={a.id} a={a} href={href(a)} />)}
        </div>
      )}
      {(league || reports.length > 0) && (
        <div className={`news-rule mt-7 grid gap-x-8 gap-y-8 pt-4 ${league && reports.length ? "lg:grid-cols-2" : ""}`}>
          {league && <LeagueBox league={league} href={leagueHref} />}
          {reports.length > 0 && (
            <section aria-labelledby="partido-a-partido">
              <h2 id="partido-a-partido" className="news-head text-3xl leading-none">Partido a partido</h2>
              <ul className="mt-2.5 divide-y divide-[#141210]/15 border-t border-[#141210]/15">{reports.map((a) => <li key={a.id}><ReportLine a={a} href={href(a)} /></li>)}</ul>
            </section>
          )}
        </div>
      )}
      {lines.length > 0 && (
        <section aria-labelledby="hemeroteca" className="news-rule mt-7 pt-3">
          <h2 id="hemeroteca" className="news-head text-3xl leading-none">Hemeroteca</h2>
          <div className="mt-1 grid divide-y divide-[#141210]/15 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-3">
            {lines.map((a) => <StoryLine key={a.id} a={a} href={href(a)} />)}
          </div>
        </section>
      )}
    </>
  );
}

/** Una crónica en una línea: el escudo del rival, cómo quedó y el titular. */
function ReportLine({ a, href }: { a: ArticleCard; href: string }) {
  const m = a.match!;
  return (
    <Link href={href} className="group grid grid-cols-[2.6rem_3.9rem_1fr] items-center gap-3 py-3">
      <Crest rival={m.rival} size={40} />
      <span className="news-head whitespace-nowrap text-[2rem] leading-none tabular-nums">{m.is_home ? `${m.goals_for}-${m.goals_against}` : `${m.goals_against}-${m.goals_for}`}</span>
      <span className="min-w-0">
        <span className="news-head block text-[1.35rem] leading-none group-hover:text-rojo">{a.title}</span>
        <span className="news-meta mt-1 block">{m.rival.name}{m.round ? `, ${m.round.toLowerCase()}` : ""}</span>
      </span>
    </Link>
  );
}
