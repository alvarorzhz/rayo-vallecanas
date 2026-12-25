import { cookies } from "next/headers";
import { CalmLink as Link } from "@/components/calm-link";
import { Suspense } from "react";
import { Award, ShoppingCart, Ticket } from "lucide-react";
import { fetchCallups, fetchMatchday, fetchMatchdayFocus, fetchMatchdayPreview, fetchMyPlayerId, fetchPlayerLog, fetchReport } from "@/lib/partidos/match-queries";
import { MatchdayDetails, MatchdayHero } from "@/components/matches/matchday";
import { PostMatchBoard, PostMatchHitos } from "@/components/matches/post-match";
import { ensurePreviaPress, readPreviaPress } from "@/lib/noticias/previa-press";
import { fetchMatchWeather } from "@/lib/partidos/weather";
import { playedAsWeather } from "@/lib/partidos/weather-history";
import { fetchPlayedWeather, fetchPreviaWeatherLine } from "@/lib/partidos/weather-server";
import { SKY_PREVIEW } from "@/lib/partidos/match-sky";
import { callupOpen } from "@/components/matches/callup-section";
import { OracleEgg } from "@/components/matches/oracle-egg";
import { fetchMyOracle, fetchPorra, preloadPorra } from "@/lib/partidos/porra-queries";
import { porraOpen } from "@/lib/partidos/porra";
import { MyStatusLine, TeToca, type TeTocaItem } from "@/components/home/te-toca";
import { Block, Columns } from "@/components/columns";
import { AppBadge } from "@/components/app-badge";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros, fecha } from "@/lib/comun/format";
import { Progress } from "@/components/ui";
import type { Campaign, Summary } from "@/lib/loteria/types";
import { seasonOf } from "@/lib/comun/season";
import { fetchRoster, fetchRosterEntry } from "@/lib/plantilla/squad-queries";
import { form } from "@/lib/partidos/matches";
import { lineOf, shirtName } from "@/lib/plantilla/squad";
import { MySeason } from "@/components/squad/my-season";
import { SponsorStrip } from "@/components/sponsors/showcase";
import { fetchDisplay, type Showcase } from "@/lib/finanzas/sponsors";
import type { Poll } from "@/lib/votaciones/polls";
import { fetchMvpBoard } from "@/lib/mvp/mvp-server";
import { galaFresh } from "@/lib/mvp/mvp";
import { countPublished, fetchMyPendingInterviews, fetchPendingChronicle, fetchPublished } from "@/lib/noticias/news-queries";
import { isFeaturedNow } from "@/lib/noticias/news";
import { HomeFront, HomeLatest } from "@/components/news/home";
import { competitionShort } from "@/lib/temporada/season-summary-queries";
import { fetchLiveView } from "@/lib/partidos/live-queries";
import { birthdays, whenLabel, type BirthdayRow } from "@/lib/plantilla/birthdays";
import { fraseInicial, frasesNavidad, navidadDe } from "@/lib/fiestas/felicitacion";
import { Felicitacion } from "@/components/home/felicitacion";
import { clubYears } from "@/lib/fiestas/anniversary";
import { ClubAnniversary } from "@/components/fx/club-anniversary";
import { BirthdayCard, type BirthdayToday } from "@/components/squad/birthday-card";
import { kickoffDate, todayMadrid } from "@/lib/partidos/matches";
import { canSetLocker, showLocker } from "@/lib/partidos/locker-room";
import { LockerRoomCard } from "@/components/matches/locker-room";
import { actaPending } from "@/lib/partidos/acta-express";
import { after } from "next/server";
import { goalTitle, type SeasonGoal } from "@/lib/temporada/season-goals";
import { checkSeasonGoals } from "@/lib/temporada/season-goals-server";
import { capsuleTick, fetchCapsuleHome } from "@/lib/temporada/capsule-server";
import { untilLabel } from "@/lib/temporada/capsule";
import { fetchGalaHome, galaTick, galaTickDue, galaVoiceTick } from "@/lib/temporada/rayos-oro-server";
import { galaFirst, galaTime, voiceWanted } from "@/lib/temporada/rayos-oro";
import { RayosCard, RayosHero } from "@/components/gala/home-card";
import { ensureBalance, fetchBalanceHome } from "@/lib/temporada/balance-server";
import { BalanceCard } from "@/components/balance/home-card";
import { CapsuleVault } from "@/components/capsule/capsule-vault";
import { datoCumple, type CumpleApp, type TeamGame } from "@/lib/fiestas/absurdo-cumple";
import { birthdayMatchLine } from "@/lib/fiestas/birthday-texts";
import { ensureBirthdayGreeting } from "@/lib/fiestas/birthday-greeting";
import { readCues, splitSentences } from "@/lib/noticias/president";
import { RaffleWinnerCard } from "@/components/lottery/winner-card";
import type { RaffleDraw } from "@/lib/loteria/winner";
import { getLeagueNow, getPersonal } from "@/lib/temporada/league-now";
import { offSeason } from "@/lib/temporada/off-season";
import { TurnOnEnter } from "@/components/relevo/turn-on-enter";
import { diaData, fetchFichaje, fetchGol, fetchHito, fetchTemporada, fetchTurnData, fetchVuelta } from "@/lib/temporada/relevo-server";
import { dayKey, GOAL_KEY, isSigning, milestoneTime, openingKey, seasonKey, seasonOpening, WELCOME_KEY, type TurnData } from "@/lib/temporada/relevo";
import { SeasonLoading } from "@/components/home/season-loading";


export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string; fiesta?: string; cielo?: string }> }) {
  const { error, fiesta, cielo } = await searchParams;
  const s = await getSession();
  const supabase = await createClient();
  // 4.31.0 · Los apartados apagados desde Gestión → Control → Mandos no salen en Inicio
  const isAdmin = s.can("lottery_admin") && !s.off("lottery");
  const canSell = s.can("lottery_sell", "create") && !s.off("lottery");
  const canNews = s.can("news") && !s.off("news");
  const season = seasonOf();
  const today = todayMadrid();
  const year = Number(today.slice(0, 4));
  const canMatches = s.can("matches");
  const canSquad = s.can("squad");

  // 4.26.0 · Cápsula del tiempo: la gala recién abierta o la invitación a escribir
  const capsuleP = canMatches && !s.off("capsule") ? fetchCapsuleHome(supabase, s.user.id).catch(() => null) : Promise.resolve(null);
  // 5.4.0 · Gala Rayos de Oro: votar, esperar o ver la gala (hasta una semana después)
  const rayosP = canMatches && canSquad && !s.off("polls") ? fetchGalaHome(supabase, s.user.id).catch(() => null) : Promise.resolve(null);
  // 5.12.0 · En el parón o al acabar la liga: Don Rayo hace balance y pone nota al equipo
  const balanceP = canMatches && !s.off("news") ? fetchBalanceHome(supabase).catch(() => null) : Promise.resolve(null);
  // 4.57.0 · ¿Parón? Temporada dada por terminada, partidos oficiales de esta temporada (los amistosos no cuentan) y si la liga actual ha acabado
  // 5.20.0 · La situación de la liga es igual para todos: sale de una caché común (lib/temporada/league-now.ts)
  const leagueP = canMatches ? getLeagueNow(season, today) : Promise.resolve(null);
  // 4.30.2 · Sorpresa de la porra: bola de cristal y mote de «Nostradamus»
  const oracleP = canMatches ? fetchMyOracle(supabase, s.user.id, season).catch(() => null) : Promise.resolve(null);
  // 4.19.0 · Inicio más rápido: todo lo que no depende de nada se pide a la vez (antes iba una consulta detrás de otra)
  // 4.31.5 · Y lo que depende de algo arranca en cuanto llega eso, sin esperar a que acabe toda la primera tanda
  // Campaña activa más reciente visible para el usuario (solo mientras está abierta)
  const campaignP = (async (): Promise<Campaign | null> => {
      if (isAdmin) {
        const { data } = await supabase.from("lottery_campaigns").select("*").eq("status", "active").is("archived_at", null).order("created_at", { ascending: false }).limit(1).returns<Campaign[]>();
        return data?.[0] ?? null;
      }
      if (canSell) {
        const { data } = await supabase
          .from("lottery_campaign_sellers")
          .select("campaign:lottery_campaigns!inner(*)")
          .eq("user_id", s.user.id)
          .eq("campaign.status", "active")
          .limit(1);
        return (data?.[0]?.campaign as unknown as Campaign) ?? null;
      }
      return null;
    })();
  // 4.51.0 · Rifas sorteadas en las últimas 48 h: el número ganador, para todo el equipo
  const drawsP = s.off("lottery") ? Promise.resolve([] as RaffleDraw[])
    : Promise.resolve(supabase.rpc("raffle_draws")).then((r) => (r.data ?? []) as RaffleDraw[], () => [] as RaffleDraw[]);
  // Plantilla de la temporada (de ahí sale también la ficha del propio usuario)
  const rosterP = canSquad ? fetchRoster(supabase, season) : Promise.resolve([] as Awaited<ReturnType<typeof fetchRoster>>);
  // Cumpleaños de la plantilla (solo día y mes)
  const bdayP = canSquad ? supabase.rpc("squad_birthdays", { p_season: season }).then((r) => (r.data ?? []) as BirthdayRow[]) : Promise.resolve([] as BirthdayRow[]);
  // Partidos: el próximo y los últimos resultados
  const matchdayP = canMatches ? Promise.all([fetchMatchday(supabase, 40), fetchMatchdayFocus(supabase)]) : Promise.resolve([null, null] as const);
  const myPlayerIdP = canMatches ? fetchMyPlayerId(supabase, s.user.id) : Promise.resolve(null);

  // El total de noticias solo sale en la portada de una destacada
  const publishedP = canNews ? fetchPublished(supabase, { limit: 6 }) : Promise.resolve([]);

  // Patrocinadores (una línea discreta al final). Si fallan, no salen
  const sponsorsP = Promise.all([fetchDisplay(supabase), supabase.rpc("sponsor_showcase")])
    .then(([display, showcase]) => (display.show_home ? (showcase.data ?? []) as Showcase[] : []), () => [] as Showcase[]);

  // Lo que depende de lo anterior
  const salesP = campaignP.then((campaign) => campaign
    ? Promise.all([
        supabase.rpc("lottery_campaign_summary", { p_campaign_id: campaign.id }),
        supabase.from("lottery_sales").select("quantity, total_cents, paid_cents").eq("campaign_id", campaign.id).eq("seller_id", s.user.id).is("cancelled_at", null),
      ])
    : null);
  // «Tu temporada»: basta con saber cuál es mi ficha (no hace falta esperar a toda la plantilla)
  const myLogP = myPlayerIdP.then((id) => id && canSquad && canMatches ? fetchPlayerLog(supabase, id, season) : []);
  // Cumpleaños de hoy: quién ha felicitado
  const bdayIdsP = Promise.all([rosterP, bdayP]).then(([roster, rows]) => {
    const inSquad = new Set(roster.filter((r) => r.status !== "left").map((r) => r.player_id));
    return birthdays(rows, today).today.map((r) => r.player_id).filter((id) => inSquad.has(id));
  });
  const wishP = bdayIdsP.then((ids) => ids.length ? supabase.rpc("birthday_wishers", { p_players: ids, p_year: year }).then((r) => r.data) : null);
  // 4.35.0 · El día del cumple: la felicitación de Don Rayo y los partidos para el dato absurdo
  const bdayExtraP = bdayIdsP.then((ids) => ids.length ? fetchBirthdayExtras(supabase, ids, year, canMatches) : null);
  // ¿Me han convocado para el próximo partido? También durante el final y el post partido del anterior:
  // la convocatoria de la semana siguiente se publica antes de que se quite el resultado de la portada.
  const callupP = matchdayP.then(async ([matchday, focus]) => {
    // La porra (si está abierta) también va empezando, para que su tarjeta no espere a todo lo demás
    if (!s.off("porra")) for (const m of [matchday?.next, focus?.m]) if (m) preloadPorra(m);
    const afterMatch = !!focus && (focus.phase === "final" || focus.phase === "post") && matchday?.next?.id !== focus.m.id;
    const wantCallup = (!focus || afterMatch) && !!matchday?.next && callupOpen(matchday.next);
    return { afterMatch, nextCallups: wantCallup && matchday?.next ? await fetchCallups(supabase, matchday.next) : null };
  });
  // Especial Matchday: la víspera y el día del partido, Inicio se convierte en la portada del partido
  const mdP = matchdayP.then(([, focus]) => focus
    ? (async () => {
        const final = focus.phase === "final" || focus.phase === "post";
        // 4.37.0 · Don Rayo calienta el partido (la víspera y el mismo día, antes de empezar)
        const wantPress = (focus.phase === "eve" || focus.phase === "day") && !s.off("news");
        // El tiempo en Salamanca a la hora del partido (5.35.0: también durante el partido y después, para el cielo de la portada)
        // Ya jugado, manda el que hizo de verdad en cuanto está guardado
        const weatherP = (final ? fetchPlayedWeather(supabase, focus.m.id).then((w) => (w[0] ? playedAsWeather(w[0]) : null)) : Promise.resolve(null))
          .then((w) => w ?? fetchMatchWeather(focus.m.match_date, focus.m.kickoff));
        const [mvp, callups, preview, report, weather, weatherLine, lv, myPlayerId, press] = await Promise.all([
          // Votación del MVP (si ya toca, hace el recuento antes de leer el acta)
          final ? fetchMvpBoard(supabase, focus.m.id) : Promise.resolve(null),
          final ? Promise.resolve([]) : fetchCallups(supabase, focus.m),
          final ? Promise.resolve({ lastH2H: null, topScorer: null, hot: [], ranks: null, stake: null, dato: null }) : fetchMatchdayPreview(supabase, focus.m),
          final && focus.m.report_saved_at ? fetchReport(supabase, focus.m) : Promise.resolve(null),
          weatherP,
          // 5.35.0 · La previa: cómo se nos ha dado hasta ahora ese tiempo
          focus.phase === "eve" || focus.phase === "day" ? weatherP.then((w) => (w ? fetchPreviaWeatherLine(supabase, w).catch(() => null) : null)) : Promise.resolve(null),
          // Acta en vivo: el marcador sale en la portada en cuanto quien lo lleva da el pitido inicial
          focus.phase === "live" || focus.phase === "day" ? fetchLiveView(supabase, focus.m) : Promise.resolve(null),
          myPlayerIdP,
          wantPress ? readPreviaPress(focus.m.id).catch(() => null) : Promise.resolve(null),
        ]);
        // Si aún no ha hablado, se le pide por detrás (una vez por partido; si falla, se reintenta más tarde)
        if (wantPress && !press) after(() => ensurePreviaPress(focus.m.id).catch(() => null));
        if (mvp?.winner_id) focus.m.mvp_player_id = mvp.winner_id;
        // Gala del MVP: sale sola en Inicio la primera vez tras el recuento
        const galaEntry = mvp?.winner_id && galaFresh(mvp) ? await fetchRosterEntry(supabase, focus.m.season, mvp.winner_id) : null;
        const gala = galaEntry && mvp?.winner_id
          ? { entry: galaEntry, me: s.user.id, rival: `${focus.m.is_home ? "vs" : "en"} ${focus.m.rival.name}`, auto: true, votes: mvp.tally?.[mvp.winner_id] ?? 0, picked: mvp.picked }
          : null;
        const live = lv && (lv.started || (lv.events.length && !lv.old)) ? lv : null;
        return { ...focus, callups, myPlayerId, ...preview, report, weather, weatherLine, mvp, gala, live, press };
      })()
    : null);

  const [campaign, roster, bdayRows, [matchday], board, [news, newsCount, pendingChronicle], league, myInterviews, myPlayerId, goalsWon, sales, myLog, wishData, { afterMatch, nextCallups }, mdRaw, capsuleRaw, oracle] = await Promise.all([
    campaignP, rosterP, bdayP, matchdayP,
    // Votaciones abiertas
    supabase.rpc("poll_board", { p_limit: 10 }),
    // La Voz del Rayo
    canNews
      ? Promise.all([publishedP, publishedP.then((list) => (list.some((a) => isFeaturedNow(a)) ? countPublished(supabase) : 0)), s.can("news", "create") ? fetchPendingChronicle(supabase) : null])
      : Promise.resolve([[], 0, null] as const),
    // ¿Se ha acabado la liga? (el parón y, tres semanas, el acceso a «Tu resumen»)
    leagueP,
    // Entrevistas que me ha mandado la redacción y aún no he entregado
    canNews ? fetchMyPendingInterviews(supabase, s.user.id) : Promise.resolve([]),
    myPlayerIdP,
    // 4.20.0 · Objetivos de temporada cumplidos en los últimos 3 días
    canMatches
      ? supabase.from("season_goals").select("id, season, kind, target, sort, achieved_at").eq("season", season)
          .gte("achieved_at", new Date(Date.now() - 3 * 86_400_000).toISOString()).order("achieved_at", { ascending: false }).returns<SeasonGoal[]>()
          .then((r) => r.data ?? [])
      : Promise.resolve([] as SeasonGoal[]),
    salesP, myLogP, wishP, callupP, mdP, capsuleP, oracleP,
  ]);
  const bdayExtra = await bdayExtraP;
  // 4.57.0 · Parón: en verano (temporada terminada o septiembre sin partidos) no sale nada de la temporada pasada;
  // entre Apertura y Clausura se quedan el Wrapped y el cromo, y el post partido del último mientras dure
  const off = league ? offSeason({ season, closed: s.settings.season_closed, seasonMatches: league.seasonMatches, hasNext: !!matchday?.next, leagueDone: league.done?.name ?? null }) : null;
  const summer = off?.kind === "season";
  // Un amistoso (o torneo) en el parón sí sale, con su previa y su post partido; el último partido de liga no
  const md = summer && mdRaw?.m.competition === "league" ? null : mdRaw;
  const capsule = summer && capsuleRaw?.stage === "open" ? null : capsuleRaw;
  // Entre ligas, el acceso al Wrapped dura todo el hueco (no solo 3 semanas)
  const ended = summer ? null : league?.ended ?? (off?.kind === "league" && league?.done ? { competition: league.done.competition, name: competitionShort(league.done.name) } : null);
  const draws = await drawsP;
  const rayos = await rayosP;
  if (rayos && galaTickDue(rayos.edition, rayos.stage)) after(() => galaTick());
  if (rayos && voiceWanted(rayos.edition)) after(() => galaVoiceTick(rayos.edition));
  // 5.15.1 · Con la gala en Inicio, el balance se aparta: ni tarjeta ni grabación (en su pantalla se sigue viendo)
  const balance = rayos && galaTime(rayos.edition) ? null : await balanceP;
  // La voz se graba una sola vez, por detrás
  if (balance) after(() => ensureBalance(balance));
  const rayosFirst = !!rayos && galaFirst(rayos.edition);
  const rayosCard = rayos && (rayosFirst ? <RayosHero h={rayos} /> : <RayosCard h={rayos} />);
  // Revisa si se ha cumplido algún objetivo (por detrás, sin frenar Inicio)
  if (canMatches) after(() => checkSeasonGoals());
  // Si se acaba de abrir la cápsula, avisa al equipo (por detrás; solo una vez)
  if (capsule?.stage === "open") after(() => capsuleTick());

  const squad = roster.filter((r) => r.status !== "left");
  const me = roster.find((r) => r.player.user_id === s.user.id) ?? null;

  // Cumpleaños: hoy (con las felicitaciones) y los de la próxima semana
  const byId = new Map(squad.map((r) => [r.player_id, r]));
  const bd = birthdays(bdayRows, today);
  const bdaySoon = bd.upcoming.filter((r) => byId.has(r.player_id)).slice(0, 3).map((r) => ({ name: shirtName(byId.get(r.player_id)!.player), when: whenLabel(r.date, r.inDays) }));
  const bdayIds = bd.today.map((r) => r.player_id).filter((id) => byId.has(id));

  let summary: Summary | null = null;
  let mine = { shares: 0, total: 0, paid: 0 };
  if (sales) {
    const [sum, own] = sales;
    summary = sum.data as Summary;
    for (const r of own.data ?? []) mine = { shares: mine.shares + r.quantity, total: mine.total + r.total_cents, paid: mine.paid + r.paid_cents };
  }

  const myCallup = nextCallups?.find((r) => r.player_id === myPlayerId) ?? null;

  let bdayToday: BirthdayToday[] = [];
  if (bdayIds.length) {
    const wishes = (wishData ?? []) as { player_id: string; user_id: string; first_name: string; message?: string | null }[];
    // El nombre de su ficha si es jugador (el apodo con el que le conoce el equipo); si no, el de pila
    const nameOf = new Map<string, string>();
    for (const r of roster) if (r.player.user_id) nameOf.set(r.player.user_id, shirtName(r.player));
    bdayToday = bdayIds.map((id) => {
      const r = byId.get(id)!;
      const mine = wishes.filter((w) => w.player_id === id);
      const name = shirtName(r.player);
      const bday = bd.today.find((x) => x.player_id === id)!;
      const g = bdayExtra?.greetings.get(id);
      // Si aún no tiene la felicitación de Don Rayo (o se quedó sin voz), se intenta por detrás
      if (!g?.audio_url) after(() => ensureBirthdayGreeting(id, year).catch(() => null));
      return {
        playerId: id, name, number: r.number, photo: r.player.photo_url, gk: lineOf(r.position) === "GK",
        isMe: r.player.user_id === s.user.id,
        wishes: mine.map((w) => ({ name: nameOf.get(w.user_id) ?? w.first_name, message: w.message ?? null, mine: w.user_id === s.user.id })),
        wished: mine.some((w) => w.user_id === s.user.id),
        myMessage: mine.find((w) => w.user_id === s.user.id)?.message ?? null,
        dato: bdayExtra?.team
          ? datoCumple({ playerId: id, name, month: bday.month, day: bday.day, year, number: r.number, apps: bdayExtra.apps.get(id) ?? [], team: bdayExtra.team })
          : null,
        greeting: g?.text ? { text: g.text, audioUrl: g.audio_url, cues: g.audio_url ? readCues(g.cues, splitSentences(g.text).length) : null } : null,
      };
    });
  }
  // 4.35.0 · Partido de cumpleaños: alguien de la plantilla cumple el día del partido
  const bdayMatch = md && md.phase !== "final" && md.phase !== "post"
    ? birthdayMatchLine(birthdays(bdayRows, md.m.match_date).today.filter((r) => byId.has(r.player_id)).map((r) => shirtName(byId.get(r.player_id)!.player)), md.m.match_date === today)
    : null;

  const polls = (s.off("polls") ? [] : (board.data ?? []) as Poll[])
    .filter((p) => p.open && p.can_vote)
    // Primero las que aún no has votado (4.43.0: en las de varias opciones el voto va en my_choice)
    .sort((a, b) => Number(a.my_vote !== null || a.my_choice != null) - Number(b.my_vote !== null || b.my_choice != null));

  // 4.44.0 · «Te toca»: lo que espera tu respuesta, junto bajo el partido
  // El partido del que van la convocatoria y la porra: el de la portada la víspera y el día; si no, el siguiente
  const ahead = !!md && !afterMatch && (md.phase === "eve" || md.phase === "day");
  const callupFor = ahead && md && callupOpen(md.m)
    ? (() => { const mine = md.callups.find((c) => c.player_id === md.myPlayerId); return mine ? { m: md.m, mine } : null; })()
    : myCallup && matchday?.next ? { m: matchday.next, mine: myCallup } : null;
  const porraFor = ahead && md ? md.m : (!md || afterMatch) ? matchday?.next ?? null : null;
  const porraBoard = porraFor && porraOpen(porraFor) && canMatches && !s.off("porra")
    ? await fetchPorra(supabase, porraFor, s.user.id).catch(() => null) : null;
  const unvoted = polls.filter((p) => p.my_vote === null && p.my_choice == null);
  const toca: TeTocaItem[] = [
    ...(callupFor && callupFor.mine.reply === "pending" ? [{ kind: "callup" as const, ...callupFor }] : []),
    ...(md && (md.phase === "final" || md.phase === "post") && md.mvp?.open && !md.mvp.my_vote
      ? [{ kind: "mvp" as const, m: md.m, closesAt: md.mvp.closes_at, voters: md.mvp.voters, eligible: md.mvp.eligible }] : []),
    ...unvoted.map((p) => ({ kind: "poll" as const, p })),
    ...(porraFor && porraBoard?.open && !porraBoard.mine ? [{ kind: "porra" as const, m: porraFor, count: porraBoard.count }] : []),
    ...myInterviews.map((iv) => ({ kind: "interview" as const, id: iv.id, questions: iv.questions.length, answered: iv.questions.filter((x) => x.a).length })),
  ];
  // 4.66.0 · A quien lleva los partidos: el acta pendiente, la primera de la lista
  if (md && s.can("matches", "update") && actaPending(md.m, md.phase, md.m.kickoff ? kickoffDate(md.m) : null)) toca.unshift({ kind: "acta", m: md.m });
  // Lo ya contestado del próximo partido, en una línea (respuesta a la convocatoria y porra)
  const statusFor = callupFor?.m ?? porraFor;
  const statusLine = statusFor && (callupFor || porraBoard?.mine) ? (
    <MyStatusLine m={statusFor} reply={callupFor && callupFor.m.id === statusFor.id ? callupFor.mine.reply : null}
      porra={porraFor?.id === statusFor.id ? porraBoard?.mine ?? null : null} />
  ) : null;
  // 4.46.0 · El mismo número, en el icono de la app (src/lib/sistema/pending-server.ts lo cuenta igual para el resto de pantallas)
  const teToca = <><AppBadge count={toca.length} /><TeToca items={toca} openPolls={polls.length} />{statusLine}</>;

  // La Voz del Rayo: si hay una noticia destacada (2 días), Inicio se abre como la portada del periódico
  const featured = news.find((a) => isFeaturedNow(a)) ?? null;
  const latest = news[0] && Date.now() - new Date(news[0].published_at ?? 0).getTime() < 14 * 86_400_000 ? news[0] : null;
  const front = featured && <HomeFront lead={featured} others={news.filter((a) => a.id !== featured.id).slice(0, 2)} count={newsCount} />;
  // La víspera y el día del partido manda el Matchday: el periódico va justo debajo
  const matchFirst = !!md && md.phase !== "post";

  const firstName = s.profile.full_name.split(" ")[0];
  const clubAnni = me && me.status !== "left" ? clubYears(me.player.joined_club_on, today) : null;
  // 5.9.0 · Navidad: la felicitación con su cromo (24 y 25 de diciembre)
  const navidad = me && me.status !== "left" ? navidadDe(new Date(), fiesta ?? (await cookies()).get("rv-fiesta")?.value) : null;
  const frases = me && navidad ? frasesNavidad(lineOf(me.position), navidad) : [];
  const greeting = oracle?.nostradamus ? "¡Hola, Nostradamus! 🔮" : `¡Hola, ${firstName}! ⚡`;
  const recentForm = form(matchday?.recent ?? []);
  // 5.31.0 · Animaciones de una sola vez: solo se prepara la más importante de las que toquen y no se hayan visto
  const seen = s.scenesSeen;
  const player = me && me.status !== "left" ? me : null;
  const turn = league?.turn && !summer && league.turn.key !== seen.relevo ? league.turn : null;
  const closing = !!league?.end && (league.end === "auto" || s.settings.season_closed === season) && seen.temporada !== seasonKey(season);
  const opening = !!league && seasonOpening({ start: league.start, hasNext: !!matchday?.next, squad: squad.length }, today) && seen.vuelta !== openingKey(season);
  const playsToday = player && md?.phase === "day" && md.m.match_date === today && md.m.status === "scheduled" && seen.dia !== dayKey(today)
    && md.callups.some((c) => c.player_id === player.player_id && c.reply === "yes") ? md.m : null;
  const scene: (() => Promise<TurnData | null>) | null =
    player && isSigning(player.player.created_at, today) && seen.bienvenida !== WELCOME_KEY ? () => fetchFichaje(supabase, roster, player.player_id, league?.turn?.key ?? null)
    : player && playsToday ? async () => diaData(playsToday, player)
    : closing ? () => fetchTemporada(supabase, season, s.user.id)
    : opening ? () => fetchVuelta(supabase, roster, season, s.user.id)
    : turn ? () => fetchTurnData(supabase, turn, season, s.user.id)
    : player && league?.recentPlayed ? async () => {
        const p = await getPersonal(player.player_id, league.recentPlayed);
        const h = p.milestone && seen.partidos !== `partidos-${p.milestone.step}` ? await fetchHito(supabase, player, p.milestone, today) : null;
        return h ?? (p.goal && seen.gol !== GOAL_KEY && milestoneTime(p.goal, today) ? fetchGol(supabase, player, p.goal) : null);
      }
    : null;

  // 5.35.0 · Ver cada cielo sin esperar a que haga ese tiempo: /?cielo=lluvia, niebla, helada…
  const skyTest = s.profile.role === "superadmin" && cielo ? SKY_PREVIEW[cielo] ?? null : null;
  const sellNow = campaign && campaign.status === "active" && canSell;
  // 5.38.0 · Si no hay nada que poner al lado, el partido se queda con todo el ancho
  const hasSide = toca.length > 0 || polls.length > 0 || !!statusLine || (!rayosFirst && !!rayosCard) || draws.length > 0
    || (!featured && !!(latest || (!summer && pendingChronicle))) || (!!balance && !summer) || bdayToday.length > 0 || !!(me && clubAnni) || bdaySoon.length > 0
    || !!ended || !!capsule || (goalsWon.length > 0 && !summer) || !!(campaign && summary);


  return (
    <>
      {oracle?.oracle && (
        <OracleEgg oracle={oracle.oracle} name={me ? shirtName(me.player) : firstName} photo={me?.player.photo_url ?? s.profile.avatar_url} />
      )}
      {/* 5.30.0 · Animaciones que se ven una vez: fin del Apertura, Clausura, fichaje, primer gol… */}
      {scene && <Suspense fallback={null}><HomeScene load={scene} me={s.user.id} /></Suspense>}
      {error === "permiso" && (
        <div className="mb-4 rounded-xl bg-rojo/10 p-3 text-sm font-medium text-rojo">No tienes permiso para acceder a esa sección.</div>
      )}
      {error === "apagado" && (
        <div className="mb-4 rounded-xl bg-dorado/15 p-3 text-sm font-medium text-negro/80 ring-1 ring-dorado/40">Ese apartado está apagado de momento. Volverá cuando lo encienda un superadministrador.</div>
      )}

      {/* 5.4.0 · Mientras se vota, la gala va bajo el partido. 5.11.0 · El día de la gala abre Inicio, y todo lo demás debajo */}
      {rayosFirst && rayosCard}

      {me && navidad && <Felicitacion entry={me} year={navidad} frases={frases} inicial={fraseInicial(me.player_id, navidad, frases.length)} />}

      {/* 0 · Modo periódico: la noticia destacada abre Inicio (salvo la víspera y el día del partido) */}
      {front && !matchFirst && front}

      {/* 1 · El partido y, al lado si cabe (5.38.0), lo que te toca y las novedades. En el móvil, en el orden de los números */}
      <Columns
        grid={hasSide ? undefined : "ancho:grid-cols-1"}
        main={
          <>
            <Block o={1}>
              {md ? (
                <>
                  <MatchdayHero m={md.m} phase={md.phase} greeting={greeting} form={recentForm} next={afterMatch ? matchday?.next ?? null : null} weather={skyTest ?? md.weather} weatherLine={skyTest ? null : md.weatherLine}
                    live={md.live} canLive={s.can("matches", "update")} />
                  {/* 5.2.0 · El vestuario, a la vista el día del partido */}
                  {(md.phase === "eve" || md.phase === "day" || md.phase === "live") && showLocker(md.m, md.m.match_date === today) && (
                    <LockerRoomCard matchId={md.m.id} room={md.m.locker_room ?? null} className="mb-6"
                      canSet={canSetLocker({ canEdit: s.can("matches", "update"), reply: md.callups.find((c) => c.player_id === md.myPlayerId)?.reply ?? null, status: md.m.status, published: !!md.m.callup_published_at, isToday: md.m.match_date === today })} />
                  )}
                </>
              ) : matchday?.next ? (
                <MatchdayHero m={matchday.next} phase="week" greeting={greeting} form={recentForm} weather={skyTest} />
              ) : off ? (
                <SeasonLoading greeting={greeting} title={off.title} kind={off.kind} />
              ) : (
                <section className="franja-datos relative mb-6 overflow-hidden rounded-3xl bg-negro p-6 text-white shadow-xl sm:p-8">
                  <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.10),transparent_55%)]" />
                  <div className="relative flex items-center gap-4 sm:gap-6">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/escudo.png" alt="Escudo del Rayo Vallecañas" width={84} height={100} className="w-16 shrink-0 drop-shadow-2xl sm:w-20" />
                    <div className="min-w-0">
                      <p className="sport text-sm font-bold tracking-[0.15em] text-dorado">{greeting}</p>
                      <h1 className="sport text-4xl leading-[0.9] font-black sm:text-5xl">Rayo<br className="sm:hidden" /> Vallecañas</h1>
                      <p className="mt-2 text-sm text-white/60">{fecha(new Date())}{s.can("matches") ? " · Sin partidos programados" : ""}</p>
                    </div>
                  </div>
                </section>
              )}
            </Block>
            <Block o={3}>
              {md && (
                <>
                  <MatchdayDetails m={md.m} phase={md.phase} callups={md.callups} myPlayerId={md.myPlayerId} canEdit={s.can("matches", "update")}
                    recent={matchday?.recent ?? []} lastH2H={md.lastH2H} topScorer={md.topScorer} report={md.report} mvp={md.mvp} gala={md.gala}
                    hot={md.hot} ranks={md.ranks} stake={md.stake} dato={md.dato} birthday={bdayMatch} press={md.press}
                    hitos={<Suspense fallback={null}><PostMatchHitos m={md.m} report={md.report} /></Suspense>} />
                  {/* 4.36.0 · Post partido: cómo queda la liga tras la jornada (los hitos van dentro de la tarjeta del partido) */}
                  {(md.phase === "final" || md.phase === "post") && <Suspense fallback={null}><PostMatchBoard m={md.m} report={md.report} hitos={false} /></Suspense>}
                </>
              )}
            </Block>
            <Block o={5}>{front && matchFirst && front}</Block>
            <Block o={7}>
              {/* 2 · Tu ficha: cromo y temporada (fuera tras el partido, mientras el resultado manda en la portada: unas 24 h) */}
              {me && !summer && !(md && (md.phase === "final" || md.phase === "post")) && <MySeason entry={me} squad={squad} log={myLog} season={season} />}
            </Block>
          </>
        }
        side={
          <>
            <Block o={2}>{teToca}</Block>
            <Block o={4}>
              {!rayosFirst && rayosCard}

              {/* 4.51.0 · Número ganador de la rifa (48 h) */}
              {draws.map((r) => <RaffleWinnerCard key={r.id} r={r} />)}
            </Block>
            <Block o={6}>
              {!featured && <HomeLatest a={latest} pending={summer ? null : pendingChronicle} />}

              {balance && !summer && <BalanceCard b={balance} />}

              {/* Cumpleaños */}
              {bdayToday.map((b) => <BirthdayCard key={b.playerId} b={b} year={year} />)}
              {/* 4.50.0 · Aniversario en el club (solo el suyo) */}
              {me && clubAnni && <ClubAnniversary years={clubAnni} since={fecha(me.player.joined_club_on)} firstName={firstName} playKey={`anni:${me.player_id}:${year}`} />}
              {bdaySoon.length > 0 && (
                <p className={`${bdayToday.length ? "-mt-3" : ""} mb-6 flex flex-wrap items-center gap-x-2 text-sm text-negro/70`}>
                  <span aria-hidden>🎈</span> <b className="text-negro">Próximos cumples:</b> {bdaySoon.map((x) => `${x.name} ${x.when}`).join(" · ")}
                </p>
              )}

              {/* Se acabó la liga: el resumen de cada uno */}
              {ended && (
                <Link href={myPlayerId ? `/partidos/resumen/historias?de=c${ended.competition}` : `/partidos/resumen?de=c${ended.competition}`} className="group franja-datos relative mb-6 flex items-center gap-4 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg transition hover:shadow-xl">
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-dorado/15 ring-2 ring-dorado"><Award size={24} className="text-dorado" /></span>
                  <span className="relative min-w-0 flex-1">
                    <span className="sport block text-xs font-black tracking-[0.2em] text-dorado">¡SE ACABÓ EL {ended.name.toUpperCase()}!</span>
                    <span className="sport block text-2xl font-black leading-tight">{myPlayerId ? <>Tu Rayo <span className="text-dorado">Wrapped</span></> : "Mira el resumen"}</span>
                    <span className="block text-sm text-white/75">{myPlayerId ? "Tu temporada en historias: partidos, goles, tu socio de gol, tu mejor partido y tu título." : "Partidos, goles, MVP y el mejor partido de cada uno."}</span>
                  </span>
                  <span className="relative shrink-0 text-sm font-bold text-dorado transition group-hover:translate-x-0.5">→</span>
                </Link>
              )}

              {/* 4.26.0 · Cápsula del tiempo */}
              {capsule && (
                <Link href={capsule.stage === "open" ? `/partidos/capsula/gala?temporada=${capsule.season.replace("/", "-")}` : `/partidos/capsula?temporada=${capsule.season.replace("/", "-")}`}
                  className="group franja-datos relative mb-6 flex items-center gap-4 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg transition hover:shadow-xl">
                  <CapsuleVault state={capsule.stage === "open" ? "open" : "sealed"} size={56} className="relative" />
                  <span className="relative min-w-0 flex-1">
                    <span className="sport block text-xs font-black tracking-[0.2em] text-dorado">CÁPSULA DEL TIEMPO {capsule.season}</span>
                    <span className="sport block text-2xl font-black leading-tight">{capsule.stage === "open" ? "¡Se ha abierto!" : "Deja tu mensaje"}</span>
                    <span className="block text-sm text-white/75">{capsule.stage === "open"
                      ? "Las predicciones y los mensajes de principio de temporada, por fin a la luz."
                      : `Tus predicciones y un mensaje bajo llave hasta final de temporada. Se cierra: ${untilLabel(capsule.writeUntil)}.`}</span>
                  </span>
                  <span className="relative shrink-0 text-sm font-bold text-dorado transition group-hover:translate-x-0.5">→</span>
                </Link>
              )}

              {/* 4.20.0 · Objetivo de temporada cumplido (3 días) */}
              {goalsWon.length > 0 && !summer && (
                <Link href="/partidos/estadisticas#objetivos" className="group relative mb-6 flex items-center gap-4 overflow-hidden rounded-2xl bg-gradient-to-r from-dorado/35 to-dorado/10 p-4 ring-1 ring-dorado/60 transition hover:shadow-lg">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-negro text-2xl" aria-hidden>🎯</span>
                  <span className="min-w-0 flex-1">
                    <span className="sport block text-xs font-black tracking-[0.2em] text-[#6b5410]">¡OBJETIVO CUMPLIDO!</span>
                    <span className="sport block text-2xl font-black leading-tight">{goalTitle(goalsWon[0].kind, goalsWon[0].target)}</span>
                    {goalsWon.length > 1 && <span className="block text-sm text-negro/70">Y {goalsWon.length - 1} más estos días.</span>}
                  </span>
                  <span className="shrink-0 text-sm font-bold text-[#6b5410] transition group-hover:translate-x-0.5">→</span>
                </Link>
              )}
            </Block>
            <Block o={8}>
              {/* 3 · Lotería o rifa en marcha (solo mientras la campaña está abierta; el resto está en la barra de abajo) */}
              {campaign && summary && (
                <section aria-label="Campaña en marcha" className="mb-6">
                  <div className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
                    <Link href={`/loteria/${campaign.id}`} className="group flex items-center gap-2">
                      <Ticket size={18} className="shrink-0 text-rojo" />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{campaign.name}</span>
                      <span className="shrink-0 text-xs font-bold text-rojo transition group-hover:translate-x-0.5">Ver →</span>
                    </Link>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="sport text-3xl font-black tabular-nums leading-none">{Math.round((summary.sold / Math.max(1, summary.total)) * 100)}%<span className="ml-1.5 text-sm font-bold text-negro/65">vendido</span></span>
                      <span className="text-right text-xs text-negro/65">
                        {isAdmin ? <>Recaudado <b className="text-negro">{euros(summary.paid_cents)}</b></> : <>Tus {campaign.kind === "raffle" ? "números" : "participaciones"}: <b className="text-negro">{mine.shares}</b>{mine.total - mine.paid > 0 && <> · pendiente <b className="text-negro">{euros(mine.total - mine.paid)}</b></>}</>}
                      </span>
                    </div>
                    <Progress value={summary.sold} total={summary.total} />
                    {sellNow && (
                      <Link href={`/loteria/${campaign.id}/vender`} className="btn-primary mt-1 w-full">
                        <ShoppingCart size={18} /> {campaign.kind === "raffle" ? "Nueva venta de rifa" : "Nueva venta de lotería"}
                      </Link>
                    )}
                  </div>
                </section>
              )}
            </Block>
          </>
        }
      />

      <Suspense fallback={null}><HomeSponsors list={sponsorsP} /></Suspense>
    </>
  );
}

/** 5.30.0 · Los datos de la animación llegan por detrás: Inicio no los espera. */
async function HomeScene({ load, me }: { load: () => Promise<TurnData | null>; me: string }) {
  const data = await load().catch((e) => {
    console.error("Animación de Inicio:", e instanceof Error ? e.message : e);
    return null;
  });
  return data && <TurnOnEnter data={data} me={me} />;
}

/**
 * Patrocinadores al pie. 5.20.0 · Se piden con todo lo demás, pero son lo último de la pantalla: si tardan, llegan
 * detrás y no hacen esperar al partido.
 */
async function HomeSponsors({ list }: { list: Promise<Showcase[]> }) {
  return <SponsorStrip sponsors={await list} />;
}

/** 4.35.0 · Lo que hace falta el día del cumple: la felicitación de Don Rayo y, para el dato absurdo, sus partidos y los del Rayo. */
async function fetchBirthdayExtras(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[], year: number, canMatches: boolean) {
  const [{ data: gs }, apps, goals, team] = await Promise.all([
    supabase.from("birthday_greetings").select("player_id, text, audio_url, cues").in("player_id", ids).eq("year", year)
      .returns<{ player_id: string; text: string | null; audio_url: string | null; cues: unknown }[]>(),
    canMatches
      ? supabase.from("match_appearances").select("player_id, match_id, match:matches!inner(match_date, status, mvp_player_id)").in("player_id", ids).eq("match.status", "played")
          .returns<{ player_id: string; match_id: string; match: { match_date: string; mvp_player_id: string | null } }[]>().then((r) => r.data ?? [])
      : Promise.resolve([]),
    canMatches
      ? supabase.from("match_goals").select("match_id, scorer_id, assist_id").or(`scorer_id.in.(${ids.join(",")}),assist_id.in.(${ids.join(",")})`)
          .returns<{ match_id: string; scorer_id: string | null; assist_id: string | null }[]>().then((r) => r.data ?? [])
      : Promise.resolve([]),
    canMatches
      ? supabase.from("matches").select("match_date, goals_for, goals_against").eq("status", "played").not("goals_for", "is", null).not("goals_against", "is", null)
          .order("match_date", { ascending: false }).limit(200)
          .returns<{ match_date: string; goals_for: number; goals_against: number }[]>().then((r) => r.data ?? null)
      : Promise.resolve(null),
  ]);
  const byPlayer = new Map<string, CumpleApp[]>();
  for (const a of apps) {
    const mine = goals.filter((g) => g.match_id === a.match_id);
    byPlayer.set(a.player_id, [...(byPlayer.get(a.player_id) ?? []), {
      date: a.match.match_date,
      goals: mine.filter((g) => g.scorer_id === a.player_id).length,
      assists: mine.filter((g) => g.assist_id === a.player_id).length,
      mvp: a.match.mvp_player_id === a.player_id,
    }]);
  }
  return {
    greetings: new Map((gs ?? []).map((g) => [g.player_id, g])),
    apps: byPlayer,
    team: team ? team.map((m): TeamGame => ({ date: m.match_date, gf: m.goals_for, ga: m.goals_against })) : null,
  };
}
