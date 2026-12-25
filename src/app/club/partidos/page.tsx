import Link from "next/link";
import { CalendarPlus, MapPin, Trophy } from "lucide-react";
import { CalendarLinks } from "@/components/calendar-links";
import { Crest } from "@/components/matches/crest";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, matchLd, splitSeason, type ClubMatch } from "@/lib/partidos/club-web";
import { SITE_URL } from "@/lib/comun/site";
import { COMPETITION_LABEL, OUTCOME_LABEL, OUTCOME_TONE, hhmm, mapsLink, outcomeOf, record, shortDay, sides, todayMadrid } from "@/lib/partidos/matches";
import { ClubShell } from "../club-shell";
import { clubMetadata, loadClubSeason } from "../club-data";

export const dynamic = "force-dynamic";
export const metadata = clubMetadata("/club/partidos", "Calendario y resultados",
  "Calendario y resultados del Rayo Vallecañas, equipo de fútbol 7 de Salamanca: próximos partidos con día, hora y campo, y todos los marcadores de la temporada.");

/** 5.18.0 · Los partidos de la temporada: lo que viene y lo que ya se ha jugado. */
export default async function ClubMatchesPage({ searchParams }: { searchParams: Promise<{ calendario?: string }> }) {
  // 5.40.0 · Desde «Al calendario» de la portada se llega con el desplegable abierto
  const openCalendar = !!(await searchParams).calendario;
  const { season, matches } = await loadClubSeason();
  const { coming, played } = splitSeason(matches);
  const league = record(played.filter((m) => m.competition === "league"));
  const today = todayMadrid();
  return (
    <ClubShell path="/club/partidos">
      <JsonLd data={[breadcrumbLd("Calendario y resultados", "/club/partidos"), ...coming.filter((m) => m.status === "scheduled" && m.match_date >= today).map(matchLd).filter((x) => !!x)]} />
      <main className="relative mx-auto w-full max-w-3xl px-4 pb-10 pt-8 sm:px-5">
        <h1 className="sport text-4xl font-black leading-[0.95] sm:text-6xl">Calendario y <span className="text-dorado">resultados</span></h1>
        {season && <p className="mt-2 text-white/80">Temporada {season}</p>}

        {league.played > 0 && (
          <dl className="mt-6 grid grid-cols-4 divide-x divide-white/15 rounded-2xl bg-white/[0.08] py-3 text-center ring-1 ring-white/15">
            {([["Jugados", league.played], ["Ganados", league.W], ["Empatados", league.D], ["Perdidos", league.L]] as const).map(([label, n]) => (
              <div key={label} className="flex flex-col-reverse px-1">
                <dt className="text-xs text-white/75">{label}</dt>
                <dd className="sport text-3xl font-black leading-none tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
        )}

        <section className="mt-9">
          <h2 className="sport text-2xl font-black">Próximos partidos</h2>
          {coming.length ? <List rows={coming} today={today} /> : <p className="mt-2 text-white/80">Ahora mismo no hay ninguno en el calendario. En cuanto se sepa, saldrá aquí.</p>}
        </section>

        {/* 5.28.0 · La afición se suscribe una vez y los partidos le salen en su calendario (club/calendario.ics) */}
        <details id="calendario" open={openCalendar} className="group mt-6 scroll-mt-4 rounded-2xl bg-white/[0.08] ring-1 ring-white/15">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
            <CalendarPlus size={24} aria-hidden className="shrink-0 text-dorado" />
            <span className="flex-1">
              <span className="block font-bold">Llévate los partidos a tu calendario</span>
              <span className="block text-sm text-white/75">Si cambia el día o la hora, se cambia solo</span>
            </span>
            <span aria-hidden className="text-dorado transition-transform duration-200 group-open:rotate-90">→</span>
          </summary>
          <div className="space-y-3 px-4 pb-4">
            <CalendarLinks dark url={`${SITE_URL}/club/calendario.ics`} />
            <p className="text-xs text-white/75">Solo hay que hacerlo una vez. Google tarda unas horas en poner al día los cambios; el iPhone, menos.</p>
          </div>
        </details>

        {played.length > 0 && (
          <section className="mt-9">
            <h2 className="sport text-2xl font-black">Resultados</h2>
            <List rows={played} today={today} />
          </section>
        )}

        <Link href="/club/clasificacion" prefetch={false} className="btn-primary mt-8 w-full justify-center"><Trophy size={17} /> Ver la clasificación</Link>
      </main>
    </ClubShell>
  );
}

function List({ rows, today }: { rows: ClubMatch[]; today: string }) {
  return (
    <ol className="mt-3 space-y-2">
      {rows.map((m) => <li key={`${m.match_date}-${m.kickoff}-${m.rival.name}`}><Line m={m} today={today} /></li>)}
    </ol>
  );
}

/** Un partido con los dos equipos por su nombre, el de casa arriba: quien viene de fuera no conoce las siglas. */
function Line({ m, today }: { m: ClubMatch; today: string }) {
  const o = outcomeOf(m);
  const link = m.status === "scheduled" && m.match_date >= today ? mapsLink(m) : null;
  const status = m.status === "postponed" ? "Aplazado" : m.status === "scheduled" ? (m.match_date < today ? "Falta el resultado" : hhmm(m.kickoff) ?? "Sin hora") : null;
  return (
    <article className="rounded-2xl bg-white/[0.08] px-4 py-3 ring-1 ring-white/15">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p className="font-bold text-dorado"><time dateTime={m.match_date} className="inline-block first-letter:uppercase">{shortDay(m.match_date)}</time></p>
        <p className="text-right text-white/75">{[COMPETITION_LABEL[m.competition], m.round].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {sides(m, m.rival).map((t) => (
            <p key={t.us ? "us" : "rival"} className="flex items-center gap-2.5">
              <Crest us={t.us} rival={t.us ? null : m.rival} size={26} className="shrink-0" />
              <span className={`min-w-0 flex-1 break-words leading-tight ${t.us ? "font-bold" : "text-white/90"}`}>{t.name}</span>
              {o && <span className="sport shrink-0 text-2xl font-black leading-none tabular-nums">{t.goals}</span>}
            </p>
          ))}
        </div>
        {o && <span className={`sport inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-black ${OUTCOME_TONE[o]}`} title={OUTCOME_LABEL[o].long}><span aria-hidden>{OUTCOME_LABEL[o].short}</span><span className="sr-only">{OUTCOME_LABEL[o].long}</span></span>}
        {status && <span className={`sport shrink-0 rounded-lg px-2.5 py-1.5 text-center font-black leading-none ${m.status === "scheduled" && m.kickoff && m.match_date >= today ? "bg-rojo text-xl" : "bg-white/10 text-sm text-white/85"}`}>{status}</span>}
      </div>
      {!o && m.venue && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-white/80">
          <MapPin size={15} aria-hidden className="shrink-0 text-dorado" />
          {link ? <a href={link} target="_blank" rel="noopener" className="inline-block py-1 underline underline-offset-4 hover:text-dorado">{m.venue}</a> : m.venue}
        </p>
      )}
    </article>
  );
}
