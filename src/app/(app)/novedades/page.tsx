import Link from "next/link";
import { ChevronDown, Search, X } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CHANGELOG, visibleChanges } from "@/lib/sistema/changelog";
import { getSession } from "@/lib/sistema/session";
import { fecha } from "@/lib/comun/format";
import { groupOlderReleases, highlightParts, RECENT_RELEASES, searchReleases, searchWords } from "@/lib/sistema/novedades";

export const metadata = { title: "Novedades" };

const BULLET = "relative pl-4 before:absolute before:left-0 before:top-[0.55em] before:h-1.5 before:w-2 before:-skew-x-[25deg] before:bg-rojo/70";

/**
 * 4.45.2 · Solo las últimas versiones van en tarjetas; las anteriores, plegadas por tandas. Con las 160 versiones en
 * tarjetas la página medía unos 68 000 px en el móvil y cada tarjeta llevaba su animación al hacer scroll: Safari del
 * iPhone se quedaba sin memoria y avisaba de que la página «ha fallado repetidamente».
 */
/** 4.62.0 · Un texto con las palabras buscadas resaltadas. */
function Hl({ text, words }: { text: string; words: string[] }) {
  return <>{highlightParts(text, words).map((p, i) => (p.hit ? <mark key={i} className="rounded-sm bg-dorado/40 px-0.5 text-inherit">{p.text}</mark> : p.text))}</>;
}

export default async function NovedadesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [s, sp] = await Promise.all([getSession(), searchParams]);
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q ?? "").trim().slice(0, 60);
  const words = searchWords(q);
  const staff = s.profile.role !== "player";
  // A los jugadores no se les cuentan las cosas de gestión; la versión actual sale siempre (con lo que haya para ellos)
  const log = CHANGELOG.map((r) => ({ ...r, list: visibleChanges(r, staff) })).filter((r, i) => i === 0 || r.list.length > 0);
  const found = words.length ? searchReleases(log, words) : null;
  const recent = found ? [] : log.slice(0, RECENT_RELEASES);
  const months = found ? [] : groupOlderReleases(log.slice(RECENT_RELEASES));
  return (
    <>
      <PageHeader title="Novedades" subtitle="Historial de versiones de la app" />
      {/* 4.62.0 · Buscador: formulario normal (GET ?q=), se busca en el servidor sin mandar el registro entero al móvil */}
      <form role="search" action="/novedades" className="relative mx-auto mb-5 max-w-2xl">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-negro/45" />
        <input type="search" name="q" defaultValue={q} maxLength={60} enterKeyHint="search" autoComplete="off"
          aria-label="Buscar en las novedades" placeholder="Buscar: convocatoria, rifa…" className="input pl-10 pr-24 [&::-webkit-search-cancel-button]:appearance-none" />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {q && (
            <Link href="/novedades" aria-label="Quitar la búsqueda" className="grid h-8 w-8 place-items-center rounded-full text-negro/55 hover:bg-black/5"><X size={16} /></Link>
          )}
          <button type="submit" className="rounded-lg bg-negro px-3 py-1.5 text-xs font-bold text-white">Buscar</button>
        </div>
      </form>

      {found && (
        <section className="mx-auto max-w-2xl" aria-live="polite">
          <p className="mb-3 text-sm text-negro/70">
            {found.length === 0 ? <>Ninguna versión habla de «{q}». Prueba con otra palabra.</> : <>{found.length} {found.length === 1 ? "versión habla" : "versiones hablan"} de «{q}»{found.length > 60 ? "; salen las 60 más recientes" : ""}.</>}
          </p>
          {/* Sin .card ni .reveal: pueden ser muchas y se animarían todas al hacer scroll (4.45.2) */}
          <ul className="divide-y divide-black/5 rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
            {found.slice(0, 60).map((r) => (
              <li key={r.version} className="px-4 py-3">
                <div className="mb-1.5 flex items-baseline gap-2 text-sm">
                  <span className="badge shrink-0 -skew-x-[10deg] bg-negro px-2 font-mono text-xs not-italic text-white">v{r.version}</span>
                  <span className="min-w-0 flex-1 font-semibold"><Hl text={r.title} words={words} /></span>
                  <span className="shrink-0 text-xs text-negro/65">{fecha(r.date)}</span>
                </div>
                <ul className="space-y-1.5 text-sm text-negro/80">
                  {(r.list.length ? r.list : ["Arreglos y mejoras por dentro."]).map((c) => <li key={c} className={BULLET}><Hl text={c} words={words} /></li>)}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol hidden={!!found} className="relative mx-auto max-w-2xl space-y-4 pl-6 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-0.5 before:bg-black/10 sm:pl-8">
        {recent.map((r, i) => (
          <li key={r.version} className="relative">
            {/* Punto de la línea del tiempo: rojo y latiendo en la versión actual */}
            <span aria-hidden className={`absolute -left-6 top-5 h-4 w-4 rounded-full ring-4 ring-gris sm:-left-8 ${i === 0 ? "bg-rojo" : "bg-negro/25"}`}>
              {i === 0 && <span className="absolute inset-0 animate-ping rounded-full bg-rojo/60" />}
            </span>
            <div className={`card reveal ${i === 0 ? "ring-2 ring-rojo/30" : ""}`}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 font-bold">
                  <span className={`badge shrink-0 -skew-x-[10deg] px-2.5 font-mono not-italic ${i === 0 ? "bg-rojo text-white" : "bg-negro text-white"}`}>v{r.version}</span>
                  {r.title}
                </h2>
                <span className="text-xs text-negro/65">{fecha(r.date)}{i === 0 ? " · versión actual" : ""}</span>
              </div>
              <ul className="space-y-1.5 text-sm text-negro/80">
                {(r.list.length ? r.list : ["Arreglos y mejoras por dentro."]).map((c) => (
                  <li key={c} className={BULLET}>{c}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>

      {months.length > 0 && (
        <section className="mx-auto mt-8 max-w-2xl">
          <h2 className="mb-3 text-sm font-black uppercase tracking-widest text-negro/65">Versiones anteriores</h2>
          {/* Sin .card: las tarjetas de dentro de <main> se animan al hacer scroll, y aquí no hace falta */}
          <div className="space-y-2">
            {months.map((m) => (
              <details key={m.key} className="group rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">{m.label}<span className="block text-xs font-semibold text-negro/65">{m.dates}</span></span>
                  <span className="flex items-center gap-2 text-xs font-semibold text-negro/65">
                    {m.releases.length} {m.releases.length === 1 ? "versión" : "versiones"}
                    <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <ul className="divide-y divide-black/5 border-t border-black/5">
                  {m.releases.map((r) => (
                    <li key={r.version}>
                      <details className="group/v">
                        <summary className="flex cursor-pointer list-none items-baseline gap-2 px-4 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
                          <span className="badge shrink-0 -skew-x-[10deg] bg-negro px-2 font-mono text-xs not-italic text-white">v{r.version}</span>
                          <span className="min-w-0 flex-1 font-semibold">{r.title}</span>
                          <span className="shrink-0 text-xs text-negro/65">{fecha(r.date)}</span>
                        </summary>
                        <ul className="space-y-1.5 px-4 pb-3 text-sm text-negro/80">
                          {r.list.map((c) => <li key={c} className={BULLET}>{c}</li>)}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
