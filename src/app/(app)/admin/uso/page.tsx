import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, Bug, Eye, Smartphone, Monitor, Tablet } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { madridDay, madridToUtc } from "@/lib/comun/dates";
import { fecha, ultimaConexion } from "@/lib/comun/format";
import { AREA_BY_KEY, areaStats, buttonStats, dailyPeople, personStats, type UsageGroup, type UsageRow } from "@/lib/auditoria/usage";
import {
  callupInsights, driftingAway, hourGrid, matchdayStats, pushStats, weeklyStats,
  type CallupMatch, type CallupRow, type HourRow, type PushLogRow, type PushOpenRow, type WeekRow,
} from "@/lib/auditoria/usage-insights";
import { webStats, type WebRow } from "@/lib/auditoria/web-visits";
import { WebView } from "./web";
import { FallosHash } from "./fallos-hash";
import { CallupsCard, DriftCard, HoursCard, MatchdayCard, PushCard, ButtonsCard, WeeksCard } from "./sections";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { ERROR_KIND_LABEL, groupErrors, type ErrorRow } from "@/lib/auditoria/error-log";
import { ViewTabs } from "@/components/view-tabs";
import { readersLabel, readsByArticle } from "@/lib/noticias/news-reads";

export const metadata = { title: "Uso de la app" };

const PERIODS = [7, 30, 90] as const;
/** 4.69.0 · Apartados de la pestaña. */
const VIEWS = [
  { key: "general", label: "General" },
  { key: "web", label: "Web" },
  { key: "equipo", label: "Equipo" },
  { key: "cuando", label: "Cuándo" },
  { key: "avisos", label: "Avisos y botones" },
  { key: "fallos", label: "Fallos" },
] as const;
type View = (typeof VIEWS)[number]["key"];
const GROUP_TONE: Record<UsageGroup, string> = {
  Inicio: "bg-rojo", Partidos: "bg-rojo", Plantilla: "bg-dorado", "La Voz": "barra bg-negro", Sorteos: "bg-dorado", Finanzas: "bg-green-700", Gestión: "barra bg-negro/60", Otros: "barra bg-negro/40",
};

type Activity = { user_id: string; last_seen_at: string; device: string | null; installed: boolean | null };

/** PostgREST devuelve como mucho 1000 filas: pide de 1000 en 1000. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<{ data: T[]; error: unknown }> {
  const out: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) return { data: out, error };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return { data: out, error: null };
}

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ d?: string; v?: string }> }) {
  const sp = await searchParams;
  const s = await getSession();
  if (s.profile.role !== "superadmin") redirect("/?error=permiso");
  const days = PERIODS.find((p) => String(p) === sp.d) ?? 30;
  const view: View = VIEWS.find((v) => v.key === sp.v)?.key ?? "general";
  const today = madridDay();
  const fromDay = madridDay(new Date(Date.now() - (days - 1) * 86400_000));
  // Medianoche de Madrid de ese día (en verano es +02:00, en invierno +01:00)
  const [fy, fm, fd] = fromDay.split("-").map(Number);
  const fromTs = madridToUtc(fy, fm, fd, 0, 0).toISOString();
  const href = (o: { d?: number; v?: View }) => `?d=${o.d ?? days}${(o.v ?? view) !== "general" ? `&v=${o.v ?? view}` : ""}`;

  const header = (
    <>
      <PageHeader title="Uso de la app" subtitle="Qué pantallas abre el equipo y quién entra, y en «Web» las visitas de la web del club." />
      <ViewTabs label="Apartado" className="mb-2 w-max" items={VIEWS.map((v) => ({ key: v.key, href: href({ v: v.key }), label: v.label, on: v.key === view }))} />
      <ViewTabs label="Periodo" className="mb-4 w-max" items={PERIODS.map((p) => ({ key: String(p), href: href({ d: p }), label: `Últimos ${p} días`, on: p === days }))} />
    </>
  );
  const footer = view === "web" ? <p className="mt-2 text-center text-xs text-negro/60">Se guardan solo sumas por día, durante un año, sin saber quién entra. Solo lo ve el superadministrador.</p> : <p className="mt-3 text-center text-xs text-negro/60">Se guarda una cuenta por persona, pantalla y día, durante un año (las horas, sin nombres). Los fallos, 90 días; los avisos, 90 días. Solo lo ve el superadministrador.</p>;

  if (view !== "general") {
    return (
      <>
        {header}
        <UsageView view={view} days={days} today={today} fromDay={fromDay} fromTs={fromTs} />
        {footer}
      </>
    );
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const [usage, { data: activity }, { data: people }, { data: subs }, callups, { data: players }, mvp, porra, ratings, polls, reactions, wishes, interviews, zone] = await Promise.all([
    all<UsageRow>((a, b) => supabase.from("usage_daily").select("day, user_id, area, hits").gte("day", fromDay).order("day").order("user_id").order("area").range(a, b)),
    supabase.from("user_activity").select("user_id, last_seen_at, device, installed"),
    supabase.from("member_directory").select("id, full_name, active").order("full_name"),
    admin.from("push_subscriptions").select("user_id"),
    all<{ u: string; p: string }>((a, b) => admin.from("match_callups").select("u:replied_by, p:player_id").not("replied_by", "is", null).neq("reply", "pending").gte("replied_at", fromTs).order("id").range(a, b)),
    admin.from("players").select("id, user_id"),
    all<{ u: string }>((a, b) => admin.from("mvp_votes").select("u:voter_id").gte("voted_at", fromTs).range(a, b)),
    all<{ u: string }>((a, b) => admin.from("match_predictions").select("u:user_id").gte("created_at", fromTs).range(a, b)),
    all<{ u: string; m: string }>((a, b) => admin.from("player_ratings").select("u:voter_id, m:match_id").gte("rated_at", fromTs).range(a, b)),
    all<{ u: string }>((a, b) => admin.from("poll_votes").select("u:user_id").gte("voted_at", fromTs).range(a, b)),
    all<{ u: string }>((a, b) => admin.from("news_reactions").select("u:user_id").gte("created_at", fromTs).range(a, b)),
    all<{ u: string }>((a, b) => admin.from("birthday_wishes").select("u:user_id").gte("created_at", fromTs).range(a, b)),
    admin.from("news_interviews").select("id", { count: "exact", head: true }).eq("status", "answered").gte("answered_at", fromTs),
    admin.from("mixed_zone").select("id", { count: "exact", head: true }).eq("status", "answered").gte("answered_at", fromTs),
  ]);
  // 4.68.0 · Lectores de los últimos artículos de La Voz
  const { data: lastNews } = await supabase.from("news_articles").select("id, title, published_at").eq("status", "published")
    .order("published_at", { ascending: false }).limit(12).returns<{ id: string; title: string; published_at: string }[]>();
  const newsReads = lastNews?.length
    ? await all<{ article_id: string; user_id: string }>((a, b) => supabase.from("news_reads").select("article_id, user_id").in("article_id", lastNews.map((n) => n.id)).range(a, b))
    : { data: [], error: null };
  const readsReady = !newsReads.error;

  const ready = !usage.error;
  const rows = usage.data;
  const members = (people ?? []).filter((p) => p.active);
  const act = new Map(((activity ?? []) as Activity[]).map((a) => [a.user_id, a]));
  const withPush = new Set((subs ?? []).map((r) => r.user_id));
  const perPerson = personStats(rows);
  const areas = areaStats(rows);
  const used = areas.filter((a) => a.hits > 0);
  const unused = areas.filter((a) => a.hits === 0);
  const unusedPlayers = unused.filter((a) => !a.staff);
  const unusedStaff = unused.filter((a) => a.staff);
  const maxPeople = Math.max(1, ...used.map((a) => a.people));
  const daily = dailyPeople(rows, today, days);
  const maxDaily = Math.max(1, ...daily.map((d) => d.people));
  const activeIds = new Set(rows.map((r) => r.user_id));
  const avgDaily = daily.reduce((n, d) => n + d.people, 0) / daily.length;
  const installed = members.filter((m) => act.get(m.id)?.installed).length;
  const knownDevice = members.filter((m) => act.get(m.id)?.installed != null).length;

  const count = (r: { data: { u: string }[] }) => ({ n: r.data.length, people: new Set(r.data.map((x) => x.u)).size });
  const ratingSessions = new Set(ratings.data.map((r) => `${r.u}|${r.m}`)).size;
  // 4.69.0 · La respuesta cuenta a quien la da: si un gestor contesta por un jugador, no es participación del jugador
  const userOfPlayer = new Map((players ?? []).map((p) => [p.id as string, p.user_id as string | null]));
  const ownReplies = callups.data.filter((c) => c.u === userOfPlayer.get(c.p));
  const staffReplies = callups.data.filter((c) => c.u !== userOfPlayer.get(c.p));
  const actions = [
    { label: "Respuestas a convocatorias", ...count({ data: ownReplies }) },
    { label: "Contestadas por un gestor", n: staffReplies.length, people: new Set(staffReplies.map((c) => c.p)).size, unit: "jugadores" },
    { label: "Votos al MVP", ...count(mvp) },
    { label: "Notas puestas (por partido)", n: ratingSessions, people: new Set(ratings.data.map((r) => r.u)).size },
    { label: "Apuestas en la porra", ...count(porra) },
    { label: "Votos en votaciones", ...count(polls) },
    { label: "Reacciones en La Voz", ...count(reactions) },
    { label: "Felicitaciones de cumpleaños", ...count(wishes) },
    { label: "Entrevistas contestadas", n: interviews.count ?? 0, people: null as number | null },
    { label: "Respuestas en la zona mixta", n: zone.count ?? 0, people: null as number | null },
  ] as { label: string; n: number; people: number | null; unit?: string }[];

  const ranking = members
    .map((m) => ({ ...m, stat: perPerson.get(m.id), act: act.get(m.id) }))
    .sort((a, b) => (b.stat?.days ?? 0) - (a.stat?.days ?? 0) || (b.stat?.hits ?? 0) - (a.stat?.hits ?? 0) || a.full_name.localeCompare(b.full_name, "es"));

  return (
    <>
      <FallosHash />
      {header}

      {!ready ? (
        <div className="card text-sm text-negro/70">El registro de uso todavía no está activado en la base de datos. Hay que ejecutar el SQL de la versión 4.16.0.</div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat tone="dark" label="Han entrado" value={activeIds.size} hint={`de ${members.length} con acceso`} />
            <Stat label="Al día, de media" value={avgDaily.toLocaleString("es-ES", { maximumFractionDigits: 1 })} hint="personas distintas" />
            <Stat tone="gold" label="Con la app instalada" value={`${installed} de ${knownDevice}`}
              hint={knownDevice < members.length ? `de los otros ${members.length - knownDevice} aún no se sabe (no han entrado desde la 4.16)` : "el resto entra desde el navegador"} />
            <Stat label="Con avisos" value={members.filter((m) => withPush.has(m.id)).length} hint={`de ${members.length}`} />
          </div>

          {rows.length === 0 && (
            <div className="mb-4">
              <Empty art="notebook" title="Libreta en blanco">Todavía no hay datos: el uso se empieza a contar desde la versión 4.16.0. Vuelve en unos días.</Empty>
            </div>
          )}

          {rows.length > 0 && (
            <section className="card mb-4">
              <h2 className="h2 mb-3">Personas cada día</h2>
              <div className="flex h-28 items-end gap-[2px]" role="img" aria-label={`Personas que entraron cada día, máximo ${maxDaily}`}>
                {daily.map((d) => (
                  <div key={d.day} title={`${fecha(d.day)}: ${d.people}`} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                    <div className={`rounded-t-sm ${d.people ? "bg-rojo" : "bg-black/10"}`} style={{ height: `${Math.max(3, (d.people / maxDaily) * 100)}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-negro/60">
                <span>{fecha(daily[0].day)}</span>
                <span>Máximo: {maxDaily} {maxDaily === 1 ? "persona" : "personas"}</span>
                <span>Hoy</span>
              </div>
            </section>
          )}

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <section className="card">
              <h2 className="h2">Pantallas más usadas</h2>
              <p className="mb-3 text-xs text-negro/60">Cuántas personas distintas la han abierto y cuántas veces en total.</p>
              {used.length === 0 ? <p className="text-sm text-negro/60">Aún nada.</p> : (
                <ul className="space-y-2 text-sm">
                  {used.map((a) => (
                    <li key={a.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate font-semibold">{a.label} <span className="text-xs font-normal text-negro/60">· {a.group}</span></span>
                        <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{a.people}</b> {a.people === 1 ? "persona" : "personas"} · {a.hits} {a.hits === 1 ? "vez" : "veces"}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5">
                        <div className={`h-full rounded-full ${GROUP_TONE[a.group]}`} style={{ width: `${(a.people / maxPeople) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="space-y-4">
              <section className="card">
                <h2 className="h2">Participación</h2>
                <p className="mb-3 text-xs text-negro/60">Lo que ha hecho el equipo en estos días (sale de los datos que ya guarda la app).</p>
                <ul className="divide-y divide-black/5 text-sm">
                  {actions.map((x) => (
                    <li key={x.label} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className={x.n ? "font-semibold" : "text-negro/60"}>{x.label}</span>
                      <span className="shrink-0 tabular-nums text-xs text-negro/65">
                        <b className="text-negro">{x.n}</b>{x.people != null && x.n > 0 && ` · ${x.people} ${x.unit ? (x.people === 1 ? "jugador" : x.unit) : x.people === 1 ? "persona" : "personas"}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              {rows.length > 0 && unused.length > 0 && (
                <section className="card">
                  <h2 className="h2">Nadie la ha abierto</h2>
                  <p className="mb-3 text-xs text-negro/60">En los últimos {days} días.</p>
                  {unusedPlayers.length > 0 && (
                    <>
                      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-negro/70">Para todo el equipo</h3>
                      <p className="mb-2 text-xs text-negro/60">Las ven los jugadores y no la abre nadie: candidatas a quitar o a esconder.</p>
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {unusedPlayers.map((a) => <span key={a.key} className="badge bg-rojo/10 text-negro">{a.label}</span>)}
                      </div>
                    </>
                  )}
                  {unusedStaff.length > 0 && (
                    <>
                      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-negro/70">Solo directiva</h3>
                      <p className="mb-2 text-xs text-negro/60">Herramientas de gestores y superadministrador que se usan de vez en cuando: es normal que salgan aquí.</p>
                      <div className="flex flex-wrap gap-1.5">
                        {unusedStaff.map((a) => <span key={a.key} className="badge bg-black/5 text-negro/70">{a.label}</span>)}
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>
          </div>

          {/* 4.68.0 · Quién lee La Voz */}
          {(lastNews?.length ?? 0) > 0 && (() => {
            const counts = readsByArticle(newsReads.data, new Set(members.map((m) => m.id)));
            return (
              <section className="card mb-4" id="la-voz">
                <h2 className="h2 flex items-center gap-2"><Eye size={18} className="text-rojo" /> Lectores de La Voz</h2>
                <p className="mb-3 text-xs text-negro/60">Personas distintas que han abierto cada artículo en la app (se cuenta desde la versión 4.68.0). Toca uno para ver quién lo ha leído.</p>
                {!readsReady ? (
                  <p className="text-sm text-negro/70">Todavía no está activado en la base de datos. Hay que ejecutar el SQL de la versión 4.68.0.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {lastNews!.map((n) => {
                      const c = counts.get(n.id) ?? 0;
                      return (
                        <li key={n.id}>
                          <Link href={`/la-voz/${n.id}`} className="block rounded-lg hover:bg-black/[0.03]">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="min-w-0 truncate font-semibold">{n.title} <span className="text-xs font-normal text-negro/60">· {fecha(n.published_at)}</span></span>
                              <span className="shrink-0 tabular-nums text-xs text-negro/65">{c ? <><b className="text-negro">{c}</b> de {members.length}</> : "Nadie aún"}</span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5" role="img" aria-label={readersLabel(c, members.length)}>
                              <div className="barra h-full rounded-full bg-negro" style={{ width: `${members.length ? (c / members.length) * 100 : 0}%` }} />
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })()}

          <section className="card ledger">
            <h2 className="h2">Cada persona</h2>
            <p className="mb-3 text-xs text-negro/60">Días que ha entrado, pantallas abiertas y la que más usa (sin contar Inicio).</p>
            <ul className="divide-y divide-black/5 text-sm">
              {ranking.map((p) => {
                const Device = p.act?.device === "ordenador" ? Monitor : p.act?.device === "tablet" ? Tablet : Smartphone;
                return (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5">
                    <div className="min-w-0">
                      <b>{p.full_name}</b>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-negro/60">
                        {p.stat ? (
                          <>
                            <span>{p.stat.days} {p.stat.days === 1 ? "día" : "días"} · {p.stat.hits} {p.stat.hits === 1 ? "pantalla" : "pantallas"}</span>
                            {p.stat.top && <span>Lo que más: {AREA_BY_KEY.get(p.stat.top)?.label ?? p.stat.top}</span>}
                          </>
                        ) : <span>No ha entrado en estos días</span>}
                        {p.act?.device && (
                          <span className="inline-flex items-center gap-1"><Device size={12} /> {p.act.installed ? "App instalada" : "Navegador"}</span>
                        )}
                        {withPush.has(p.id) && <span className="inline-flex items-center gap-1"><BellRing size={12} /> Avisos</span>}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-negro/60">{p.act ? ultimaConexion(p.act.last_seen_at) : "Nunca ha entrado"}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          {footer}
        </>
      )}
    </>
  );
}

/** 4.69.0 · Los apartados que no son «General»: cada uno pide solo lo suyo. */
async function UsageView({ view, days, today, fromDay, fromTs }: { view: Exclude<View, "general">; days: number; today: string; fromDay: string; fromTs: string }) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const pending = (what: string) => (
    <div className="card text-sm text-negro/70">{what} todavía no está activado en la base de datos. Hay que ejecutar el SQL de la versión 4.69.0.</div>
  );

  if (view === "web") {
    // 5.22.0 · Visitas de la web del club
    const [visits, { data: first }] = await Promise.all([
      all<WebRow>((a, b) => supabase.from("web_visits").select("day, page, source, device, views, visits, people").gte("day", fromDay).order("day").order("page").order("source").order("device").range(a, b)),
      supabase.from("web_visits").select("day").order("day").limit(1).maybeSingle(),
    ]);
    if (visits.error) return <div className="card text-sm text-negro/70">Las visitas de la web todavía no están activadas en la base de datos. Hay que ejecutar el SQL de la versión 5.22.0.</div>;
    const since = (first?.day as string | undefined) ?? null;
    const stats = webStats(visits.data, today, days, since);
    const { data: news } = await supabase.from("news_articles").select("public_slug, title").eq("is_public", true).in("public_slug", stats.pages.map((p) => p.key));
    return <WebView stats={stats} since={since} titles={new Map((news ?? []).map((n) => [n.public_slug as string, n.title as string]))} />;
  }

  if (view === "fallos") {
    // 4.19.0 · Fallos que ha tenido el equipo
    const [errorsRes, { data: people }] = await Promise.all([
      supabase.from("app_errors").select("day, user_id, sig, kind, path, message, digest, version, device, hits, last_at").gte("day", fromDay)
        .order("last_at", { ascending: false }).limit(500).returns<ErrorRow[]>(),
      supabase.from("member_directory").select("id, full_name"),
    ]);
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    const errors = groupErrors(errorsRes.data ?? []);
    return (
      <section className="card" id="fallos">
        <h2 className="h2 flex items-center gap-2"><Bug size={18} className="text-rojo" /> Fallos</h2>
        <p className="mb-3 text-xs text-negro/60">Lo que le ha fallado a alguien en estos días: en qué pantalla, el texto del error y con qué versión. Si la app se queda cargando, también qué faltaba por llegar y si la conexión respondía. No se guarda nada de lo que estaba escribiendo.</p>
        {errorsRes.error ? (
          <p className="text-sm text-negro/70">El registro de fallos todavía no está activado en la base de datos. Hay que ejecutar el SQL de la versión 4.19.0.</p>
        ) : errors.length === 0 ? (
          <p className="text-sm font-semibold text-green-700">Ningún fallo en los últimos {days} días. 👌</p>
        ) : (
          <ul className="divide-y divide-black/5 text-sm">
            {errors.slice(0, 40).map((e) => (
              <li key={e.sig} className="py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`badge ${e.kind === "pantalla" ? "rojo-fijo bg-rojo text-white" : e.kind === "js" ? "bg-dorado/25 text-negro" : "bg-black/5 text-negro/70"}`}>{ERROR_KIND_LABEL[e.kind]}</span>
                  <code className="rounded bg-black/5 px-1.5 py-0.5 text-xs">{e.path}</code>
                </div>
                <p className="mt-1 break-words font-mono text-xs text-negro/80">{e.message}</p>
                <p className="mt-1 text-xs text-negro/60">
                  {e.hits} {e.hits === 1 ? "vez" : "veces"} · {e.people.length === 1 ? names.get(e.people[0]) ?? "1 persona" : `${e.people.length} personas`}
                  {" · "}{ultimaConexion(e.last_at)}
                  {e.versions.length > 0 && ` · v${e.versions.join(", v")}`}
                  {e.digest && ` · código ${e.digest}`}
                </p>
                {e.cases.length > 0 && (
                  <ul className="mt-2 space-y-1.5 border-l-2 border-dorado/60 pl-3 text-xs text-negro/70">
                    {e.cases.slice(0, 5).map((c) => (
                      <li key={c.user_id + c.at} className="break-words"><b className="text-negro/80">{names.get(c.user_id) ?? "1 persona"}, {ultimaConexion(c.at)}:</b> {c.details}.</li>
                    ))}
                    {e.cases.length > 5 && <li>Y {e.cases.length - 5} más.</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (view === "equipo") {
    const [weeksRes, { data: people }, { data: activity }, { data: matches }, callups, { data: players }] = await Promise.all([
      all<WeekRow>((a, b) => supabase.rpc("usage_weeks").order("week").order("user_id").range(a, b)),
      supabase.from("member_directory").select("id, full_name, active").order("full_name"),
      supabase.from("user_activity").select("user_id, last_seen_at"),
      admin.from("matches").select("id, match_date, callup_published_at").not("callup_published_at", "is", null)
        .gte("match_date", fromDay).lte("match_date", today).in("status", ["scheduled", "played"]).returns<CallupMatch[]>(),
      all<CallupRow>((a, b) => admin.from("match_callups").select("match_id, player_id, reply, replied_at, replied_by, created_at, matches!inner(match_date)")
        .gte("matches.match_date", fromDay).lte("matches.match_date", today).order("id").range(a, b)),
      admin.from("players").select("id, user_id, first_name, last_name, nickname"),
    ]);
    const members = (people ?? []).filter((p) => p.active);
    const eligible = new Set(members.map((m) => m.id));
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    const lastSeen = new Map((activity ?? []).map((a) => [a.user_id, a.last_seen_at as string]));
    const userOf = new Map((players ?? []).map((p) => [p.id as string, p.user_id as string | null]));
    const playerName = new Map((players ?? []).map((p) => [p.id as string, (p.nickname as string | null) || `${p.first_name} ${p.last_name ?? ""}`.trim()]));
    const calls = callupInsights(callups.data, matches ?? [], userOf, (iso) => madridDay(new Date(iso)));
    return (
      <div className="space-y-4">
        {weeksRes.error ? pending("El resumen por semanas") : (
          <div className="grid gap-4 lg:grid-cols-2">
            <DriftCard drifters={driftingAway(weeksRes.data, today, eligible).map((d) => ({ ...d, name: names.get(d.user_id) ?? "—", lastSeen: lastSeen.get(d.user_id) ?? null }))} />
            <WeeksCard weeks={weeklyStats(weeksRes.data, today, 8, eligible)} />
          </div>
        )}
        <CallupsCard data={calls} days={days} name={(id) => playerName.get(id) ?? "—"} />
      </div>
    );
  }

  if (view === "cuando") {
    const [usage, { data: matches }, hours] = await Promise.all([
      all<UsageRow>((a, b) => supabase.from("usage_daily").select("day, user_id, area, hits").gte("day", fromDay).not("area", "like", "b\\_%").order("day").order("user_id").order("area").range(a, b)),
      admin.from("matches").select("match_date").gte("match_date", fromDay).lte("match_date", today).in("status", ["scheduled", "played"]),
      all<HourRow>((a, b) => supabase.from("usage_hourly").select("day, hour, hits").gte("day", fromDay).order("day").order("hour").range(a, b)),
    ]);
    const matchDays = new Set((matches ?? []).map((m) => m.match_date as string));
    return (
      <div className="space-y-4">
        <MatchdayCard stats={matchdayStats(usage.data, matchDays, fromDay, today)} matches={matchDays.size} />
        {hours.error ? pending("El mapa de horas") : <HoursCard grid={hourGrid(hours.data)} days={days} />}
      </div>
    );
  }

  // Avisos y botones
  const [logsRes, opens, buttons] = await Promise.all([
    supabase.from("push_log").select("id, title, tag, created_at, people, reached").gte("created_at", fromTs).order("created_at", { ascending: false }).limit(1000).returns<PushLogRow[]>(),
    all<PushOpenRow>((a, b) => supabase.from("push_opens").select("log_id, user_id").gte("opened_at", fromTs).order("log_id").order("user_id").range(a, b)),
    all<UsageRow>((a, b) => supabase.from("usage_daily").select("day, user_id, area, hits").gte("day", fromDay).like("area", "b\\_%").order("day").order("user_id").order("area").range(a, b)),
  ]);
  return (
    <div className="space-y-4">
      {logsRes.error || opens.error ? pending("El recuento de avisos abiertos") : <PushCard stats={pushStats(logsRes.data ?? [], opens.data)} />}
      <ButtonsCard stats={buttonStats(buttons.data)} />
    </div>
  );
}
