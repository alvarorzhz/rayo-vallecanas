import { ChevronDown } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CHANGELOG, visibleChanges } from "@/lib/changelog";
import { getSession } from "@/lib/session";
import { fecha } from "@/lib/format";
import { groupOlderReleases, RECENT_RELEASES } from "@/lib/novedades";

export const metadata = { title: "Novedades" };

const BULLET = "relative pl-4 before:absolute before:left-0 before:top-[0.55em] before:h-1.5 before:w-2 before:-skew-x-[25deg] before:bg-rojo/70";

/**
 * 4.45.2 · Solo las últimas versiones van en tarjetas; las anteriores, plegadas por tandas. Con las 160 versiones en
 * tarjetas la página medía unos 68 000 px en el móvil y cada tarjeta llevaba su animación al hacer scroll: Safari del
 * iPhone se quedaba sin memoria y avisaba de que la página «ha fallado repetidamente».
 */
export default async function NovedadesPage() {
  const s = await getSession();
  const staff = s.profile.role !== "player";
  // A los jugadores no se les cuentan las cosas de gestión; la versión actual sale siempre (con lo que haya para ellos)
  const log = CHANGELOG.map((r) => ({ ...r, list: visibleChanges(r, staff) })).filter((r, i) => i === 0 || r.list.length > 0);
  const recent = log.slice(0, RECENT_RELEASES);
  const months = groupOlderReleases(log.slice(RECENT_RELEASES));
  return (
    <>
      <PageHeader title="Novedades" subtitle="Historial de versiones de la app" />
      <ol className="relative mx-auto max-w-2xl space-y-4 pl-6 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-0.5 before:bg-black/10 sm:pl-8">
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
                          <span className="badge shrink-0 -skew-x-[10deg] bg-negro px-2 font-mono text-[11px] not-italic text-white">v{r.version}</span>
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
