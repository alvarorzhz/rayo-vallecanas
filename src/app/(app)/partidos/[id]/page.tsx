import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { MapPin, Pencil, Radio, Settings2, StickyNote, Swords } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchCallups, fetchMatch, fetchMyPlayerId, fetchReport, fetchReportPool } from "@/lib/partidos/match-queries";
import { fetchMvpBoard, fetchRatingBoard } from "@/lib/mvp/mvp-server";
import { galaFresh } from "@/lib/mvp/mvp";
import { fetchRosterEntry } from "@/lib/plantilla/squad-queries";
import {
  COMPETITION_LABEL, MATCH_STATUS_LABEL, hhmm, kickoffPending, longDay, mapsLink, record, todayMadrid,
  type MatchRow,
} from "@/lib/partidos/matches";
import { seasonSlug } from "@/lib/plantilla/squad";
import { PageHeader } from "@/components/ui";
import { MatchVoiceBox } from "@/components/news/voice-box";
import { Block, Columns } from "@/components/columns";
import { OnlyAt } from "@/components/wide";
import { FoldCard } from "@/components/squad/fold-card";
import { OpenFoldOnHash } from "@/components/squad/fold-hash";
import { MatchLine, Scoreboard } from "@/components/matches/match-bits";
import { DeleteButton, ResultForm, StatusForm } from "@/components/matches/match-forms";
import { Crest } from "@/components/matches/crest";
import { CallupSection, MyCallupCard, callupOpen } from "@/components/matches/callup-section";
import { ReportSection } from "@/components/matches/report-section";
import { PostMatchBoard } from "@/components/matches/post-match";
import { MvpSection } from "@/components/matches/mvp-section";
import { RatingsSection } from "@/components/matches/ratings-section";
import { PorraSection } from "@/components/matches/porra";
import { CallupHistory } from "@/components/matches/callup-history";
import { ShareImages } from "@/components/matches/share-images";
import { callupClosed } from "@/lib/convocatorias/callups";
import { seasonOf } from "@/lib/comun/season";
import { getForecastQuick, getStandings } from "@/lib/liga/league-table";
import { matchRanks, rivalRow } from "@/lib/liga/standings";
import { oddsFor } from "@/lib/liga/league-forecast";
import { MatchOdds } from "@/components/matches/league-forecast";
import { RankDuel } from "@/components/matches/league-table";
import { deleteMatch, saveResult, setMatchStatus } from "../actions";
import { BoardMessage } from "@/components/board-message";
import { LockerRoomCard } from "@/components/matches/locker-room";
import { canSetLocker, showLocker } from "@/lib/partidos/locker-room";
import { fetchPlayedWeather } from "@/lib/partidos/weather-server";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const m = await fetchMatch(supabase, id);
  return { title: m ? `vs ${m.rival.name}` : "Partido" };
}

export default async function MatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string; guardado?: string; convocatoria?: string; acta?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  // El partido se pide a la vez que se comprueban los permisos (la base de datos también los comprueba)
  const [s, m] = await Promise.all([requirePerm("matches", "read"), fetchMatch(supabase, id)]);
  if (!m) notFound();

  // Posición y puntos de los dos equipos (solo partidos de liga de esta temporada aún sin jugar)
  const rankable = m.competition === "league" && m.season === seasonOf() && m.status !== "played" && m.status !== "cancelled";
  const played = m.status === "played";
  // 4.21.1 · Todo a la vez: votación del MVP (y el cromo del ganador), acta, historial, convocatoria…
  const mvpP = played ? fetchMvpBoard(supabase, m.id) : Promise.resolve(null);
  const [mvp, galaEntry, reportFirst, { data: h2hData }, callups, myPlayerId, standings, ratingsAll, weather] = await Promise.all([
    mvpP,
    // Gala del MVP: el cromo del ganador
    mvpP.then((b) => (b?.winner_id ? fetchRosterEntry(supabase, m.season, b.winner_id) : null)),
    played ? fetchReport(supabase, m) : null,
    // Historial contra este rival
    supabase.from("matches").select("*, rival:rivals!inner(*)").eq("rival_id", m.rival_id).neq("id", m.id)
      .order("match_date", { ascending: false }).limit(20).returns<MatchRow[]>(),
    fetchCallups(supabase, m),
    fetchMyPlayerId(supabase, s.user.id),
    // 4.25.0 · con la clasificación, la previsión de la liga (para el «¿Ganamos?»)
    rankable ? getStandings(supabase).then(async (st) => (st ? { ...st, forecast: await getForecastQuick(st.competition, st.us) } : null)) : null,
    played ? fetchRatingBoard(supabase, m.id) : null,
    // 5.35.0 · El tiempo que hizo
    played ? fetchPlayedWeather(supabase, m.id) : null,
  ]);
  // Si al abrir la ficha se acaba de hacer el recuento, el acta se vuelve a pedir con el MVP al día
  let report = reportFirst;
  if (mvp?.winner_id && m.mvp_player_id !== mvp.winner_id) {
    m.mvp_player_id = mvp.winner_id;
    report = await fetchReport(supabase, m);
  }
  const ratings = mvp ? ratingsAll : null;
  const ranks = standings ? matchRanks(standings.table.rows, standings.us, [m], m.season).get(m.id) ?? null : null;
  const odds = standings ? oddsFor(standings.forecast, rivalRow(standings.table.rows, m.rival)?.teamId, m.match_date) : null;
  const h2h = h2hData ?? [];
  const h2hRec = record(h2h);
  const mvpPool = report && mvp && mvp.candidates.some((id) => !report.pool.some((p) => p.player_id === id))
    ? await fetchReportPool(supabase, m.season, mvp.candidates)
    : report?.pool ?? [];
  const gala = galaEntry && mvp
    ? { entry: galaEntry, me: s.user.id, rival: `${m.is_home ? "vs" : "en"} ${m.rival.name}`, auto: galaFresh(mvp) }
    : null;

  const canEdit = s.can("matches", "update");
  const link = mapsLink(m);
  const today = todayMadrid();
  // 5.2.0 · El vestuario: el día del partido (o antes, si un gestor ya lo apuntó)
  const lockerShown = showLocker(m, m.match_date === today);
  const mine = callups.find((c) => c.player_id === myPlayerId) ?? null;
  const myReply = mine?.reply ?? null;
  const lockerBy = lockerShown && m.locker_room && m.locker_room_by
    ? (await supabase.from("member_directory").select("full_name").eq("id", m.locker_room_by).maybeSingle()).data?.full_name?.split(" ")[0] ?? null
    : null;
  const canScore = canEdit && m.status !== "cancelled" && (m.status === "played" || m.match_date <= today);

  return (
    <>
      <PageHeader
        title={`${m.is_home ? "Rayo Vallecañas vs" : ""} ${m.rival.name}${m.is_home ? "" : " vs Rayo Vallecañas"}`.trim()}
        subtitle={<><span className="inline-block first-letter:uppercase">{longDay(m.match_date)}</span>{m.kickoff ? ` · ${hhmm(m.kickoff)}` : kickoffPending(m, today) ? " · Hora por confirmar" : ""} · {COMPETITION_LABEL[m.competition]}{m.round ? ` · ${m.round}` : ""} · {MATCH_STATUS_LABEL[m.status]}</>}
        back={{ href: `/partidos?temporada=${seasonSlug(m.season)}`, label: "Partidos" }}
        actions={<>
          {canEdit && <Link href={`/partidos/${m.id}/editar`} className="btn-dark"><Pencil size={18} /> Editar</Link>}
        </>}
      />
      {sp.nuevo && <BoardMessage className="mb-4">¡Partido añadido al calendario!</BoardMessage>}
      {sp.acta && <BoardMessage className="mb-4">Acta guardada. Las estadísticas ya están al día.</BoardMessage>}
      {sp.convocatoria && <BoardMessage className="mb-4">{sp.convocatoria === "publicada" ? "¡Convocatoria publicada! Los convocados ya pueden contestar." : "Convocatoria guardada."}</BoardMessage>}
      {sp.guardado && <BoardMessage className="mb-4">Cambios guardados.</BoardMessage>}

      <OpenFoldOnHash />
      {/* 5.38.0 · A la izquierda, lo que se lee del partido; a la derecha, lo tuyo y lo demás. En el móvil, en el orden de los números */}
      <Columns
        gap="gap-6"
        main={
          <>
            <Block o={1}>
              <div className="space-y-3">
                <Scoreboard m={m} ranks={ranks} weather={weather?.[0] ?? null} />
                {/* 4.38.9 · Lo único de «Dónde y cuándo» que no sale ya en el marcador: cómo llegar y las notas */}
                {!played && link && <a href={link} target="_blank" rel="noopener" className="btn-primary w-full justify-center sm:w-auto"><MapPin size={16} /> Cómo llegar a {m.venue ?? "el campo"}</a>}
                {m.notes && (
                  <p className="flex gap-2 rounded-xl bg-white p-3 text-sm shadow-sm ring-1 ring-black/5"><StickyNote size={16} className="mt-0.5 shrink-0 text-dorado" /> <span className="whitespace-pre-line">{m.notes}</span></p>
                )}
                {lockerShown && (
                  <LockerRoomCard matchId={m.id} room={m.locker_room ?? null} by={lockerBy}
                    canSet={canSetLocker({ canEdit, reply: myReply, status: m.status, published: !!m.callup_published_at, isToday: m.match_date === today })} />
                )}
              </div>
            </Block>
            {/* 5.45.0 · Lo que ha contado La Voz de este partido */}
            {s.can("news") && !s.off("news") && <Block o={1}><Suspense fallback={null}><MatchVoiceBox matchId={m.id} /></Suspense></Block>}
            <Block o={4}>
              {m.status === "played" && <MvpSection m={m} board={mvp} pool={mvpPool} canEdit={canEdit} canClose={s.profile.role === "superadmin"} gala={gala} />}
            </Block>
            <Block o={5}>
              {m.status === "played" && <RatingsSection m={m} board={ratings} mvp={mvp} pool={mvpPool} />}
            </Block>
            <Block o={6}>
              {report && <ReportSection m={m} report={report} canEdit={canEdit} hideMvp={!!mvp} />}
            </Block>
            <Block o={8}>
              {callupClosed(m)
                ? <CallupHistory m={m} rows={callups} report={report} myPlayerId={myPlayerId} />
                : <CallupSection m={m} rows={callups} myPlayerId={myPlayerId} canEdit={canEdit} />}
            </Block>
          </>
        }
        side={
          <>
            <Block o={12} className="ancho:order-first!">
              {canEdit && m.status === "scheduled" && m.match_date === today && (
                <Link href={`/partidos/${m.id}/directo`} className="franja-datos relative flex items-center gap-3 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg transition hover:shadow-xl">
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rojo"><Radio size={22} /></span>
                  <span className="relative min-w-0 flex-1">
                    <span className="sport block text-xl font-black leading-tight">{m.live_started_at ? "Seguir el acta en vivo" : "Llevar el acta en vivo"}</span>
                    <span className="block text-xs text-white/75">Goles y tarjetas desde la banda. El equipo ve el marcador en Inicio y el acta sale hecha.</span>
                  </span>
                </Link>
              )}
            </Block>
            {mine && callupOpen(m) && <OnlyAt wide><MyCallupCard m={m} mine={mine} meet={false} /></OnlyAt>}
            <Block o={2}>
              {odds && <MatchOdds odds={odds} />}
            </Block>
            <Block o={3}>
              {ranks && <RankDuel ranks={ranks} rival={m.rival} href={`/partidos?ver=clasificacion`} />}
            </Block>
            <Block o={7}>
              {/* 4.36.0 · La jornada y los hitos (solo del último partido jugado) */}
              {played && <Suspense fallback={null}><PostMatchBoard m={m} report={report} className="" /></Suspense>}
            </Block>
            <Block o={9}>
              <PorraSection m={m} inlineShown={!callupClosed(m) && callupOpen(m) && !!mine} />
            </Block>
            <Block o={10}>
              <ShareImages m={m} hasCallup={!!m.callup_published_at && callups.some((c) => c.reply === "yes")} />
            </Block>
            <Block o={11}>
              <FoldCard id="rival" open={!played}
                title={<><Swords size={18} className="shrink-0 text-rojo" /> Contra {m.rival.name}</>}
                meta={h2hRec.played > 0 && <span className="text-xs font-bold uppercase tracking-wider text-negro/60">{h2hRec.played} {h2hRec.played === 1 ? "partido" : "partidos"}</span>}>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Crest rival={m.rival} size={44} />
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="truncate font-bold">{m.rival.name}</div>
                      {m.rival.home_venue && <div className="truncate text-xs text-negro/65">Su campo: {m.rival.home_venue}</div>}
                      {m.rival.notes && <div className="mt-1 text-xs text-negro/70">{m.rival.notes}</div>}
                    </div>
                  </div>
                  {h2h.length === 0 ? (
                    <p className="text-sm text-negro/65">Es la primera vez que nos enfrentamos (en la app).</p>
                  ) : (
                    <>
                      {h2hRec.played > 0 && (
                        <div className="flex flex-wrap gap-2 text-sm">
                          <span className="badge bg-green-100 text-green-800">{h2hRec.W} {h2hRec.W === 1 ? "victoria" : "victorias"}</span>
                          <span className="badge bg-black/10 text-negro/70">{h2hRec.D} {h2hRec.D === 1 ? "empate" : "empates"}</span>
                          <span className="badge bg-rojo/10 text-rojo">{h2hRec.L} {h2hRec.L === 1 ? "derrota" : "derrotas"}</span>
                          <span className="badge bg-gris text-negro">Goles {h2hRec.gf}-{h2hRec.ga}</span>
                        </div>
                      )}
                      <ol className="space-y-2">{h2h.slice(0, 5).map((x) => <li key={x.id}><MatchLine m={x} /></li>)}</ol>
                    </>
                  )}
                </div>
              </FoldCard>
            </Block>
            <Block o={13}>
              {/* 4.38.9 · Resultado, aplazar/suspender y eliminar, juntos y plegados (solo gestores) */}
              {(canEdit || s.can("matches", "delete")) && (
                <FoldCard id="gestionar" open={canScore && !played}
                  title={<><Settings2 size={18} className="shrink-0 text-rojo" /> Gestionar el partido</>}>
                  <div className="space-y-5">
                    {canScore && (
                      <div>
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-negro/65">{played ? "Corregir el resultado" : "Resultado final"}</h3>
                        <ResultForm action={saveResult.bind(null, m.id)} match={m} rivalName={m.rival.name} />
                      </div>
                    )}
                    {canEdit && (
                      <div>
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-negro/65">{played ? "Estado" : "Aplazar o cambiar"}</h3>
                        <StatusForm action={setMatchStatus.bind(null, m.id)} match={m} />
                      </div>
                    )}
                    {s.can("matches", "delete") && (played && s.profile.role !== "superadmin" ? (
                      <p className="text-xs text-negro/65">Este partido ya está jugado: solo un superadministrador puede eliminarlo, porque se borraría también su historia.</p>
                    ) : (
                      <DeleteButton action={deleteMatch.bind(null, m.id)} label="Eliminar partido" confirmText={played
                        ? `¿Eliminar el partido contra ${m.rival.name}? Ya está jugado: se borran también su acta, los goles, las tarjetas, el MVP, las notas y la porra, y cambian las estadísticas. No se puede deshacer.`
                        : `¿Eliminar el partido contra ${m.rival.name}? Se borra también su convocatoria. No se puede deshacer.`} />
                    ))}
                  </div>
                </FoldCard>
              )}
            </Block>
          </>
        }
      />
    </>
  );
}
