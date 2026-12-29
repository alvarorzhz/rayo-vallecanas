import "server-only";
import { cache } from "react";
import { loadClubSeason } from "@/app/club/club-data";
import type { FrontLeague } from "@/components/news/boxes";
import { getLeagueTableQuick } from "@/lib/liga/league-table";
import { leagueStarted, rivalRow } from "@/lib/liga/standings";
import type { Fixture } from "@/lib/noticias/news-queries";
import { splitSeason, type ClubMatch } from "@/lib/partidos/club-web";

export type PublicTeam = { league: FrontLeague | null; fixture: Fixture | null; last: ClubMatch | null };

/**
 * La clasificación, el próximo partido y el último, para La Voz pública. Es un añadido: si algo no contesta, la noticia
 * sale sin ello. Nada de jugadores.
 */
export const loadPublicTeam = cache(async (): Promise<PublicTeam> => {
  try {
    const season = await loadClubSeason();
    const table = season.league ? await getLeagueTableQuick(season.league.competition, 4_000) : null;
    const { coming, played } = splitSeason(season.matches);
    const next = coming.find((m) => m.status === "scheduled");
    const ext = next && season.rivals.find((r) => r.name === next.rival.name)?.ext_id;
    return {
      league: table && season.league && leagueStarted(table.rows) ? { rows: table.rows, us: season.league.team } : null,
      fixture: next ? {
        href: null, date: next.match_date, kickoff: next.kickoff, round: next.round, home: next.is_home, rival: next.rival,
        row: table && next.competition === "league" && leagueStarted(table.rows) ? rivalRow(table.rows, { name: next.rival.name, ext_id: ext ?? null }) : null,
      } : null,
      last: played[0] ?? null,
    };
  } catch (e) {
    // Con la web cerrada, a mantenimiento ya lleva el layout
    console.error("La Voz: sin datos de la liga:", e instanceof Error ? e.message : e);
    return { league: null, fixture: null, last: null };
  }
});
