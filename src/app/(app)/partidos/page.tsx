import Link from "next/link";
import { BarChart3, CalendarDays, Lock, Plus, Trophy } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { fetchAllMatches, fetchMatchSeasons, fetchMatches } from "@/lib/partidos/match-queries";
import { monthLabel, record, todayMadrid, type MatchRow } from "@/lib/partidos/matches";
import { matchesWords, searchWords } from "@/lib/comun/search";
import { SearchResultLine, SearchToggle } from "@/components/search-toggle";
import { ALL_LEAGUES, leagueOf, pickLeague } from "@/lib/partidos/league-filter";
import { seasonFromSlug, seasonSlug } from "@/lib/plantilla/squad";
import { Empty, PageHeader } from "@/components/ui";
import { SectionShortcuts } from "@/components/section-shortcuts";
import { MatchLine, Scoreboard } from "@/components/matches/match-bits";
import { LeagueProblem } from "@/components/matches/league-problem";
import type { StoredSummary } from "@/lib/liga/league-status";
import { Suspense } from "react";
import { getForecast, getForecastQuick, getLeagueTableQuick, getTableOrSaved } from "@/lib/liga/league-table";
import { matchRanks, rivalRow, type MatchRanks } from "@/lib/liga/standings";
import { oddsFor } from "@/lib/liga/league-forecast";
import { ForecastLine, MatchOdds } from "@/components/matches/league-forecast";
import { StandingsMini, StandingsTable, type TableRival } from "@/components/matches/league-table";
import { LeagueOutlook } from "@/components/matches/league-outlook";
import type { SupabaseClient } from "@supabase/supabase-js";
import { competitionShort } from "@/lib/temporada/season-summary-queries";
import { cookies } from "next/headers";
import { tablaInocente } from "@/lib/fiestas/fiestas-datos";
import { InocentesSwap } from "@/components/fiesta-eggs";
import { ShareImageButton } from "@/components/matches/share-image";
import { ViewTabs } from "@/components/view-tabs";
import { BoardMessage } from "@/components/board-message";

export const maxDuration = 60;
export const metadata = { title: "Partidos" };

type SP = { temporada?: string; ver?: string; eliminado?: string; liga?: string; q?: string };
type Comp = { competition: string; name: string | null; team: string };

export default async function MatchesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const s = await requirePerm("matches", "read");
  const supabase = await createClient();
  const season = seasonFromSlug(sp.temporada) ?? seasonOf();
  // 4.58.0 · Fuera «Próximos» y «Resultados»: ya se ve todo en el calendario (los enlaces viejos abren el calendario)
  const view = sp.ver === "clasificacion" ? sp.ver : "todos";
  const current = season === seasonOf();
  const leagueP = supabase.from("league_sync").select("competition, team, last_summary").eq("id", 1).maybeSingle<{ competition: string; team: string; last_summary: StoredSummary }>().then((r) => r.data);
  // Clasificación para la posición y los puntos de cada rival (sin esperar más de 2,5 s a la web de la liga)
  const standingsP = leagueP.then((l) => (l?.competition && l.team && current ? getLeagueTableQuick(l.competition) : null));
  // 4.25.0 · Previsión de la liga (para el «¿Ganamos?» del próximo partido)
  const forecastP = leagueP.then((l) => (l?.competition && l.team && current ? getForecastQuick(l.competition, l.team) : null));
  // 4.28.0 · Competiciones de la temporada (Apertura y Clausura), para ver la clasificación de cada una
  const compsP = supabase.from("league_competitions").select("competition, name, team").eq("season", season).order("created_at").returns<Comp[]>().then((r) => r.data ?? []);
  // 4.70.0 · Buscar por rival: en todas las temporadas, sin tildes ni mayúsculas
  const q = (sp.q ?? "").trim().slice(0, 60);
  const words = view === "todos" ? searchWords(q) : [];
  const searching = words.length > 0;
  const [seasonMatches, seasons, league, standings, forecast, comps, allMatches] = await Promise.all([
    fetchMatches(supabase, season),
    fetchMatchSeasons(supabase),
    leagueP,
    standingsP,
    forecastP,
    compsP,
    searching ? fetchAllMatches(supabase) : Promise.resolve(null),
  ]);
  const found = allMatches?.filter((m) => matchesWords(words, m.rival.name, m.rival.short_name)) ?? null;
  const matches = seasonMatches;
  // 5.32.0 · Apertura o Clausura: por defecto, la que está en curso
  const { leagues, selected } = pickLeague(matches, { asked: sp.liga, inCourse: league?.competition, currentSeason: current });
  const inLeague = leagueOf(matches);
  const shown = found ?? (selected ? matches.filter((m) => inLeague(m) === selected) : matches);
  const compName = (id: string) => competitionShort(comps.find((c) => c.competition === id)?.name);
  const ranks = standings && league ? matchRanks(standings.rows, league.team, matches.filter((m) => !m.league_competition || m.league_competition === league.competition), season) : new Map<string, MatchRanks>();

  const today = todayMadrid();
  const next = matches.find((m) => m.status === "scheduled" && m.match_date >= today) ?? null;
  const last = [...matches].reverse().find((m) => m.status === "played") ?? null;

  // Agrupados por mes
  const months: { key: string; label: string; rows: MatchRow[] }[] = [];
  for (const m of shown) {
    const key = m.match_date.slice(0, 7);
    let g = months.find((x) => x.key === key);
    if (!g) months.push((g = { key, label: monthLabel(m.match_date), rows: [] }));
    g.rows.push(m);
  }

  const link = (p: Partial<SP>) => {
    const next = { temporada: seasonSlug(season), ver: view, ...p };
    const qs = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === "ver" && v === "todos")) as [string, string][]);
    return `/partidos?${qs}`;
  };
  // La clasificación de la liga actual y, desde la 4.28.0, la final de las anteriores (también de otras temporadas)
  const tables: Comp[] = [...comps];
  if (league && current && !tables.some((c) => c.competition === league.competition)) tables.push({ competition: league.competition, name: null, team: league.team });
  const withTable = tables.length > 0;
  const tableView = view === "clasificacion" && withTable;
  const shownComp = tables.find((c) => c.competition === sp.liga) ?? tables.find((c) => c.competition === league?.competition) ?? tables.at(-1);
  const finalTable = !!shownComp && shownComp.competition !== league?.competition;
  const canCreate = s.can("matches", "create");
  const hero = current ? next ?? last : last;
  const heroOdds = hero && hero === next && hero.competition === "league" && standings
    ? oddsFor(forecast, rivalRow(standings.rows, hero.rival)?.teamId, hero.match_date)
    : null;

  // 5.38.0 · Con sitio (iPad en horizontal y ordenador), la clasificación va al lado del calendario. Es la tabla que ya se
  // ha pedido para los puestos de los rivales. El Día de los Inocentes no sale: destaparía la broma de la otra pestaña
  const beside = !tableView && !searching && !!standings && !!league && matches.length > 0 && (!selected || selected === league.competition)
    && !(await inocentesHoy());

  return (
    <>
      <PageHeader
        title="Partidos"
        subtitle={<>Temporada <b>{season}</b>{current ? " · actual" : ""}</>}
        actions={canCreate ? <Link href="/partidos/nuevo" className="btn-primary"><Plus size={18} /> Partido</Link> : undefined}
      />
      {s.can("matches", "update") && league?.last_summary && <LeagueProblem summary={league.last_summary} compact />}
      {s.can("matches", "update") && !league && current && (
        <Link href="/partidos/liga" className="mb-4 flex items-center gap-2 rounded-xl bg-dorado/15 px-3 py-2 text-sm font-semibold ring-1 ring-dorado/40 hover:ring-dorado">
          <Trophy size={16} className="text-dorado" /> Conecta la web de la liga para traer el calendario y los resultados solos →
        </Link>
      )}
      {sp.eliminado && <BoardMessage className="mb-4">Partido eliminado del calendario.</BoardMessage>}

      {/* 4.31.2 · Los mismos accesos que en Plantilla, como mucho 4 (Rivales está dentro de Liga). 4.50.1 · La Porra va solo dentro de Estadísticas */}
      <SectionShortcuts label="Más de Partidos" items={[
        { href: `/partidos/estadisticas?temporada=${seasonSlug(season)}`, icon: BarChart3, label: "Estadísticas" },
        { href: "/partidos/capsula", icon: Lock, label: "Cápsula", show: !s.off("capsule") },
        { href: "/partidos/liga", icon: Trophy, label: "Liga", show: s.can("matches", "update") },
      ]} />

      <div className={beside ? "ancho:grid ancho:grid-cols-[minmax(0,1fr)_20rem] ancho:items-start ancho:gap-6 xl:grid-cols-[minmax(0,1fr)_22.5rem]" : ""}>
      <div className="min-w-0">
      {!tableView && !searching && hero && (
        <section className="mb-6">
          <h2 className="sport mb-2 text-xl font-black">{hero === next ? "Próximo partido" : "Último resultado"}</h2>
          <Link href={`/partidos/${hero.id}`} className="block transition hover:-translate-y-0.5"><Scoreboard m={hero} ranks={ranks.get(hero.id)} /></Link>
          {heroOdds && <MatchOdds odds={heroOdds} className="mt-2" />}
        </section>
      )}

      {/* Vista y temporada */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ViewTabs label="Vista" items={([["todos", "Calendario"], ...(withTable ? [["clasificacion", "Clasificación"]] as const : [])] as const)
          .map(([v, label]) => ({ key: v, href: link({ ver: v, liga: comps.some((c) => c.competition === sp.liga) ? sp.liga : undefined }), label, on: view === v }))} />
        {tableView && (
          <ViewTabs label="Competición" items={tables.map((c) => ({ key: c.competition, href: link({ liga: c.competition }), label: competitionShort(c.name), on: c === shownComp }))} />
        )}
        {!tableView && !searching && (
          <ViewTabs label="Liga" items={(leagues.length ? [...leagues, null] : []).map((id) => ({ key: id ?? ALL_LEAGUES, href: link({ liga: id ?? ALL_LEAGUES }), label: id ? compName(id) : "Todas", on: id === selected }))} />
        )}
        {!searching && (
          <ViewTabs label="Temporada" items={seasons.map((t) => ({ key: t, href: link({ temporada: seasonSlug(t) }), label: t, on: t === season }))} />
        )}
        {!tableView && (
          <SearchToggle action="/partidos" value={q} label="Buscar rival" placeholder="Buscar rival"
            hidden={{ temporada: seasonSlug(season) }} clearHref={link({})} />
        )}
      </div>

      {found && (() => {
        const r = record(found);
        return (
          <SearchResultLine clearHref={link({})}>
            {found.length === 1 ? "1 partido" : `${found.length} partidos`} contra «{q}» en todas las temporadas
            {r.played > 0 && <> · <span className="whitespace-nowrap"><b className="text-green-700">{r.W}G</b> <b>{r.D}E</b> <b className="text-rojo">{r.L}P</b></span></>}
          </SearchResultLine>
        );
      })()}
      {tableView ? (
        <Suspense fallback={<div data-rv-carga className="h-96 animate-pulse rounded-2xl bg-white/70 ring-1 ring-black/5" aria-label="Cargando la clasificación" />}>
          {finalTable && <p className="mb-3 text-sm text-negro/70">Clasificación final del <b>{competitionShort(shownComp!.name)}</b>.</p>}
          <FullTable supabase={supabase} competition={shownComp!.competition} team={shownComp!.team} final={finalTable} />
        </Suspense>
      ) : found && found.length === 0 ? (
        <Empty art="whistle" title="Ni rastro">No hay ningún partido contra un rival que se llame así.</Empty>
      ) : matches.length === 0 && !found ? (
        <Empty art="calendar" title="Calendario en blanco">
          Aún no hay partidos en la temporada {season}.{" "}
          {canCreate && <Link href="/partidos/nuevo" className="font-semibold text-rojo">Añade el primero</Link>}
        </Empty>
      ) : (
        <div className="space-y-6">
          {months.map((g) => (
            <section key={g.key}>
              <h3 className="sport mb-2 flex items-center gap-2 text-lg font-black"><CalendarDays size={18} className="text-rojo" /> <span className="inline-block first-letter:uppercase">{g.label}</span></h3>
              <ol className="space-y-2">
                {g.rows.map((m, i) => (
                  <li key={m.id} className="anim-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}><MatchLine m={m} rank={ranks.get(m.id)?.rival} league={!found && !selected && leagues.length && m.league_competition ? compName(m.league_competition) : null} /></li>
                ))}
              </ol>
            </section>
          ))}
          {/* 4.32.4 · todos los partidos en el calendario del móvil (sustituye al botón de cada partido) */}
          {current && !searching && (
            <Link href="/perfil#calendario" className="flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-negro/65 hover:text-rojo">
              <CalendarDays size={16} className="text-rojo" /> Todos los partidos en tu calendario →
            </Link>
          )}
        </div>
      )}
      </div>
      {beside && (
        <aside aria-label="Clasificación" className="hidden ancho:sticky ancho:top-[calc(var(--arriba)+1.5rem)] ancho:block">
          <StandingsMini all table={standings!} us={league!.team} href={link({ ver: "clasificacion" })}
            rivals={[...new Map(matches.map((m) => [m.rival.id, { ...m.rival, ext_id: m.rival.ext_id ?? null }])).values()]} />
        </aside>
      )}
      </div>
    </>
  );
}

/** 4.34.0 · Día de los Inocentes: el Rayo líder hasta que se toca la tabla (?fiesta=inocentes para probar) */
const inocentesHoy = async () => todayMadrid().slice(5) === "12-28" || (await cookies()).get("rv-fiesta")?.value === "inocentes";

type TableProps = { supabase: SupabaseClient; competition: string; team: string; /** 4.28.0 · una liga anterior: sin previsión ni «Lo que queda» */ final?: boolean };

async function tableData({ supabase, competition, team, final }: TableProps) {
  const [table, forecast, rivals] = await Promise.all([
    getTableOrSaved(competition),
    final ? null : getForecast(competition, team),
    supabase.from("rivals").select("name, short_name, color, crest_url, ext_id").not("ext_id", "is", null).returns<TableRival[]>().then((r) => r.data ?? []),
  ]);
  return { table, forecast, rivals };
}

async function FullTable(p: TableProps) {
  const { table, forecast, rivals } = await tableData(p);
  if (!table) {
    return (
      <Empty art="whistle" title="Tiempo muerto">
        Ahora mismo no se puede leer la clasificación de la web de la liga.{" "}
        <a href={`https://www.futormes.com/mod/soccer/situation.aspx?itm=${p.competition}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-rojo">Verla en la web de la liga</a>
      </Empty>
    );
  }
  const inocentes = !p.final && (await inocentesHoy());
  // 4.35.1 · El «¿Subimos?» y la previsión van con la tabla de verdad: debajo de la de broma la destapaban
  const real = (
    <>
      <StandingsTable table={table} us={p.team} rivals={rivals} />
      <div className="mt-3 flex justify-end">
        <ShareImageButton url={`/api/liga/${p.competition}/imagen`} name={`clasificacion-${todayMadrid()}`} title="Imagen de la clasificación" label="Imagen para compartir" />
      </div>
      {forecast && <ForecastLine f={forecast} />}
      {!p.final && <LeagueOutlook table={table} us={p.team} />}
    </>
  );
  return inocentes ? <InocentesSwap fake={<StandingsTable table={{ ...table, rows: tablaInocente(table.rows, p.team) }} us={p.team} rivals={rivals} />}>{real}</InocentesSwap> : real;
}
