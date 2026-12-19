import { BellRing, CalendarDays, Clock, MousePointerClick, UserMinus, Users } from "lucide-react";
import { fecha, ultimaConexion } from "@/lib/comun/format";
import type { ButtonStat } from "@/lib/auditoria/usage";
import {
  DAY_KIND_LABEL, REPLY_WHEN_LABEL, WEEKDAYS, hoursText,
  type CallupInsights, type DayKindStat, type Drifter, type PushStat, type PushLogRow, type ReplyWhen, type WeekStat,
} from "@/lib/auditoria/usage-insights";

/**
 * 4.69.0 · Tarjetas de los apartados nuevos de Gestión → Uso (Equipo, Cuándo, Avisos y botones).
 * Solo pintan: las cuentas salen de src/lib/auditoria/usage-insights.ts.
 */

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Bar({ value, max, tone = "bg-rojo" }: { value: number; max: number; tone?: string }) {
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${max ? Math.max(value ? 3 : 0, (value / max) * 100) : 0}%` }} />
    </div>
  );
}

export function DriftCard({ drifters }: { drifters: (Drifter & { name: string; lastSeen: string | null })[] }) {
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><UserMinus size={18} className="text-rojo" /> Se están descolgando</h2>
      <p className="mb-3 text-xs text-negro/60">Entraban (3 días o más en las 6 semanas anteriores) y no han entrado ni la semana pasada ni esta. Quizá toque darles un toque.</p>
      {drifters.length === 0 ? (
        <p className="text-sm font-semibold text-green-700">Nadie se está descolgando. 👌</p>
      ) : (
        <ul className="divide-y divide-black/5 text-sm">
          {drifters.map((d) => (
            <li key={d.user_id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                <b>{d.name}</b>
                <span className="block text-xs text-negro/60">Entró {plural(d.daysBefore, "día", "días")} en las 6 semanas anteriores · la última, la del {fecha(d.lastWeek)}</span>
              </span>
              <span className="shrink-0 text-xs text-negro/60">{d.lastSeen ? ultimaConexion(d.lastSeen) : "—"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function WeeksCard({ weeks }: { weeks: WeekStat[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.active));
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><Users size={18} className="text-rojo" /> Semana a semana</h2>
      <p className="mb-3 text-xs text-negro/60">Personas que entraron cada semana (de lunes a domingo): las que repiten, las que vuelven tras faltar, las nuevas y las que la semana anterior sí entraron y esa no.</p>
      <ul className="space-y-2 text-sm">
        {weeks.map((w, i) => (
          <li key={w.week}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{i === weeks.length - 1 ? "Esta semana" : `Semana del ${fecha(w.week)}`}</span>
              <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{w.active}</b> {w.active === 1 ? "persona" : "personas"}</span>
            </div>
            <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-black/5" role="img"
              aria-label={`${w.habituales} repiten, ${w.vuelven} vuelven, ${w.nuevos} nuevas`}>
              <div className="bg-rojo" style={{ width: `${(w.habituales / max) * 100}%` }} />
              <div className="bg-dorado" style={{ width: `${(w.vuelven / max) * 100}%` }} />
              <div className="barra bg-negro" style={{ width: `${(w.nuevos / max) * 100}%` }} />
            </div>
            <p className="mt-0.5 text-xs text-negro/60">
              {w.habituales} repiten · {w.vuelven} vuelven · {w.nuevos} {w.nuevos === 1 ? "nueva" : "nuevas"}
              {w.perdidos > 0 && <> · <span className="text-rojo">{w.perdidos} no han vuelto</span></>}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-3 text-xs text-negro/60">
        <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-rojo" /> Repiten</span>
        <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-dorado" /> Vuelven</span>
        <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-negro barra" /> Nuevas</span>
      </p>
    </section>
  );
}

const WHEN_ORDER: ReplyWhen[] = ["pronto", "dos_dias", "vispera", "dia", "tarde"];

export function CallupsCard({ data, days, name }: { data: CallupInsights; days: number; name: (playerId: string) => string }) {
  const answered = data.self + data.byStaff;
  const maxWhen = Math.max(1, ...WHEN_ORDER.map((k) => data.when[k]));
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><CalendarDays size={18} className="text-rojo" /> Convocatorias</h2>
      <p className="mb-3 text-xs text-negro/60">
        {data.matches === 0
          ? `Ningún partido con convocatoria publicada en los últimos ${days} días.`
          : `${plural(data.matches, "partido", "partidos")} con convocatoria en los últimos ${days} días (ya jugados o de hoy).`}
      </p>
      {data.total > 0 && (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-black/[0.04] p-2"><b className="block text-xl tabular-nums">{pct(data.self, data.total)}%</b><span className="text-xs text-negro/65">contesta él mismo</span></div>
            <div className="rounded-xl bg-dorado/15 p-2"><b className="block text-xl tabular-nums">{pct(data.byStaff, data.total)}%</b><span className="text-xs text-negro/65">lo apunta un gestor</span></div>
            <div className="rounded-xl bg-rojo/10 p-2"><b className="block text-xl tabular-nums">{pct(data.unanswered, data.total)}%</b><span className="text-xs text-negro/65">sin contestar</span></div>
          </div>

          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-negro/70">Cuándo llegan las respuestas</h3>
          <p className="mb-2 text-xs text-negro/60">Los recordatorios salen 2 días antes, la víspera y el mismo día (desde la 4.67.0): si sirven, las respuestas se juntan ahí.</p>
          <ul className="mb-4 space-y-1.5 text-sm">
            {WHEN_ORDER.filter((k) => k !== "tarde" || data.when.tarde > 0).map((k) => (
              <li key={k}>
                <div className="flex items-baseline justify-between gap-3">
                  <span>{REPLY_WHEN_LABEL[k]}</span>
                  <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{data.when[k]}</b> · {pct(data.when[k], answered)}%</span>
                </div>
                <Bar value={data.when[k]} max={maxWhen} tone={k === "pronto" ? "bg-green-700" : "bg-rojo"} />
              </li>
            ))}
          </ul>

          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-negro/70">Cada jugador</h3>
          <p className="mb-2 text-xs text-negro/60">Primero a quien más cuesta: sin contestar, lo que apunta un gestor por él y lo que tarda de media en contestar él.</p>
          <ul className="divide-y divide-black/5 text-sm">
            {data.players.map((p) => (
              <li key={p.player_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
                <b className="min-w-0 truncate">{name(p.player_id)}</b>
                <span className="text-xs text-negro/65">
                  {p.self}/{p.callups} él
                  {p.byStaff > 0 && <> · <span className="text-negro">{p.byStaff} un gestor</span></>}
                  {p.unanswered > 0 && <> · <span className="font-semibold text-rojo">{p.unanswered} sin contestar</span></>}
                  {p.avgHours != null && <> · tarda {hoursText(p.avgHours)}</>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-negro/60">Si alguien cambia su respuesta, cuenta la hora del último cambio.</p>
        </>
      )}
    </section>
  );
}

export function MatchdayCard({ stats, matches }: { stats: DayKindStat[]; matches: number }) {
  const max = Math.max(1, ...stats.map((s) => s.avgPeople));
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><CalendarDays size={18} className="text-rojo" /> Día de partido y resto de la semana</h2>
      <p className="mb-3 text-xs text-negro/60">
        Personas distintas que entran de media cada tipo de día y lo que más abren (sin contar Inicio). {matches === 0 ? "En este periodo no ha habido partidos." : `${plural(matches, "partido", "partidos")} en el periodo.`}
      </p>
      <ul className="space-y-3 text-sm">
        {stats.filter((s) => s.days > 0).map((s) => (
          <li key={s.kind}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{DAY_KIND_LABEL[s.kind]} <span className="text-xs font-normal text-negro/60">· {plural(s.days, "día", "días")}</span></span>
              <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{s.avgPeople.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</b> personas al día</span>
            </div>
            <Bar value={s.avgPeople} max={max} tone={s.kind === "partido" ? "bg-rojo" : s.kind === "resto" ? "barra bg-negro/40" : "bg-dorado"} />
            {s.top.length > 0 && <p className="mt-1 text-xs text-negro/60">Lo que más: {s.top.map((t) => t.label).join(" · ")}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HoursCard({ grid, days }: { grid: { grid: number[][]; max: number; total: number; peak: { weekday: number; hour: number } | null }; days: number }) {
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><Clock size={18} className="text-rojo" /> A qué horas entra el equipo</h2>
      <p className="mb-3 text-xs text-negro/60">
        Pantallas abiertas por día de la semana y hora, en los últimos {days} días (sin nombres, solo la cuenta). Cuanto más rojo, más movimiento.
        {grid.peak && <> El momento con más vida: <b className="text-negro">{WEEKDAYS[grid.peak.weekday].toLowerCase()} a las {grid.peak.hour}:00</b>.</>}
      </p>
      {grid.total === 0 ? (
        <p className="text-sm text-negro/60">Todavía no hay datos: se empieza a contar con esta versión. Vuelve en unos días.</p>
      ) : (
        <div role="img" aria-label="Pantallas abiertas por día de la semana y hora" className="grid gap-[2px] text-[10px]"
          style={{ gridTemplateColumns: "2rem repeat(24, minmax(0, 1fr))" }}>
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center text-negro/50">{h % 6 === 0 ? h : ""}</span>)}
          {grid.grid.map((row, wd) => [
            <span key={`d${wd}`} className="font-semibold leading-4 text-negro/70">{WEEKDAYS[wd]}</span>,
            ...row.map((v, h) => (
              <span key={`${wd}-${h}`} title={`${WEEKDAYS[wd]} ${h}:00 · ${v}`} className="h-4 rounded-sm"
                style={{ background: v ? `rgb(200 16 46 / ${0.12 + 0.88 * (v / grid.max)})` : "rgb(128 128 128 / 0.1)" }} />
            )),
          ])}
        </div>
      )}
    </section>
  );
}

export function PushCard({ stats }: { stats: { groups: PushStat[]; recent: (PushLogRow & { opened: number })[] } }) {
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><BellRing size={18} className="text-rojo" /> Avisos que se abren</h2>
      <p className="mb-3 text-xs text-negro/60">De cada tipo de aviso: a cuántas personas les llegó (las que tienen los avisos activados) y cuántas lo tocaron para abrirlo. Contestar desde los botones del aviso también cuenta. Se cuenta desde la 4.69.0.</p>
      {stats.groups.length === 0 ? (
        <p className="text-sm text-negro/60">Todavía no ha salido ningún aviso desde que se cuenta.</p>
      ) : (
        <>
          <ul className="mb-4 space-y-2 text-sm">
            {stats.groups.map((g) => (
              <li key={g.label}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{g.label} <span className="text-xs font-normal text-negro/60">· {plural(g.sent, "aviso", "avisos")}</span></span>
                  <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{pct(g.opened, g.reached)}%</b> abiertos · {g.opened} de {g.reached}</span>
                </div>
                <Bar value={g.opened} max={g.reached} />
              </li>
            ))}
          </ul>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-negro/70">Los últimos</h3>
          <ul className="divide-y divide-black/5 text-sm">
            {stats.recent.map((l) => (
              <li key={l.id} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0 truncate">{l.title} <span className="text-xs text-negro/60">· {fecha(l.created_at)}</span></span>
                <span className="shrink-0 tabular-nums text-xs text-negro/65">{l.opened} de {l.reached}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function ButtonsCard({ stats }: { stats: ButtonStat[] }) {
  const max = Math.max(1, ...stats.map((s) => s.people));
  return (
    <section className="card">
      <h2 className="h2 flex items-center gap-2"><MousePointerClick size={18} className="text-rojo" /> Botones que se usan</h2>
      <p className="mb-3 text-xs text-negro/60">Cuántas personas distintas han tocado cada botón y cuántas veces. Se cuenta desde la 4.69.0.</p>
      <ul className="space-y-2 text-sm">
        {stats.map((b) => (
          <li key={b.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className={b.hits ? "font-semibold" : "text-negro/60"}>{b.label}{b.hint && <span className="text-xs font-normal text-negro/60"> · {b.hint}</span>}</span>
              <span className="shrink-0 tabular-nums text-xs text-negro/65"><b className="text-negro">{b.people}</b> {b.people === 1 ? "persona" : "personas"} · {b.hits} {b.hits === 1 ? "vez" : "veces"}</span>
            </div>
            <Bar value={b.people} max={max} tone="bg-dorado" />
          </li>
        ))}
      </ul>
    </section>
  );
}
