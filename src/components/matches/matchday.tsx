import type { Dato } from "@/lib/fiestas/absurdo";
import { DatoAbsurdo } from "@/components/matches/dato-absurdo";
import { CalmLink as Link } from "@/components/calm-link";
import { ArrowRight, CalendarClock, ClipboardCheck, ClipboardList, Flame, MapPin, Megaphone, Radio, Star, Swords, Trophy, Zap } from "lucide-react";
import {
  CLUB_SHORT, COMPETITION_LABEL, hhmm, kickoffDate, longDay, mapsLink, outcomeOf, relativeDay, rivalShort, shortDay, sides, streak,
  type MatchRow,
} from "@/lib/partidos/matches";
import { OVER_TITLE, PHASE_TITLE, matchOverAt, type MatchdayPhase } from "@/lib/partidos/matchday";
import { tally, type CallupRow } from "@/lib/convocatorias/callups";
import { lineOf, shirtName, type Player } from "@/lib/plantilla/squad";
import type { ReportView } from "@/lib/partidos/reports";
import type { MvpBoard } from "@/lib/mvp/mvp";
import { MvpGala } from "@/components/matches/mvp-gala";
import type { GalaInfo } from "@/components/matches/mvp-section";
import { timeLeft } from "@/lib/votaciones/polls";
import { skyOf, weatherTip, type MatchWeather } from "@/lib/partidos/weather";
import { skyScene } from "@/lib/partidos/match-sky";
import { MatchSky } from "@/components/matches/match-sky";
import { Crest } from "@/components/matches/crest";
import { FormStrip, KickoffPending, MatchLine } from "@/components/matches/match-bits";
import { MeetLine, callupOpen } from "@/components/matches/callup-section";
import { LineupPitch } from "@/components/matches/lineup-pitch";
import { ShareImageButton } from "@/components/matches/share-image";
import { Confetti, MatchdayCountdown } from "@/components/matches/matchday-fx";
import { Jersey } from "@/components/squad/jersey";
import { InForm, PreviaTable, Stake } from "@/components/matches/previa";
import type { HotPlayer } from "@/lib/partidos/match-queries";
import type { MatchRanks } from "@/lib/liga/standings";
import { Ball } from "@/components/squad/ball";
import { LiveFeed, LiveScoreBox, LiveWaiter } from "@/components/matches/live-score";
import type { LiveView } from "@/lib/partidos/live-queries";
import { FlipScore } from "@/components/fx/flip-score";
import { Floodlights } from "@/components/fx/floodlights";
import { TvCaptions, TvWipe, type TvCaptionItem } from "@/components/fx/tv-caption";
import { CleanSheet } from "@/components/fx/clean-sheet";
import { DonRayo } from "@/components/news/don-rayo";
import type { PressCues } from "@/lib/noticias/president";
import { FRIENDLY_CARD, FriendlyBackdrop, FriendlyStamp, isFriendly } from "@/components/matches/friendly";

const darkBtn = "btn bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20";

/** 4.37.1 · El partido ya ha acabado pero aún no hay resultado (ni acta en vivo). */
function WaitingResult() {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <p className="sport flex items-center gap-2 text-2xl font-black text-white"><span aria-hidden>⏳</span> Partido terminado</p>
      <p className="text-sm text-white/75">Esperando el acta. En cuanto salga el resultado, lo verás aquí.</p>
    </div>
  );
}

/**
 * Portada de Inicio, siempre dedicada al partido: el próximo en una semana normal (week),
 * la víspera, el día de partido, en juego, el final y el post partido (hasta 24 horas después de acabar).
 */
export function MatchdayHero({ m, phase, greeting, form = [], next = null, weather = null, weatherLine = null, live = null, canLive = false }: {
  m: MatchRow; phase: MatchdayPhase; greeting: string;
  /** En juego: lo apuntado en el acta en vivo (el marcador se va poniendo al día solo). */
  live?: LiveView | null;
  /** Puede llevar el acta en vivo (el día del partido). */
  canLive?: boolean;
  /** Desde la víspera hasta el post partido: el tiempo en Salamanca a la hora del partido (5.35.0: pinta el cielo de la portada). */
  weather?: MatchWeather | null;
  /** 5.35.0 · Cómo se nos da ese tiempo: «Con lluvia no hemos perdido nunca…». */
  weatherLine?: string | null;
  /** Últimos resultados (el más reciente al final), para la racha de la portada en semana normal. */
  form?: MatchRow[];
  /** En el final y el post partido, el siguiente partido (con su convocatoria, si ya está publicada). */
  next?: MatchRow | null;
}) {
  const [a, b] = sides(m, m.rival);
  const o = outcomeOf(m);
  const friendly = isFriendly(m);
  const link = mapsLink(m);
  const time = hhmm(m.kickoff);
  const done = phase === "final" || phase === "post";
  const ahead = phase === "week" || phase === "eve" || phase === "day";
  const run = phase === "week" ? streak(form) : null;
  const when = relativeDay(m.match_date);
  // 4.37.1 · Pasado el tiempo del partido sin resultado, ya no está «En juego»: ha acabado y esperamos el acta
  const overAt = phase === "live" ? matchOverAt(m) : null;
  const over = !!overAt && Date.now() >= overAt.getTime();
  const title = over ? OVER_TITLE : PHASE_TITLE[phase];
  const ticker = [
    title,
    m.is_home ? `${m.rival.name} visita nuestro campo` : `Visitamos a ${m.rival.name}`,
    done ? `${a.name} ${a.goals} - ${b.goals} ${b.name}` : time ? `Pitido inicial ${time}` : longDay(m.match_date),
    ahead && !time ? "Hora por confirmar" : null,
    phase === "week" && when ? when : null,
    run ? `Racha: ${run}` : null,
    next ? `Siguiente: ${next.rival.name}` : null,
    m.venue,
    weather ? `${skyOf(weather).icon} ${weather.temp}°${ahead ? ` · lluvia ${weather.rain}%` : ""}` : null,
    "¡Aúpa Rayo! ⚡",
  ].filter(Boolean) as string[];

  const team = (t: typeof a, side: "left" | "right") => (
    <div className={`flex min-w-0 flex-1 flex-col items-center gap-2 text-center ${side === "left" ? "md-in-left" : "md-in-right"}`}>
      <span className="md-crest"><Crest us={t.us} rival={t.us ? null : m.rival} size={76} /></span>
      <span className="sport block w-full truncate text-xl font-black leading-tight sm:text-3xl ancho:max-xl:text-xl">
        <span className="sm:hidden">{t.us ? CLUB_SHORT : rivalShort(m.rival)}</span>
        <span className="hidden sm:inline">{t.name}</span>
      </span>
    </div>
  );

  return (
    <section aria-label={`${title}: ${a.name} contra ${b.name}`} className={`matchday relative mb-6 overflow-hidden rounded-3xl text-white shadow-2xl ring-1 ${friendly ? FRIENDLY_CARD : "bg-negro ring-dorado/20"}`}>
      {/* 4.58.0 · Amistoso: portada clara de pretemporada en lugar del estadio de noche */}
      {friendly ? <FriendlyBackdrop /> : (
      /* Fondo: focos del estadio, líneas del campo y la franja del Rayo */
      <div aria-hidden className="absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(210,13,23,0.35),transparent_60%)]" />
        {/* 4.71.0 · Los focos se encienden uno a uno la primera vez que se ve cada fase del partido */}
        <Floodlights playKey={`focos:${m.id}:${phase}`} />
        <svg className="absolute inset-x-0 bottom-0 h-1/2 w-full opacity-[0.07]" viewBox="0 0 400 200" preserveAspectRatio="none">
          <g fill="none" stroke="#fff" strokeWidth="2">
            <line x1="0" y1="2" x2="400" y2="2" /><circle cx="200" cy="2" r="60" /><rect x="120" y="140" width="160" height="60" /><rect x="165" y="178" width="70" height="22" />
          </g>
        </svg>
        <div className="franja anim-sweep absolute inset-0 opacity-60" />
      </div>
      )}
      {/* 5.35.0 · El cielo del partido, sobre el estadio */}
      {weather && <MatchSky s={skyScene(weather)} />}
      {done && o === "W" && <Confetti />}

      <div className="relative px-5 pb-4 pt-5 sm:px-8 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="sport text-sm font-bold tracking-[0.15em] text-white/80">{greeting}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.15em]">
            {friendly ? <FriendlyStamp className="mr-1" /> : <span className="rounded bg-rojo px-1.5 py-0.5">{COMPETITION_LABEL[m.competition]}{m.round ? ` · ${m.round}` : ""}</span>}
            <span className="rounded bg-white/10 px-1.5 py-0.5">{m.is_home ? "En casa 🏠" : "Fuera 🚌"}</span>
          </p>
        </div>
        <h1 className="mt-2 text-center">
          <span className={`md-title sport block font-black leading-[0.85] ${phase === "day" || phase === "live" || phase === "final" ? "text-6xl sm:text-8xl ancho:max-xl:text-7xl" : "text-5xl sm:text-7xl ancho:max-xl:text-5xl"}`}>{title}</span>
          <span className="sr-only"> · {a.name} contra {b.name}</span>
        </h1>

        <div className="md-clash mt-5 flex items-center gap-2 sm:gap-6">
          {team(a, "left")}
          <div className="relative flex shrink-0 flex-col items-center">
            <span aria-hidden className="md-impact" />
            {/* 4.71.0 · Duelo de escudos: al chocar, cae un rayo entre los dos */}
            {!done && phase !== "live" && !friendly && <RayoBolt />}
            {done ? (
              <div className="anim-score md-vs flex items-center gap-1.5 rounded-2xl bg-black/70 px-3 py-2 ring-1 ring-dorado/40 sm:px-5">
                <FlipScore matchId={m.id} a={a.goals ?? 0} b={b.goals ?? 0} aClass={a.us && o === "W" ? "text-dorado" : ""} bClass={b.us && o === "W" ? "text-dorado" : ""}
                  digitClass="sport text-5xl font-black tabular-nums leading-none sm:text-7xl" dashClass="sport text-3xl font-black text-white/40 sm:text-5xl" />
              </div>
            ) : phase === "live" && live ? (
              <LiveScoreBox matchId={m.id} initial={live} home={m.is_home} />
            ) : (
              <span className="md-vs sport text-4xl font-black italic text-white sm:text-6xl">VS</span>
            )}
            {done && m.goals_against === 0 && <CleanSheet matchId={m.id} className="mt-2" />}
            {!done && time && phase !== "live" && <span className="sport md-vs mt-1 rounded-md bg-rojo px-2 py-0.5 text-xl font-black leading-none shadow-lg">{time}</span>}
          </div>
          {team(b, "right")}
        </div>

        <div className="mt-5 flex flex-col items-center gap-3">
          {ahead && m.kickoff && <MatchdayCountdown to={kickoffDate(m).toISOString()} />}
          {ahead && !m.kickoff && <KickoffPending m={m} />}
          {(phase === "live" || phase === "day") && !live && !over && <LiveWaiter matchId={m.id} refreshAt={overAt?.toISOString() ?? null} />}
          {phase === "live" && (live ? <LiveFeed matchId={m.id} initial={live} kickoff={m.kickoff ? kickoffDate(m).toISOString() : null} /> : over ? (
            <WaitingResult />
          ) : (
            <p className="sport flex items-center gap-2 text-2xl font-black text-white"><span className="md-live-dot" aria-hidden /> Partido en juego · ¡vamos Rayo!</p>
          ))}
          {done && o && (
            <p className={`sport text-2xl font-black sm:text-3xl ${o === "W" ? "text-dorado" : "text-white/90"}`}>
              {o === "W" ? <><Trophy size={26} className="anim-trophy mr-1 inline" /> ¡Victoria del Rayo!</> : o === "D" ? "Empate. ¡A por la próxima!" : "Derrota. ¡Levantaremos la cabeza!"}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-white/85">
            <span className="ticket-chip"><CalendarClock size={15} className="text-dorado" /> <span className="first-letter:uppercase">{phase === "post" && when ? `${when}, ` : ""}{longDay(m.match_date)}</span></span>
            {m.venue && <span className="inline-flex items-center gap-1.5"><MapPin size={15} className="text-dorado" /> {m.venue}</span>}
          </div>
          {ahead && weather && <WeatherChip w={weather} time={time} line={weatherLine} />}
          {run && <div className="flex items-center gap-2 text-sm font-bold text-white/90"><FormStrip rows={form} label={false} /> <span>🔥 {run}</span></div>}
          {!run && phase === "week" && form.length > 0 && <FormStrip rows={form} />}
          {!done && phase !== "live" && <MeetLine m={m} className="text-white/90" />}
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {canLive && (phase === "day" || phase === "live") && !(over && !live?.started) && (
              <Link href={`/partidos/${m.id}/directo`} className="btn-primary"><Radio size={17} /> {over ? "Cerrar el acta en vivo" : live?.started ? "Seguir el acta en vivo" : "Llevar el acta en vivo"}</Link>
            )}
            {/* 4.66.0 · Pitido final sin directo: el acta express, con el marcador y lo que se sepa */}
            {canLive && phase === "live" && over && !live?.started && (
              <Link href={`/partidos/${m.id}/acta-express`} className="btn-primary"><Zap size={17} /> Acta express</Link>
            )}
            {!done && link && phase !== "live" && <a href={link} target="_blank" rel="noopener" className={canLive && phase === "day" ? darkBtn : "btn-primary"}><MapPin size={17} /> Cómo llegar</a>}
            {done && m.report_saved_at && <ShareImageButton url={`/api/partidos/${m.id}/imagen`} name={`resultado-${m.match_date}.png`} />}
            <Link href={`/partidos/${m.id}`} className={darkBtn}>{done ? <><ClipboardCheck size={17} /> Ver acta</> : <>Ver partido</>}</Link>
          </div>
          {done && next && next.id !== m.id && (
            <Link href={`/partidos/${next.id}`} prefetch={false}
              className="group mt-1 flex w-full max-w-md items-center gap-3 rounded-2xl bg-white/[0.08] px-3 py-2 text-left ring-1 ring-white/15 transition hover:bg-white/15">
              <Crest rival={next.rival} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-dorado">Siguiente partido{callupOpen(next) ? " · convocatoria publicada" : ""}</span>
                <span className="block truncate text-sm font-bold">{next.is_home ? "vs" : "en casa de"} {next.rival.name} · {shortDay(next.match_date)}{next.kickoff ? ` · ${hhmm(next.kickoff)}` : ""}</span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-white/70 transition group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Marcador LED que corre por abajo, como en la banda del estadio */}
      <div aria-hidden className="relative overflow-hidden border-t border-dorado/30 bg-rojo py-1.5">
        <div className="md-ticker sport flex w-max gap-8 whitespace-nowrap text-sm font-black tracking-widest">
          {[0, 1].map((k) => (
            <span key={k} className="flex gap-8">
              {[...ticker, ...ticker].map((t, i) => <span key={i} className="flex items-center gap-8"><span>{t}</span><span className="text-dorado">⚡</span></span>)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/** 4.71.0 · El rayo del choque de escudos (globals.css .md-bolt): cae, destella y se apaga en medio segundo. */
function RayoBolt() {
  return (
    <svg aria-hidden className="md-bolt" viewBox="0 0 60 120" width="60" height="120">
      <path d="M36 0 L10 66 L28 66 L18 120 L52 46 L33 46 L46 0 Z" fill="#ffe38a" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

/** El tiempo en Salamanca a la hora del partido: cielo, temperatura, lluvia y viento. */
function WeatherChip({ w, time, line }: { w: MatchWeather; time: string | null; line: string | null }) {
  const sky = skyOf(w);
  const text = sky.text;
  // De noche y sin nubes, la luna
  const icon = w.night && w.code <= 2 ? "🌙" : sky.icon;
  const at = w.hour && time ? ` a las ${time}` : " ese día";
  const tip = weatherTip(w);
  const wet = w.rain >= 30;
  return (
    <div className="anim-rise flex w-full max-w-md flex-col items-center gap-1.5 rounded-2xl bg-white/[0.08] px-4 py-2.5 ring-1 ring-white/15"
      aria-label={`Tiempo en Salamanca${at}: ${text}, ${w.temp} grados, ${w.rain}% de probabilidad de lluvia`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-dorado">
        El tiempo en Salamanca{at}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2">
          <span aria-hidden className="text-3xl leading-none">{icon}</span>
          <span className="sport text-3xl font-black leading-none tabular-nums">{w.temp}°</span>
          <span className="text-left text-xs leading-tight text-white/80">{text}{w.min != null && w.max != null && <><br />{w.min}° / {w.max}°</>}</span>
        </span>
        <span className={`sport flex items-center gap-1 rounded-lg px-2 py-1 text-lg font-black leading-none ${wet ? "bg-sky-500/25 text-sky-200" : "bg-white/10"}`}>
          <span aria-hidden>☔</span> {w.rain}%<span className="text-xs font-bold text-white/70">lluvia</span>
        </span>
        {w.wind != null && (
          <span className="sport flex items-center gap-1 text-lg font-black leading-none text-white/90">
            <span aria-hidden>💨</span> {w.wind}<span className="text-xs font-bold text-white/70">km/h</span>
          </span>
        )}
      </div>
      {tip && <p className="text-center text-xs text-white/75">{tip}</p>}
      {line && <p className="text-center text-xs font-bold text-dorado">📊 {line}</p>}
    </div>
  );
}

/** 4.71.0 · La etiqueta del rótulo según los goles de cada uno. */
const MULTI: Record<number, string> = { 1: "Gol", 2: "Doblete", 3: "Triplete", 4: "Póker", 5: "Manita" };

type Scorer = { goals: number; number: number | null; position: string; player: Player };

/** Debajo de la portada: tu convocatoria, los convocados y la previa (o el resumen si ya se jugó). */
export function MatchdayDetails({ m, phase, callups, myPlayerId, canEdit, recent, lastH2H, topScorer, report, mvp = null, gala = null, hot = [], ranks = null, stake = null, datos = [], birthday = null, press = null, hitos = null }: {
  m: MatchRow; phase: MatchdayPhase; callups: CallupRow[]; myPlayerId: string | null; canEdit: boolean;
  recent: MatchRow[]; lastH2H: MatchRow | null; topScorer: Scorer | null; report: ReportView | null; mvp?: MvpBoard | null;
  gala?: (GalaInfo & { votes: number; picked: boolean }) | null;
  /** La previa: jugadores en forma, posición de los dos equipos y qué nos jugamos. */
  hot?: HotPlayer[]; ranks?: MatchRanks | null; stake?: string | null;
  /** 4.30.2 · Sorpresa: los datos del Departamento de Estadística Absurda. */
  datos?: Dato[];
  /** 4.35.0 · Partido de cumpleaños: alguien de la plantilla cumple años ese día. */
  birthday?: string | null;
  /** 4.37.0 · Don Rayo calienta el partido: su rueda de prensa de la previa, con voz. */
  press?: { text: string; audioUrl: string; cues: PressCues } | null;
  /** 4.44.0 · Post partido: los hitos, que llegan aparte (con Suspense) y van al final de la tarjeta del partido. */
  hitos?: React.ReactNode;
}) {
  const formRows = [...recent].filter((x) => x.id !== m.id).slice(0, 5).reverse();
  const run = streak(recent);

  if (phase === "final" || phase === "post") {
    const ours = report?.goals.filter((g) => g.scorer) ?? [];
    const myApp = myPlayerId ? report?.appearances.find((x) => x.player_id === myPlayerId) ?? null : null;
    const byScorer = new Map<string, { name: string; n: number }>();
    for (const g of ours) {
      const k = g.scorer!.player_id;
      byScorer.set(k, { name: shirtName(g.scorer!.player), n: (byScorer.get(k)?.n ?? 0) + 1 });
    }
    // 4.71.0 · Rótulo de tele: un rótulo por goleador (doblete, triplete…) y los regalos del rival
    const own = report?.goals.filter((g) => !g.scorer && g.own_goal).length ?? 0;
    const captions: TvCaptionItem[] = [...byScorer.entries()].map(([k, x]) => ({ key: k, tag: `⚽ ${MULTI[x.n] ?? `${x.n} goles`}`, name: x.name }));
    if (own) captions.push({ key: "own", tag: "🎁 Regalo", name: "En propia puerta", extra: own > 1 ? `×${own}` : undefined });
    // 4.44.0 · Todo el post partido en una sola tarjeta: MVP, goles, tu partido y los hitos (que llegan aparte, en `hitos`)
    return (
      <section aria-label="El partido" className="card anim-rise mb-6 space-y-3">
        {mvp?.open ? (
          <Link href={`/partidos/${m.id}#mvp`} className="group -mx-1 flex items-center gap-3 rounded-xl px-1 py-0.5 transition hover:bg-gris/60">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-negro ring-2 ring-dorado"><Star size={22} className="fill-dorado text-dorado" /></span>
            <span className="min-w-0 flex-1">
              <span className="sport block text-xs font-black tracking-widest text-[#6b5410]">VOTACIÓN DEL MVP · {timeLeft(mvp.closes_at).toUpperCase()}</span>
              <span className="block text-sm font-bold">{mvp.my_vote ? "Ya has votado ✓" : "Aún no has votado"} <span className="font-normal text-negro/60">· han votado {mvp.voters} de {mvp.eligible}</span></span>
            </span>
            <span className="shrink-0 text-sm font-bold text-rojo transition group-hover:translate-x-0.5">{mvp.my_vote ? "Cambiar" : "Votar"} →</span>
          </Link>
        ) : report?.mvp ? (
          <TvWipe playKey={`tv-mvp:${m.id}`} className="franja cromo-shine relative -mx-1 flex items-center gap-3 overflow-hidden rounded-xl bg-negro p-3 text-white">
            <span className="relative anim-trophy"><Jersey number={report.mvp.number} goalkeeper={lineOf(report.mvp.position) === "GK"} size={48} /></span>
            <div className="relative min-w-0">
              <p className="sport flex items-center gap-1 text-xs font-black tracking-widest text-dorado"><Star size={13} className="fill-dorado" /> MVP del partido</p>
              <p className="sport truncate text-2xl font-black leading-tight">{shirtName(report.mvp.player)}</p>
            </div>
            {gala && gala.entry.player_id === report.mvp.player_id && <span className="relative ml-auto"><MvpGala matchId={m.id} {...gala} stamp={mvp?.closes_at} dark /></span>}
          </TvWipe>
        ) : (
          <div className="flex items-center gap-3 text-sm text-negro/70">
            <ClipboardCheck size={22} className="shrink-0 text-rojo" />
            <span className="flex-1">{m.report_saved_at ? (mvp ? "La votación del MVP terminó sin ganador: lo decide un gestor." : "El acta ya está, pero sin MVP.") : "Falta el acta: con ella salen los goleadores, la votación del MVP y la imagen para compartir."}</span>
            {canEdit && !m.report_saved_at && <Link href={`/partidos/${m.id}/acta-express`} className="btn-primary shrink-0 px-3 py-1.5 text-sm">Acta express</Link>}
          </div>
        )}
        <div className="halfway pt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-negro/65"><Ball size={14} /> Goles del Rayo</h3>
          {captions.length ? (
            <TvCaptions playKey={`tv-goles:${m.id}`} items={captions} />
          ) : (
            <p className="text-sm text-negro/65">{(m.goals_for ?? 0) === 0 ? "Hoy no hubo goles nuestros." : "Los goleadores salen cuando se guarde el acta."}</p>
          )}
          {formRows.length > 0 && <div className="mt-3 text-negro"><FormStrip rows={[...formRows, m]} /></div>}
        </div>
        {myApp && report && <MyMatchLine app={myApp} report={report} />}
        {hitos}
      </section>
    );
  }

  const published = !!m.callup_published_at;
  const mine = callups.find((r) => r.player_id === myPlayerId) ?? null;
  const t = tally(callups);
  const placed = callups.filter((r) => r.slot != null);
  const going = callups.filter((r) => r.reply !== "no");

  return (
    <div className="mb-6 grid gap-4 lg:max-ancho:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="card anim-rise min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="sport flex items-center gap-2 text-xl font-black"><ClipboardList size={20} className="text-rojo" /> Convocatoria</h2>
          {published && <span className="badge bg-negro text-white">{t.total} convocados · ✅ {t.yes}</span>}
        </div>
        {!published ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gris p-3 text-sm text-negro/75">
            <span>La convocatoria aún no está publicada. Te avisaremos en cuanto salga.</span>
            {canEdit && <Link href={`/partidos/${m.id}/convocatoria`} className="btn-primary px-3 py-1.5 text-sm">Preparar</Link>}
          </div>
        ) : (
          <>
            {!mine && myPlayerId && (
              <p className="flex items-center gap-2 rounded-xl bg-gris p-3 text-sm font-medium"><Megaphone size={18} className="shrink-0 text-rojo" /> Esta vez no vas convocado. ¡A animar desde la banda!</p>
            )}
            {placed.length > 0 ? (
              <LineupPitch compact formation={m.formation} at={(n) => { const r = callups.find((x) => x.slot === n); return r ? { player: r.player, number: r.number } : null; }} />
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {going.map((r, i) => (
                  <li key={r.id} className={`anim-walkout flex items-center gap-2 rounded-xl bg-gris px-2 py-1.5 ${r.player_id === myPlayerId ? "ring-2 ring-dorado" : ""}`} style={{ animationDelay: `${i * 45}ms` }}>
                    <Jersey number={r.number} goalkeeper={lineOf(r.position) === "GK"} size={28} dim={r.reply === "pending"} />
                    <span className="min-w-0 truncate text-sm font-bold">{shirtName(r.player)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="card anim-rise min-w-0 space-y-4" style={{ animationDelay: "80ms" }}>
        <h2 className="sport flex items-center gap-2 text-xl font-black"><Flame size={20} className="text-rojo" /> La previa</h2>
        {birthday && (
          <p className="flex items-start gap-2 rounded-xl bg-dorado/15 p-3 text-sm font-semibold ring-1 ring-dorado/40">
            <span aria-hidden className="text-lg leading-none">🎂</span>
            <span><b className="sport font-black uppercase tracking-wide text-negro">Partido de cumpleaños.</b> {birthday}</span>
          </p>
        )}
        {stake && <Stake text={stake} />}
        {press && <DonRayo key={press.audioUrl} text={press.text} audioUrl={press.audioUrl} cues={press.cues} score={null} previa />}
        {ranks ? <PreviaTable ranks={ranks} m={m} /> : formRows.length > 0 && (
          <div>
            <FormStrip rows={formRows} />
            {run && <p className="mt-1 text-sm font-bold text-negro/75">🔥 {run}</p>}
          </div>
        )}
        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-negro/65"><Swords size={14} /> Última vez contra {m.rival.name}</h3>
          {lastH2H ? <MatchLine m={lastH2H} /> : <p className="text-sm text-negro/65">Primer enfrentamiento (en la app). ¡A estrenarnos con victoria!</p>}
        </div>
        <InForm hot={hot} top={topScorer} />
        <DatoAbsurdo datos={datos} />
      </section>
    </div>
  );
}


/** «Tu partido» (4.44.0: en una línea dentro de la tarjeta del partido): lo que hizo el usuario según el acta. */
function MyMatchLine({ app, report }: { app: ReportView["appearances"][number]; report: ReportView }) {
  const goals = report.goals.filter((g) => g.scorer_id === app.player_id).length;
  const assists = report.goals.filter((g) => g.assist_id === app.player_id).length;
  const mvp = report.mvp?.player_id === app.player_id;
  const keeper = app.goalkeeper || lineOf(app.position) === "GK";
  const facts = app.goalkeeper
    ? `${app.conceded} encajado${app.conceded === 1 ? "" : "s"}`
    : `${goals} gol${goals === 1 ? "" : "es"} · ${assists} asist.`;
  const cards = [app.yellows > 0 && `🟨${app.yellows > 1 ? ` ×${app.yellows}` : ""}`, app.red && "🟥"].filter(Boolean).join(" ");
  const line = mvp ? "¡Fuiste el MVP! 🌟"
    : goals > 1 ? `¡${goals} goles tuyos! ⚽` : goals === 1 ? "¡Marcaste! ⚽"
    : assists ? "Diste una asistencia 🎯"
    : app.goalkeeper && app.conceded === 0 ? "¡Portería a cero! 🧤" : "Gracias por dejarte la piel 💪";
  return (
    <div className="flex items-center gap-3 halfway pt-4">
      <Jersey number={app.number} goalkeeper={keeper} size={34} />
      <div className="min-w-0 flex-1">
        <h3 className="text-xs font-bold uppercase tracking-wider text-negro/65">Tu partido</h3>
        <p className="text-sm"><b className="sport text-base">{facts}</b>{cards ? <span className="ml-1.5">{cards}</span> : null} · {line}</p>
      </div>
    </div>
  );
}
