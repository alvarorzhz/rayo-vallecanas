import Link from "next/link";
import { ExternalLink, FileText, Globe, Monitor, Smartphone, Tablet } from "lucide-react";
import { Empty, Stat } from "@/components/ui";
import { fecha } from "@/lib/comun/format";
import { SOURCE_LABEL, WEB_PAGE_LABEL, type WebStats } from "@/lib/auditoria/web-visits";

const DEVICES = { movil: ["Móvil", Smartphone], tablet: ["Tableta", Tablet], ordenador: ["Ordenador", Monitor] } as const;

function Rows({ items, tone }: { items: { key: string; label: string; n: number; href?: string }[]; tone: string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  return (
    <ul className="space-y-2 text-sm">
      {items.map((i) => (
        <li key={i.key}>
          <div className="flex items-baseline justify-between gap-3">
            {i.href ? <Link href={i.href} prefetch={false} className="min-w-0 truncate font-semibold hover:text-rojo">{i.label}</Link> : <span className="min-w-0 truncate font-semibold">{i.label}</span>}
            <b className="shrink-0 tabular-nums text-xs">{i.n}</b>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(3, (i.n / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** 5.22.0 · Gestión → Uso → Web: cuánta gente entra en la web del club, qué mira y de dónde llega. */
export function WebView({ stats: s, since, titles }: { stats: WebStats; since: string | null; titles: Map<string, string> }) {
  const today = s.days[s.days.length - 1];
  const max = Math.max(1, ...s.days.map((d) => d.visits));
  const avg = s.counted ? s.people / s.counted : 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="dark" label="Visitas" value={s.visits} hint="veces que han entrado" />
        <Stat label="Personas al día" value={avg.toLocaleString("es-ES", { maximumFractionDigits: 1 })} hint={s.counted ? `de media en ${s.counted} ${s.counted === 1 ? "día" : "días"}` : "de media"} />
        <Stat tone="gold" label="Hoy" value={today.people} hint={`${today.people === 1 ? "persona" : "personas"} · ${today.visits} ${today.visits === 1 ? "visita" : "visitas"}`} />
        <Stat label="Páginas vistas" value={s.views} hint={s.visits ? `${(s.views / s.visits).toLocaleString("es-ES", { maximumFractionDigits: 1 })} por visita` : "en total"} />
      </div>

      {s.views === 0 ? (
        <Empty art="notebook" title="Todavía nadie">{since ? "Nadie ha entrado en la web en estos días." : "Las visitas a la web se cuentan desde la versión 5.22.0. Vuelve en unos días."}</Empty>
      ) : (
        <>
          <section className="card">
            <h2 className="h2 mb-3">Visitas cada día</h2>
            <div className="flex h-28 items-end gap-[2px]" role="img" aria-label={`Visitas a la web cada día, máximo ${max}`}>
              {s.days.map((d) => (
                <div key={d.day} title={`${fecha(d.day)}: ${d.visits} ${d.visits === 1 ? "visita" : "visitas"}, ${d.people} ${d.people === 1 ? "persona" : "personas"}`} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div className={`rounded-t-sm ${d.visits ? "bg-rojo" : "bg-black/10"}`} style={{ height: `${Math.max(3, (d.visits / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-negro/60"><span>{fecha(s.days[0].day)}</span><span>Máximo: {max}</span><span>Hoy</span></div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card">
              <h2 className="h2 flex items-center gap-2"><Globe size={18} className="text-rojo" /> De dónde llegan</h2>
              <p className="mb-3 text-xs text-negro/60">Visitas desde cada sitio. «Directo» es quien escribe la dirección, la tiene guardada o toca un enlace de WhatsApp (WhatsApp no lo dice).</p>
              <Rows tone="bg-dorado" items={s.sources.map((x) => ({ key: x.key, label: SOURCE_LABEL[x.key] ?? x.key, n: x.visits }))} />
              <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-negro/65">
                {s.devices.map((d) => {
                  const [label, Icon] = DEVICES[d.key as keyof typeof DEVICES] ?? DEVICES.movil;
                  return <span key={d.key} className="inline-flex items-center gap-1"><Icon size={13} /> {label}: <b className="text-negro">{Math.round((d.visits / Math.max(1, s.visits)) * 100)}%</b></span>;
                })}
              </p>
            </section>
            <section className="card">
              <h2 className="h2 flex items-center gap-2"><FileText size={18} className="text-rojo" /> Qué miran</h2>
              <p className="mb-3 text-xs text-negro/60">Veces que se ha abierto cada página.</p>
              <Rows tone="bg-rojo" items={s.pages.slice(0, 15).map((p) => ({ key: p.key, label: WEB_PAGE_LABEL[p.key] ?? titles.get(p.key) ?? "Noticia retirada", n: p.views, href: titles.has(p.key) ? `/noticias/${p.key}` : undefined }))} />
            </section>
          </div>
        </>
      )}

      <p className="text-center text-xs text-negro/60">
        {since && <>Contando desde el {fecha(since)}. </>}No cuentan los robots ni los navegadores en los que se ha entrado en la app: tus propias visitas no salen. Quien entra con dos móviles cuenta como dos personas.{" "}
        <Link href="/club" prefetch={false} className="inline-flex items-center gap-1 font-semibold text-rojo">Ver la web <ExternalLink size={12} /></Link>
      </p>
    </div>
  );
}
