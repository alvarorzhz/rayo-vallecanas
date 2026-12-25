import { WEATHER_KINDS, weatherHeadline, type WeatherStat } from "@/lib/partidos/weather-history";

/** 5.35.0 · Estadísticas: cómo se nos da cada tiempo. No sale hasta que hay tres partidos con el tiempo guardado. */
export function WeatherBoard({ stats }: { stats: WeatherStat[] }) {
  // Todo partido es despejado, nublado, de niebla, de lluvia o de nieve; frío, calor y viento se suman a eso
  const games = stats.filter((s) => s.kind !== "frio" && s.kind !== "calor" && s.kind !== "viento").reduce((n, s) => n + s.r.played, 0);
  if (games < 3) return null;
  const headline = weatherHeadline(stats);
  return (
    <section aria-label="Según el tiempo" className="anim-rise mb-4 overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <h2 className="sport text-xl font-black uppercase italic leading-none">Según el tiempo</h2>
      {headline && <p className="mt-1.5 text-sm font-bold">{headline}.</p>}
      <ul className="mt-3 space-y-2">
        {stats.map(({ kind, r }) => {
          const k = WEATHER_KINDS[kind];
          return (
            <li key={kind} className="flex items-center gap-2.5 text-sm">
              <span aria-hidden className="w-6 text-center text-xl leading-none">{k.icon}</span>
              <span className="w-[5.5rem] shrink-0 font-bold">{k.name}</span>
              <span aria-hidden className="flex h-2.5 flex-1 gap-0.5 overflow-hidden rounded-full bg-black/[0.06]">
                {r.W > 0 && <span className="bg-green-600" style={{ flex: r.W }} />}
                {r.D > 0 && <span className="bg-neutral-400" style={{ flex: r.D }} />}
                {r.L > 0 && <span className="rojo-fijo bg-rojo" style={{ flex: r.L }} />}
              </span>
              <span className="w-20 shrink-0 text-right tabular-nums text-negro/70">
                <span aria-hidden>{r.W}G {r.D}E {r.L}P</span>
                <span className="sr-only">{r.W} ganados, {r.D} empatados y {r.L} perdidos</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-negro/60">El tiempo en Salamanca a la hora de cada partido. Uno con frío y lluvia cuenta en los dos.</p>
    </section>
  );
}
