import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { StandingsTable } from "@/components/matches/league-table";
import { JsonLd } from "@/components/seo/json-ld";
import { getLeagueTableQuick } from "@/lib/liga/league-table";
import { breadcrumbLd } from "@/lib/partidos/club-web";
import { ClubShell } from "../club-shell";
import { clubMetadata, loadClubSeason } from "../club-data";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const metadata = clubMetadata("/club/clasificacion", "Clasificación",
  "Clasificación de la liga de fútbol 7 de Salamanca en la que juega el Rayo Vallecañas: puntos, partidos ganados, empatados y perdidos, y goles de cada equipo.");

/** 5.18.0 · La clasificación de nuestra liga (la misma que en la app, sin previsiones ni «Lo que queda»). */
export default async function ClubStandingsPage() {
  const { league, rivals } = await loadClubSeason();
  const table = league ? await getLeagueTableQuick(league.competition, 10_000) : null;
  return (
    <ClubShell path="/club/clasificacion">
      <JsonLd data={[breadcrumbLd("Clasificación", "/club/clasificacion")]} />
      <main className="relative mx-auto w-full max-w-3xl px-4 pb-10 pt-8 sm:px-5">
        <h1 className="sport text-4xl font-black leading-[0.95] sm:text-6xl">Clasificación</h1>
        {table && league ? (
          <div className="mt-6 rounded-3xl bg-gris p-1.5 pb-3 text-negro sm:p-4"><StandingsTable table={table} us={league.team} rivals={rivals} /></div>
        ) : (
          <div className="mt-6 rounded-2xl bg-white/[0.08] px-5 py-6 ring-1 ring-white/15">
            <p className="text-white/90">Ahora mismo no podemos leer la clasificación. Prueba dentro de un rato{league ? " o mírala en la web de la liga" : ""}.</p>
            {league && <a href={`https://www.futormes.com/mod/soccer/situation.aspx?itm=${league.competition}`} target="_blank" rel="noopener" className="mt-2 inline-block py-1 font-bold text-dorado underline underline-offset-4">Abrir la web de la liga</a>}
          </div>
        )}
        <Link href="/club/partidos" prefetch={false} className="btn-primary mt-8 w-full justify-center"><CalendarDays size={17} /> Calendario y resultados</Link>
      </main>
    </ClubShell>
  );
}
