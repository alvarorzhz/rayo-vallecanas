import Link from "next/link";
import type { ArticleCard } from "@/lib/noticias/news-queries";
import type { StandingRow } from "@/lib/liga/league-parse";
import { aroundUs } from "@/lib/noticias/news-front";
import { LeadStory, StoryCard, StoryHeadline, StoryLine } from "@/components/news/story";

export type FrontLeague = { rows: StandingRow[]; us: string };

/**
 * 5.25.0 · La portada de La Voz, igual en la app que en la web: la noticia del día a lo grande, dos titulares y la
 * clasificación al lado, cuatro piezas con foto y la hemeroteca.
 */
export function NewsFrontPage({ items, base, league, leagueHref }: { items: ArticleCard[]; base: string; league: FrontLeague | null; leagueHref: string }) {
  const [lead, ...rest] = items;
  if (!lead) return null;
  const heads = rest.slice(0, 2), cards = rest.slice(2, 6), lines = rest.slice(6);
  const href = (a: ArticleCard) => `${base}/${a.id}`;
  const side = heads.length > 0 || !!league;
  return (
    <>
      <div className={`-mx-[var(--paper-x)] sm:mx-0 sm:mt-5 ${side ? "xl:grid xl:grid-cols-[minmax(0,1fr)_17.5rem] xl:gap-6" : ""}`}>
        <LeadStory a={lead} href={href(lead)} />
        {side && (
          <div className="px-[var(--paper-x)] sm:px-0">
            {heads.length > 0 && <div className="divide-y divide-[#141210]/15 xl:-mt-3">{heads.map((a) => <StoryHeadline key={a.id} a={a} href={href(a)} />)}</div>}
            {league && <LeagueBox league={league} href={leagueHref} />}
          </div>
        )}
      </div>
      {cards.length > 0 && (
        <div className="news-rule mt-7 grid grid-cols-2 gap-x-4 gap-y-6 pt-4 xl:grid-cols-4 xl:gap-x-5 news-cols">
          {cards.map((a) => <StoryCard key={a.id} a={a} href={href(a)} />)}
        </div>
      )}
      {lines.length > 0 && (
        <section aria-labelledby="hemeroteca" className="news-rule mt-7 pt-3">
          <h2 id="hemeroteca" className="news-head text-2xl leading-none">Hemeroteca</h2>
          <div className="mt-1 grid divide-y divide-[#141210]/15 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-3">
            {lines.map((a) => <StoryLine key={a.id} a={a} href={href(a)} />)}
          </div>
        </section>
      )}
    </>
  );
}

/** La clasificación de un vistazo: el Rayo y los que tiene alrededor. */
function LeagueBox({ league, href }: { league: FrontLeague; href: string }) {
  const rows = aroundUs(league.rows, league.us, 5);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="asi-va-la-liga" className="news-rule mt-2 pt-2.5">
      <h2 id="asi-va-la-liga" className="news-head text-2xl leading-none">Así va la liga</h2>
      <table className="news-table mt-2">
        <thead><tr className="text-left text-xs text-[#141210]/70"><th scope="col"><span className="sr-only">Puesto</span></th><th scope="col">Equipo</th><th scope="col" className="text-right"><abbr title="Partidos jugados" className="no-underline">PJ</abbr></th><th scope="col" className="text-right">Puntos</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.teamId} className={r.teamId === league.us ? "us" : ""}>
              <td className="news-head w-8 text-right text-lg leading-none">{r.pos}</td>
              <td className="max-w-0 w-full truncate">{r.name}</td>
              <td className="text-right">{r.played}</td>
              <td className="news-head text-right text-lg leading-none">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link href={href} prefetch={false} className="mt-2 inline-block py-1 text-sm font-bold text-rojo hover:underline">Ver la clasificación entera</Link>
    </section>
  );
}
