import type { GalaShowData } from "@/lib/temporada/rayos-oro-server";

/** El palmarés en una lista (sobre fondo negro): el Rayo de Oro arriba, los votados y los de las cifras. Sin votos. */
export function Palmares({ g }: { g: GalaShowData }) {
  const names = (i: number) => [...new Set(g.awards[i].nominees.filter((x) => x.winner).map((x) => x.name))].join(", ");
  const rows = g.awards.map((a, i) => ({ key: a.key as string, emoji: a.emoji, label: a.label, names: names(i), note: null as string | null }));
  const star = rows.find((r) => r.key === "rayo_oro");
  const rest = [...rows.filter((r) => r !== star), ...g.numbers.map((n) => ({ key: n.label, emoji: n.emoji, label: n.label, names: n.names, note: n.value }))];
  return (
    <div className="w-full">
      {star && (
        <p className="mb-2 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-dorado/45 to-dorado/10 px-3 py-2 ring-1 ring-dorado">
          <span aria-hidden className="text-3xl">{star.emoji}</span>
          <span className="min-w-0"><span className="block text-xs font-bold uppercase tracking-widest text-dorado">{star.label}</span><b className="sport block text-3xl leading-none">{star.names}</b></span>
        </p>
      )}
      <dl className="rounded-2xl bg-black/50 px-3 ring-1 ring-white/10">
        {rest.map((r) => (
          <div key={r.key} className="flex items-center gap-2.5 border-b border-white/10 py-1.5 last:border-0">
            <span aria-hidden className="w-6 text-center">{r.emoji}</span>
            <dt className="min-w-0 flex-1 text-sm leading-tight text-white/85">{r.label}{r.note && <span className="text-white/60"> · {r.note}</span>}</dt>
            <dd className="max-w-[50%] text-right text-sm font-bold leading-tight text-[#f6dc84]">{r.names}</dd>
          </div>
        ))}
      </dl>
      {g.mentions.length > 0 && (
        <div className="mt-2 rounded-2xl bg-black/50 px-3 py-2 ring-1 ring-white/10">
          <p className="text-xs font-bold uppercase tracking-widest text-dorado">🎖️ Menciones de oro</p>
          <ul className="mt-1 grid gap-x-3 gap-y-0.5 sm:grid-cols-2">
            {g.mentions.map((m) => <li key={m.key} className="text-sm leading-tight text-white/85"><b className="text-[#f6dc84]">{m.name}</b> · {m.label}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
