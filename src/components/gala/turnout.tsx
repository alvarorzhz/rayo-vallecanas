import { Users } from "lucide-react";
import { AWARDS, type Turnout } from "@/lib/temporada/rayos-oro";

/** 5.7.0 · Para todos: cuántos han votado ya, sin nombres. */
export function TurnoutLine({ voters, total }: { voters: number; total: number }) {
  return (
    <div className="mb-3 flex items-center gap-3 text-sm font-semibold">
      <span className="flex shrink-0 items-center gap-1.5"><Users size={16} aria-hidden /> Han votado {voters} de {total}</span>
      <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-black/10"><span className="block h-full rounded-full bg-dorado" style={{ width: `${total ? (voters / total) * 100 : 0}%` }} /></span>
    </div>
  );
}

const Group = ({ title, names }: { title: string; names: string[] }) => names.length ? (
  <div className="mt-3">
    <h3 className="text-sm font-bold">{title} <span className="font-normal text-negro/70">· {names.length}</span></h3>
    <ul className="mt-1.5 flex flex-wrap gap-1.5">{names.map((n, i) => <li key={i} className="rounded-full bg-gris px-2.5 py-1 text-sm">{n}</li>)}</ul>
  </div>
) : null;

/** Solo superadministrador: quién ha terminado, quién va a medias y quién falta. Nunca a quién ha votado cada uno. */
export function TurnoutList({ t }: { t: Turnout }) {
  return (
    <section className="card mt-6">
      <h2>Quién ha votado</h2>
      <p className="text-sm text-negro/70">Solo lo ves tú. Aquí no se dice a quién ha votado cada uno: eso es secreto.</p>
      <Group title="✅ Han terminado" names={t.done} />
      <Group title="⏳ A medias" names={t.partial.map((p) => `${p.name} · ${p.n} de ${AWARDS.length}`)} />
      <Group title="💤 No han empezado" names={t.none} />
    </section>
  );
}
