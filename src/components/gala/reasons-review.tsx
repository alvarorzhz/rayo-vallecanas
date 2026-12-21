"use client";
import { useState, useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { hideReason } from "@/app/(app)/votaciones/rayos-de-oro/actions";
import { AWARDS } from "@/lib/temporada/rayos-oro";
import type { ReasonRow } from "@/lib/temporada/rayos-oro-server";

function Row({ r }: { r: ReasonRow }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className={`block break-words ${r.hidden ? "text-negro/50 line-through" : ""}`}>«{r.reason}»</span>
        {r.hidden && <span className="block text-xs font-bold text-rojo">No saldrá en la gala</span>}
        {error && <span role="alert" className="block text-xs text-rojo">{error}</span>}
      </span>
      <button type="button" disabled={busy} className="btn-ghost shrink-0 !px-3 !py-1.5 text-sm"
        onClick={() => start(async () => { const x = await hideReason(r.id, !r.hidden); setError(x.ok ? null : x.error); })}>
        {r.hidden ? <><Eye size={15} /> Devolver</> : <><EyeOff size={15} /> Quitar</>}
      </button>
    </li>
  );
}

/** Solo superadministrador: las frases que pueden leerse en la gala, para quitar las que no deban salir. */
export function ReasonsReview({ rows }: { rows: ReasonRow[] }) {
  return (
    <section id="frases" className="card mt-6 scroll-mt-24">
      <h2>Frases para la gala</h2>
      <p className="mb-2 text-sm text-negro/70">Solo lo ves tú. En cada premio sale una frase del ganador, al azar. Aquí no se dice quién la escribió ni a quién votó.</p>
      {rows.length ? AWARDS.map((a) => {
        const mine = rows.filter((r) => r.award === a.key);
        return mine.length ? (
          <div key={a.key} className="mt-3">
            <h3 className="text-sm font-bold">{a.emoji} {a.label}</h3>
            <ul className="divide-y divide-black/5">{mine.map((r) => <Row key={r.id} r={r} />)}</ul>
          </div>
        ) : null;
      }) : <p className="text-sm text-negro/70">Todavía no hay ninguna frase.</p>}
    </section>
  );
}
