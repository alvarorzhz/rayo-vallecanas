import Link from "next/link";
import { requirePerm } from "@/lib/sistema/session";
import { seasonSlug } from "@/lib/plantilla/squad";
import { createClient } from "@/lib/supabase/server";
import { fecha } from "@/lib/comun/format";
import { CalendarCheck, Flag, History, Info, Shield, Trophy } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { FoldCard } from "@/components/squad/fold-card";
import { LEAGUE_DATA } from "@/lib/liga/league-plan";
import { changesText, leagueOver } from "@/lib/liga/league-status";
import { LeagueForm, SyncButton } from "@/components/matches/league-forms";
import { LeagueHealthy, LeagueProblem } from "@/components/matches/league-problem";
import type { StoredSummary } from "@/lib/liga/league-status";
import { findLeagues, runLeagueSync, saveLeague } from "../actions";
import { setLeagueFinished, setSeasonClosed } from "../season-actions";
import { ConfirmAction } from "@/components/matches/season-end-forms";
import { seasonOf } from "@/lib/comun/season";
import { nextSeason } from "@/lib/temporada/off-season";
import { todayMadrid } from "@/lib/partidos/matches";

export const maxDuration = 60;
export const metadata = { title: "Liga" };

type Cfg = { competition: string; competition_name: string | null; team: string; last_synced_at: string | null; last_summary: StoredSummary };
type Past = { competition: string; name: string | null; season: string | null; finished: boolean; last_synced_at: string | null };

export default async function LeaguePage() {
  const s = await requirePerm("matches", "update");
  const supabase = await createClient();
  const season = seasonOf();
  // 4.57.0 · Partidos que quedan por jugar esta temporada (para avisar antes de darla por terminada)
  // 5.20.0 · Todo a la vez (antes, tres consultas en fila); los mandos ya vienen con la sesión
  const [{ count: pendingSeason }, { data: cfg }, { data: past }, { data: tagged }] = await Promise.all([
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("season", season).eq("status", "scheduled").gte("match_date", todayMadrid()),
    supabase.from("league_sync").select("competition, competition_name, team, last_synced_at, last_summary").eq("id", 1).maybeSingle<Cfg>(),
    supabase.from("league_competitions").select("competition, name, season, finished, last_synced_at").order("created_at", { ascending: false }).returns<Past[]>(),
    supabase.from("matches").select("league_competition").not("league_competition", "is", null).returns<{ league_competition: string }[]>(),
  ]);
  const seasonClosed = s.settings.season_closed === season;
  const perLeague = new Map<string, number>();
  for (const m of tagged ?? []) perLeague.set(m.league_competition, (perLeague.get(m.league_competition) ?? 0) + 1);
  const count = cfg ? perLeague.get(cfg.competition) ?? 0 : 0;
  const sum = cfg?.last_summary ?? null;
  const over = leagueOver(sum);
  const next = sum?.next && sum.next.competition !== cfg?.competition ? sum.next : null;
  const current = cfg ? past?.find((c) => c.competition === cfg.competition) ?? null : null;
  return (
    <>
      <PageHeader title="Liga" subtitle="Trae el calendario, los campos, los rivales con su escudo, los resultados y la plantilla de la web de la liga" back={{ href: "/partidos", label: "Partidos" }}
        actions={<Link href="/partidos/rivales" className="btn-ghost"><Shield size={16} /> Rivales y escudos</Link>} />
      {sum && <div className="mb-6"><LeagueProblem summary={sum} /></div>}
      {(over || next) && (
        <section className="mb-6 flex items-start gap-3 rounded-2xl bg-dorado/15 p-4 ring-1 ring-dorado/50" data-testid="league-over">
          <Flag size={22} className="mt-0.5 shrink-0" />
          <div className="min-w-0 space-y-1">
            <p className="font-black">{next ? "Hay liga nueva en futormes" : "Esta competición ha terminado"}</p>
            <p className="text-sm text-negro/80">
              {next
                ? <>El Rayo aparece en <b>{next.name}</b> ({next.matches} {next.matches === 1 ? "partido" : "partidos"}). Ya está escrita abajo: pulsa «Comprobar» y, si es la buena, «Usar esta liga».</>
                : "No nos queda ningún partido por jugar. Cuando futormes publique la siguiente, pulsa «Buscar al Rayo en futormes» o pega su dirección. Cada mañana la app la busca sola y os avisa."}
            </p>
          </div>
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4">
          <h2>Competición</h2>
          {cfg?.competition_name && <p className="sport text-xl font-black">{cfg.competition_name}</p>}
          <LeagueForm action={saveLeague} find={findLeagues} url={cfg ? `https://www.futormes.com/mod/soccer/situation.aspx?itm=${cfg.competition}` : ""} suggest={next?.competition} />
        </section>
        <section className="card space-y-4">
          <h2>Sincronizar</h2>
          {cfg ? (
            <>
              <p className="text-sm text-negro/70">
                {cfg.last_synced_at ? <>Última vez: <b>{fecha(cfg.last_synced_at, true)}</b>. {count} {count === 1 ? "partido viene" : "partidos vienen"} de esta competición.</> : "Esta competición aún no se ha sincronizado."}
              </p>
              {sum?.at && sum.status !== "failed" && (
                <dl className="grid grid-cols-3 gap-2 text-center" data-testid="league-last">
                  {[
                    { k: "Partidos", v: sum.matches != null ? `${sum.played ?? 0}/${sum.matches}` : "–", t: "jugados" },
                    { k: "Jugadores", v: sum.players ?? "–", t: "en la liga" },
                    { k: "Cambios", v: (sum.matchesNew ?? 0) + (sum.matchesUpdated ?? 0) + (sum.rivalsNew ?? 0) + (sum.playersNew ?? 0), t: "la última vez" },
                  ].map((x) => (
                    <div key={x.k} className="rounded-xl bg-gris px-2 py-2">
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-negro/60">{x.k}</dt>
                      <dd className="sport text-xl font-black leading-tight">{x.v}</dd>
                      <dd className="text-xs text-negro/60">{x.t}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {sum?.at && sum.status !== "failed" && <p className="text-xs text-negro/65">Última lectura: {changesText(sum)}.</p>}
              <LeagueHealthy summary={sum} />
              <p className="text-xs text-negro/65" data-testid="league-auto">
                {current?.finished ? "Como esta liga está terminada, la app ya no la lee cada mañana." : "La app se pone al día sola cada mañana. El botón es por si no quieres esperar."}
              </p>
              <SyncButton action={runLeagueSync} className="btn-primary w-full py-3 text-base" />
              <details>
                <summary className="cursor-pointer text-sm font-bold text-negro/65">Qué hace al sincronizar</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-negro/65">
                <li>Se hace solo cada mañana, entre las 8 y las 9 (en verano, entre las 9 y las 10). El día del partido mira más veces, hasta que sale el resultado.</li>
                <li>Añade los partidos nuevos y actualiza fechas, horas, campos y resultados.</li>
                <li>No toca lo que hayáis escrito a mano: observaciones, enlaces del mapa ni partidos amistosos.</li>
                <li>Si cambia un horario o entra un resultado, el equipo recibe el aviso en el móvil.</li>
                <li>Si la web de la liga tarda o falla, cada página se intenta hasta tres veces. Si algo no se puede leer, se guarda lo demás y los gestores reciben un aviso.</li>
                <li>Freno de seguridad: si la web enseña de repente bastantes menos partidos de los que ya había, no se guarda nada.</li>
                <li>Cada lunes la app revisa que la web de la liga se siga entendiendo y, si la competición ha terminado, busca la siguiente.</li>
              </ul>
              </details>
            </>
          ) : (
            <p className="text-sm text-negro/65">Guarda primero la competición.</p>
          )}
        </section>
      </div>

      {/* 4.57.0 · Fin de liga y de temporada: lo que ve el equipo en Inicio mientras no hay partidos */}
      <section className="card mt-6 space-y-5" data-testid="season-end">
        <h2 className="flex items-center gap-2"><Flag size={18} className="text-rojo" /> Fin de liga y de temporada</h2>
        {current && (
          <div className="space-y-2">
            <p className="font-bold">{current.name ?? "La liga actual"}: {current.finished ? "terminada" : "en juego"}</p>
            <p className="text-sm text-negro/70">
              {current.finished
                ? "Mientras no haya partidos de la liga siguiente, Inicio enseña «Cargando la Clausura» con el Wrapped y las cifras de cada jugador."
                : "Se da por terminada sola cuando no queda ningún partido por jugar en futormes. El botón es por si acaso (por ejemplo, un partido aplazado que ya no se va a jugar)."}
            </p>
            {current.finished
              ? <ConfirmAction testId="league-reopen" dark={false} label="Deshacer: la liga sigue" confirm="¿Volver a dar la liga por en juego?" run={setLeagueFinished.bind(null, false)} />
              : <ConfirmAction testId="league-finish" label="Dar por terminada esta liga" confirm="¿Dar por terminada la liga actual?" run={setLeagueFinished.bind(null, true)} />}
          </div>
        )}
        <div className="halfway space-y-2 pt-5">
          <p className="font-bold">Temporada {season}: {seasonClosed ? "terminada" : "en juego"}</p>
          <p className="text-sm text-negro/70">
            {seasonClosed
              ? <>Inicio enseña a todos «Cargando la temporada {nextSeason(season)}», sin nada de la temporada pasada, hasta que haya un partido nuevo programado.</>
              : <>Tras el último partido de la temporada (después de la Clausura, no del Apertura), dala por terminada: Inicio pasa a «Cargando la temporada {nextSeason(season)}» y deja de enseñar la temporada pasada. Si no lo haces, pasa solo el 1 de septiembre.</>}
          </p>
          {!seasonClosed && !!pendingSeason && <p className="text-sm font-semibold text-rojo">Ojo: aún quedan {pendingSeason} {pendingSeason === 1 ? "partido programado" : "partidos programados"} esta temporada. Mientras haya un partido a la vista, Inicio lo sigue enseñando.</p>}
          {s.realRole === "superadmin"
            ? seasonClosed
              ? <ConfirmAction testId="season-reopen" dark={false} label="Deshacer: la temporada sigue" confirm={`¿Volver a abrir la temporada ${season}?`} run={setSeasonClosed.bind(null, false)} />
              : <ConfirmAction testId="season-close" label="Dar la temporada por terminada" confirm={`¿Dar por terminada la temporada ${season}?`} run={setSeasonClosed.bind(null, true)} />
            : <p className="text-xs text-negro/60">Solo un superadministrador puede darla por terminada.</p>}
        </div>
      </section>

      <div className="mt-6" data-testid="league-data">
      <FoldCard title={<><Info size={18} className="text-rojo" /> Qué datos se traen</>}>
        <p className=" text-sm text-negro/70">Todo sale de las páginas públicas de futormes. La app solo lee: nunca escribe nada en la web de la liga.</p>
        <dl className="mt-4 divide-y divide-black/5">
          {LEAGUE_DATA.map((d) => (
            <div key={d.what} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt>
                <span className="font-bold">{d.what}</span>
                <span className="block text-xs text-negro/60">Página: {d.page}</span>
              </dt>
              <dd className="text-sm">
                <span className="block text-negro/85">{d.fields}</span>
                <span className="block text-xs text-negro/65">{d.saved}</span>
              </dd>
            </div>
          ))}
        </dl>
      </FoldCard>
      </div>

      {!!past?.length && (
        <section className="card mt-6" data-testid="league-history">
          <h2 className="flex items-center gap-2"><History size={18} className="text-rojo" /> Competiciones</h2>
          <p className="mt-1 text-sm text-negro/70">Cada partido y cada total de jugador queda guardado con su competición. Cambiar de liga no borra las anteriores.</p>
          <ul className="mt-3 divide-y divide-black/5">
            {past.map((c) => {
              const current = c.competition === cfg?.competition;
              const n = perLeague.get(c.competition) ?? 0;
              return (
                <li key={c.competition} className="flex items-center gap-3 py-2.5">
                  {current ? <Trophy size={18} className="shrink-0 text-dorado" /> : <CalendarCheck size={18} className="shrink-0 text-negro/40" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{c.name ?? `Competición ${c.competition}`}</span>
                    <span className="block text-xs text-negro/65">
                      {[c.season && `Temporada ${c.season}`, `${n} ${n === 1 ? "partido" : "partidos"}`, c.last_synced_at && `leída el ${fecha(c.last_synced_at)}`].filter(Boolean).join(" · ")}
                    </span>
                    {c.season && (
                      <Link href={`/partidos?temporada=${seasonSlug(c.season)}&ver=clasificacion&liga=${c.competition}`} prefetch={false} className="text-xs font-semibold text-rojo">
                        {current ? "Ver clasificación →" : "Ver clasificación final →"}
                      </Link>
                    )}
                  </span>
                  <span className={`badge shrink-0 ${current ? "bg-green-100 text-green-800" : "bg-black/10 text-negro/70"}`}>{current ? (c.finished ? "Actual · terminada" : "Actual") : c.finished ? "Terminada" : "Anterior"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
