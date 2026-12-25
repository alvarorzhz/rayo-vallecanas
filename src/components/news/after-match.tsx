import { FixtureBox, LeagueBox, gapNote, type FrontLeague } from "@/components/news/boxes";
import type { Fixture } from "@/lib/noticias/news-queries";

/** 5.41.0 · El final de la crónica del último partido: cómo queda la tabla y lo que viene. */
export function AfterMatch({ league, fixture, leagueHref }: { league: FrontLeague | null; fixture: Fixture | null; leagueHref: string }) {
  if (!league && !fixture) return null;
  return (
    <>
      {league && <div className="mt-9"><LeagueBox league={league} href={leagueHref} title="Así nos deja la tabla" note={gapNote(league)} /></div>}
      {fixture && <div className="-mx-[var(--paper-x)] mt-6 sm:mx-0"><FixtureBox f={fixture} /></div>}
    </>
  );
}
