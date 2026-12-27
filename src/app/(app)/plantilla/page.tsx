import { cookies } from "next/headers";
import { carnavalDe, repartirDisfraces } from "@/lib/fiestas/carnaval";
import { disfrazDe } from "@/components/squad/disfraces";
import { matchesWordsOrNumber, searchWords } from "@/lib/comun/search";
import Link from "next/link";
import { CalendarPlus, Download, FileSpreadsheet, FileText, FolderLock, History, LayoutGrid, List, MoreHorizontal, Shirt, UserPlus } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { fetchHonours, fetchLastMvp, fetchRayoNegro, fetchRoster, fetchSeasons } from "@/lib/plantilla/squad-queries";
import { fetchSuspensions } from "@/lib/partidos/suspension-queries";
import {
  FOOT_LABEL, LINES, LINE_TONE, SQUAD_ORDERS, STATUSES, STATUS_LABEL, STATUS_TONE, POSITION_LABEL,
  fullName, groupByLine, preparingTime, lineFromSlug, lineOf, nextSeason, orderFromSlug, orderRoster, prevSeason, seasonFromSlug, seasonSlug, shirtName, statusFromSlug,
} from "@/lib/plantilla/squad";
import { Empty, PageHeader } from "@/components/ui";
import { FiltersToggle } from "@/components/filters-toggle";
import { SectionShortcuts } from "@/components/section-shortcuts";
import { todayMadrid } from "@/lib/partidos/matches";
import { Armband, PlayerCard, PositionChip, SuspendedCard } from "@/components/squad/player-card";
import { Pitch } from "@/components/squad/pitch";
import { Jersey } from "@/components/squad/jersey";
import { Ball } from "@/components/squad/ball";
import { CountUp } from "@/components/squad/count-up";
import { LeagueNewcomers, type NewcomerItem } from "@/components/squad/league-newcomers";
import { createAdminClient } from "@/lib/supabase/admin";
import { storedNewcomers } from "@/lib/liga/newcomers";
import { madridDay } from "@/lib/comun/dates";
import { ViewTabs } from "@/components/view-tabs";
import { SearchToggle } from "@/components/search-toggle";
import { BoardMessage } from "@/components/board-message";

export const metadata = { title: "Plantilla" };

type SP = { temporada?: string; vista?: string; linea?: string; estado?: string; orden?: string; q?: string; preparada?: string; sindorsal?: string };

export default async function SquadPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const s = await requirePerm("squad", "read");
  const supabase = await createClient();
  const season = seasonFromSlug(sp.temporada) ?? seasonOf();
  const view = sp.vista === "campo" || sp.vista === "lista" ? sp.vista : "cromos";
  const line = lineFromSlug(sp.linea);
  const status = sp.estado === "todos" ? "all" : statusFromSlug(sp.estado);
  // 4.63.0 · Sin tildes ni mayúsculas, y con varias palabras tienen que salir todas («jose 7»); un número es el dorsal justo
  const words = searchWords(sp.q);
  const order = orderFromSlug(sp.orden);

  const canPrivate = s.can("squad_private", "read");
  const in30 = madridDay(new Date(Date.now() + 30 * 864e5));
  const canCreate = s.can("squad", "create");
  const current = season === seasonOf();
  // Nuevos en la liga (4.31.5: a la vez que lo demás; antes iba después): solo para quien puede fichar (la configuración de la liga es de Partidos, se lee en el servidor)
  const newcomersP: PromiseLike<NewcomerItem[]> = canCreate && current
    ? createAdminClient().from("league_sync").select("last_summary").eq("id", 1).maybeSingle()
      .then((r) => storedNewcomers(r.data?.last_summary as Record<string, unknown> | null).newcomers
        .map((n) => ({ extId: n.extId, name: n.name, number: n.number, line: n.line, returning: !!n.playerId, apps: n.apps, goals: n.goals, seenAt: n.seenAt })))
    : Promise.resolve([]);
  const [roster, seasons, stats, docAlerts, lastMvp, newcomers, suspMap, honours, blackSet] = await Promise.all([
    fetchRoster(supabase, season),
    fetchSeasons(supabase),
    supabase.rpc("squad_season_stats", { p_season: season }).then((r) => r.data as { avg_age: number | null; with_birth: number } | null),
    canPrivate
      ? supabase.from("player_documents").select("id", { count: "exact", head: true }).lte("expires_on", in30).then((r) => r.count ?? 0)
      : Promise.resolve(0),
    // «En forma»: el MVP del último partido jugado de la temporada (si ya está elegido)
    fetchLastMvp(supabase, season),
    newcomersP,
    // 4.38.4 · Sancionados: tarjeta roja en el cromo (solo en la temporada en curso)
    current ? fetchSuspensions(supabase) : Promise.resolve(null),
    // 5.3.0 · Cinta de los 10, 50 y 100 partidos y 5.13.0 · Bota de oro (son de ahora: solo en la temporada en curso)
    current ? fetchHonours(supabase, season) : Promise.resolve(null),
    // 5.14.0 · El Rayo Negro (es para siempre: también en las temporadas pasadas)
    fetchRayoNegro(supabase),
  ]);
  const suspLeft = (id: string) => suspMap?.get(id)?.active?.left;
  const ribbonOf = (id: string) => honours?.ribbons.get(id)?.step ?? null;
  const hasBoot = (id: string) => !!honours?.boot?.holders.includes(id);

  // 5.44.0 · Carnaval: cromos disfrazados (solo los de esta temporada)
  const carnaval = current ? carnavalDe(new Date(), (await cookies()).get("rv-fiesta")?.value) : null;
  const disfraces = carnaval ? repartirDisfraces(roster, carnaval) : null;

  const inSquad = roster.filter((r) => r.status !== "left");
  const shown = orderRoster(roster.filter(
    (r) =>
      (status === "all" ? true : status ? r.status === status : r.status !== "left") &&
      (!line || lineOf(r.position) === line) &&
      matchesWordsOrNumber(words, r.number, [fullName(r.player), r.player.nickname]),
  ), order);

  const link = (p: Partial<SP>) => {
    const next = { temporada: seasonSlug(season), vista: view, linea: sp.linea, estado: sp.estado, orden: sp.orden, q: sp.q, ...p };
    const qs = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === "vista" && v === "cromos") && !(k === "orden" && v === "lineas")) as [string, string][]);
    return `/plantilla?${qs}`;
  };
  const hrefFor = (id: string) => `/plantilla/${id}?temporada=${seasonSlug(season)}`;
  const counts = Object.fromEntries(LINES.map((l) => [l.key, inSquad.filter((r) => lineOf(r.position) === l.key).length]));

  // Las herramientas salen en dos sitios (a la vista o en «···»), según el ancho de la pantalla
  const newHref = `/plantilla/nuevo?temporada=${seasonSlug(season)}`;
  const docsHref = docAlerts > 0 ? "/plantilla/documentos?filtro=caducan" : "/plantilla/documentos";
  const prepareHref = `/plantilla/nueva-temporada?desde=${seasonSlug(season)}`;
  const canPrepare = canCreate && current && preparingTime(todayMadrid()) && !seasons.includes(nextSeason(season)) && roster.length > 0;
  const exportLinks = s.can("squad", "update") && roster.length > 0 && (
    <>
      <a href={`/api/plantilla/exportar?temporada=${seasonSlug(season)}&formato=xlsx`} className={MENU_ITEM}><FileSpreadsheet size={16} className="text-green-700" /> Excel de la plantilla</a>
      <a href={`/api/plantilla/exportar?temporada=${seasonSlug(season)}&formato=pdf`} target="_blank" rel="noopener" className={MENU_ITEM}><FileText size={16} className="text-rojo" /> PDF de la plantilla</a>
      {canPrivate && <a href={`/api/plantilla/exportar?temporada=${seasonSlug(season)}&formato=xlsx&datos=1`} className={MENU_ITEM}><FolderLock size={16} /> Excel con datos personales</a>}
    </>
  );
  // Un jugador solo tiene «Historia»: sale como botón, sin menú
  const tools = canPrivate || canCreate || s.can("squad", "update");

  return (
    <>
      {/* relative z-20: los hijos de la página animan con transform y el menú quedaría detrás de lo siguiente */}
      <div className="relative z-20">
        <PageHeader
          title="Plantilla"
          subtitle={<><span className="max-[380px]:hidden">Temporada </span><b>{season}</b>{inSquad.length > 0 && <> · {inSquad.length} {inSquad.length === 1 ? "jugador" : "jugadores"}</>}</>}
          actions={
            <>
              {/* 5.36.1 · Según el ancho: donde caben junto al título (iPad, ordenador), a la vista; en el móvil, recogidas en «···» */}
              <div className="hidden min-[720px]:block">
                <SectionShortcuts inHeader label="Herramientas de la plantilla" items={[
                  { href: newHref, icon: UserPlus, label: "Fichar", show: canCreate },
                  { href: "/plantilla/historia", icon: History, label: "Historia" },
                  { href: docsHref, icon: FolderLock, label: "Documentos", badge: docAlerts, show: canPrivate },
                  { icon: Download, label: "Exportar", menu: exportLinks, show: !!exportLinks },
                  { href: prepareHref, icon: CalendarPlus, label: `Preparar ${nextSeason(season)}`, show: canPrepare },
                ]} />
              </div>
              <div className="min-[720px]:hidden">
                {tools ? (
                  <details className="group relative">
                    <summary aria-label="Más de la plantilla" title="Más de la plantilla"
                      className="relative grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full bg-white text-negro/70 ring-1 ring-black/10 transition hover:text-rojo hover:ring-rojo/40 active:scale-90 group-open:bg-negro group-open:text-white [&::-webkit-details-marker]:hidden">
                      <MoreHorizontal size={20} aria-hidden />
                      {docAlerts > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-xs font-black text-[#080808] ring-2 ring-gris">{docAlerts}</span>}
                    </summary>
                    <nav aria-label="Más de la plantilla" className="anim-rise absolute right-0 top-full z-40 mt-2 w-64 space-y-1 rounded-2xl bg-white p-2 text-left shadow-xl ring-1 ring-black/10">
                      {canCreate && <Link href={newHref} className={MENU_ITEM}><UserPlus size={16} className="text-rojo" /> Fichar</Link>}
                      <Link href="/plantilla/historia" className={MENU_ITEM}><History size={16} /> Historia</Link>
                      {canPrivate && (
                        <Link href={docsHref} className={MENU_ITEM}>
                          <FolderLock size={16} /> Documentos
                          {docAlerts > 0 && <span className="ml-auto rounded-full bg-amber-500 px-2 text-xs font-black text-[#080808]">{docAlerts} por caducar</span>}
                        </Link>
                      )}
                      {canPrepare && <Link href={prepareHref} className={MENU_ITEM}><CalendarPlus size={16} /> Preparar {nextSeason(season)}</Link>}
                      {exportLinks}
                    </nav>
                  </details>
                ) : (
                  <Link href="/plantilla/historia" className="btn-ghost"><History size={16} /> Historia</Link>
                )}
              </div>
            </>
          }
        />
      </div>
      {sp.preparada && (
        <BoardMessage className="mb-4">
          ¡Temporada {season} preparada con {sp.preparada} jugadores!{sp.sindorsal ? ` ${sp.sindorsal} se han quedado sin dorsal porque estaba repetido: pónselo desde su ficha.` : ""} Ahora puedes fichar a los nuevos.
        </BoardMessage>
      )}

      {canCreate && current && <LeagueNewcomers items={newcomers} />}

      {/* 5.33.0 · Una sola fila antes de los cromos: la vista, los filtros recogidos y la lupa */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <ViewTabs label="Vista" items={([["cromos", "Cromos", LayoutGrid], ["campo", "Campo", Shirt], ["lista", "Lista", List]] as const)
          .map(([v, label, Icon]) => ({ key: v, href: link({ vista: v }), label: <><Icon size={15} className="hidden sm:block" /> {label}</>, on: view === v }))} />
        {(view !== "campo" || seasons.length > 1) && (
          <FiltersToggle active={!current || (view !== "campo" && (!!line || !!sp.estado || order !== "lineas"))} className="ml-auto">
            <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
              {view !== "campo" && (
                <>
                  <FilterRow label="Ordenar">
                    {SQUAD_ORDERS.map((o) => <Chip key={o.key} href={link({ orden: o.key })} on={order === o.key}>{o.label}</Chip>)}
                  </FilterRow>
                  <FilterRow label="Línea">
                    <Chip href={link({ linea: undefined })} on={!line}>Todas</Chip>
                    {LINES.map((l) => <Chip key={l.key} href={link({ linea: l.slug })} on={line === l.key} dot={LINE_TONE[l.key].dot}>{l.plural}</Chip>)}
                  </FilterRow>
                  <FilterRow label="Estado">
                    <Chip href={link({ estado: undefined })} on={!status}>En plantilla</Chip>
                    {STATUSES.map((x) => <Chip key={x.key} href={link({ estado: x.slug })} on={status === x.key}>{x.label}</Chip>)}
                    <Chip href={link({ estado: "todos" })} on={status === "all"}>Todos</Chip>
                  </FilterRow>
                </>
              )}
              {seasons.length > 1 && (
                <FilterRow label="Temporada">
                  {seasons.map((t) => <Chip key={t} href={link({ temporada: seasonSlug(t) })} on={t === season}>{t}</Chip>)}
                </FilterRow>
              )}
            </div>
          </FiltersToggle>
        )}
        {/* 4.70.0 · Lupa en vez de barra fija */}
        <SearchToggle action="/plantilla" value={sp.q} label="Buscar jugador" placeholder="Buscar nombre o dorsal" clearHref={link({ q: undefined })}
          className={view !== "campo" || seasons.length > 1 ? "" : "ml-auto"}
          hidden={{ temporada: seasonSlug(season), vista: view !== "cromos" ? view : null, orden: order !== "lineas" ? order : null, linea: sp.linea, estado: sp.estado }} />
      </div>

      {roster.length === 0 ? (
        <Empty art="shirt" title="Vestuario vacío">
          {canCreate ? (
            <>
              Aún no hay jugadores en la temporada {season}.{" "}
              {seasons.includes(prevSeason(season)) ? (
                <Link href={`/plantilla/nueva-temporada?desde=${seasonSlug(prevSeason(season))}`} className="font-semibold text-rojo">Cópiala de la temporada {prevSeason(season)}</Link>
              ) : (
                <Link href={`/plantilla/nuevo?temporada=${seasonSlug(season)}`} className="font-semibold text-rojo">Da de alta al primero</Link>
              )}
              .
            </>
          ) : (
            <>Aún no hay jugadores en la temporada {season}.</>
          )}
        </Empty>
      ) : view === "campo" ? (
        <>
          <Pitch roster={inSquad} hrefFor={hrefFor} />
          <p className="mt-2 text-center text-xs text-negro/65">Cada jugador aparece en su línea. Los lesionados y las bajas temporales salen atenuados.</p>
        </>
      ) : shown.length === 0 ? (
        <Empty art="flag" title="El linier no ve nada">Ningún jugador cumple esos filtros.</Empty>
      ) : view === "lista" ? (
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="table">
            <thead>
              <tr><th className="w-10 text-center">#</th><th>Jugador</th><th>Posición</th><th className="hidden text-center md:table-cell" title="Partidos jugados">PJ</th><th className="hidden text-center md:table-cell" title="Goles">GOL</th><th className="hidden text-center md:table-cell" title="Asistencias">ASI</th><th className="hidden lg:table-cell">Pierna</th><th className="hidden sm:table-cell">Estado</th></tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.id} className="anim-rise hover:bg-gris/60" style={{ animationDelay: `${Math.min(i, 20) * 30}ms` }}>
                  <td className="text-center"><span className="sport text-xl font-black">{r.number ?? "–"}</span></td>
                  <td>
                    <Link href={hrefFor(r.player_id)} className="flex items-center gap-3 font-semibold hover:text-rojo">
                      {r.player.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.player.photo_url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-dorado" />
                      ) : (
                        <span className="shrink-0"><Jersey number={r.number} goalkeeper={lineOf(r.position) === "GK"} size={36} /></span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate">{fullName(r.player)}</span>
                        <span className="block truncate text-xs font-normal text-negro/65">
                          {shirtName(r.player)}
                          {r.status !== "active" && <span className={`badge ml-1 sm:hidden ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</span>}
                        </span>
                      </span>
                      <Armband kind={r.armband} />
                      {suspLeft(r.player_id) && <SuspendedCard left={suspLeft(r.player_id)!} />}
                    </Link>
                  </td>
                  <td><PositionChip code={r.position} /> <span className="hidden text-xs text-negro/60 md:inline">{POSITION_LABEL[r.position]}</span></td>
                  <td className="hidden text-center font-bold tabular-nums md:table-cell">{r.apps}</td>
                  <td className="hidden text-center font-bold tabular-nums md:table-cell">{r.goals}</td>
                  <td className="hidden text-center font-bold tabular-nums md:table-cell">{r.assists}</td>
                  <td className="hidden text-negro/70 lg:table-cell">{r.player.foot ? FOOT_LABEL[r.player.foot] : "—"}</td>
                  <td className="hidden sm:table-cell"><span className={`badge ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : order === "lineas" ? (
        <div className="space-y-7">
          {groupByLine(shown).map(({ line: l, rows }, gi) => (
            <section key={l.key} aria-labelledby={`linea-${l.slug}`}>
              <div className="anim-rise mb-3 flex items-center gap-3" style={{ animationDelay: `${gi * 60}ms` }}>
                <span className={`h-3 w-3 shrink-0 rounded-full ${LINE_TONE[l.key].dot}`} />
                <h2 id={`linea-${l.slug}`} className="sport text-2xl font-black leading-none">{l.plural}</h2>
                <span className="sport text-lg font-black text-negro/60">{rows.length}</span>
                <span aria-hidden className="h-0.5 flex-1 bg-[linear-gradient(90deg,var(--color-dorado),transparent)]" />
              </div>
              <div className={`${CARD_GRID} ${disfraces ? "pt-5 !gap-y-10" : ""}`}>
                {rows.map((r, i) => <PlayerCard key={r.id} entry={r} href={hrefFor(r.player_id)} index={i} form={r.player_id === lastMvp} suspended={suspLeft(r.player_id)} ribbon={ribbonOf(r.player_id)} boot={hasBoot(r.player_id)} black={blackSet.has(r.player_id)} disfraz={disfrazDe(disfraces?.get(r.player_id))} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className={`${CARD_GRID} ${disfraces ? "pt-5 !gap-y-10" : ""}`}>
          {shown.map((r, i) => <PlayerCard key={r.id} entry={r} href={hrefFor(r.player_id)} index={i} form={r.player_id === lastMvp} suspended={suspLeft(r.player_id)} ribbon={ribbonOf(r.player_id)} boot={hasBoot(r.player_id)} black={blackSet.has(r.player_id)} disfraz={disfrazDe(disfraces?.get(r.player_id))} />)}
        </div>
      )}

      {/* Marcador de la plantilla (5.33.0: al final, los cromos van primero) */}
      {roster.length > 0 && (
      <section className="franja-datos relative mt-8 overflow-hidden rounded-3xl bg-negro p-5 text-white shadow-xl sm:p-6">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.10),transparent_55%)]" />
        <span aria-hidden className="absolute right-5 top-7 hidden sm:block"><Ball size={34} className="anim-bounce-ball drop-shadow-[0_8px_6px_rgba(0,0,0,0.5)]" /></span>
        <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Jugadores", inSquad.length],
            ["Disponibles", inSquad.filter((r) => r.status === "active").length],
            ["Lesionados", inSquad.filter((r) => r.status === "injured").length],
            ["Edad media", stats?.avg_age != null ? String(stats.avg_age).replace(".", ",") : "–"],
          ].map(([k, v], i) => (
            <div key={k} className="anim-score" style={{ animationDelay: `${i * 90}ms` }}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/60">{k}</div>
              <div className="sport text-4xl font-black leading-none sm:text-5xl">{typeof v === "number" ? <CountUp value={v} /> : v}</div>
            </div>
          ))}
        </div>
        {inSquad.length > 0 && (
          <div className="relative mt-5">
            <div className="anim-fill flex h-3 overflow-hidden rounded-full bg-white/10" style={{ animationDelay: "250ms" }}>
              {LINES.map((l) => counts[l.key] > 0 && (
                <span key={l.key} className={LINE_TONE[l.key].dot} style={{ width: `${(counts[l.key] / inSquad.length) * 100}%` }} title={`${l.plural}: ${counts[l.key]}`} />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75">
              {LINES.map((l) => (
                <span key={l.key} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${LINE_TONE[l.key].dot}`} /> {l.plural} <b className="text-white">{counts[l.key]}</b></span>
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {!canPrivate && (
        <p className="mt-6 text-center text-xs text-negro/65">Los teléfonos y demás datos personales solo los ven los gestores.</p>
      )}
    </>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-negro/60">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ href, on, dot, children }: { href: string; on: boolean; dot?: string; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={on ? "true" : undefined}
      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold transition ${on ? "tab-on bg-negro text-white" : "bg-white text-negro/70 ring-1 ring-black/10 hover:ring-negro/30"}`}>
      {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}{children}
    </Link>
  );
}

const MENU_ITEM = "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-gris";

const CARD_GRID = "grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-6 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 min-[110rem]:grid-cols-7";

