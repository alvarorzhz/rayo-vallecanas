import { Plus } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchRivals } from "@/lib/partidos/match-queries";
import { record, type Match } from "@/lib/partidos/matches";
import { Empty, PageHeader } from "@/components/ui";
import { Crest } from "@/components/matches/crest";
import { DeleteButton, RivalForm } from "@/components/matches/match-forms";
import { deleteRival, saveRival } from "../actions";

export const metadata = { title: "Rivales" };

export default async function RivalsPage() {
  const s = await requirePerm("matches", "update");
  const supabase = await createClient();
  const [rivals, { data: games }] = await Promise.all([
    fetchRivals(supabase),
    supabase.from("matches").select("rival_id, status, goals_for, goals_against").returns<Pick<Match, "rival_id" | "status" | "goals_for" | "goals_against">[]>(),
  ]);
  const byRival = new Map<string, typeof games>();
  for (const g of games ?? []) byRival.set(g.rival_id, [...(byRival.get(g.rival_id) ?? []), g]);

  return (
    <>
      <PageHeader title="Rivales" subtitle="Los equipos contra los que jugamos, con su escudo y su campo" back={{ href: "/partidos/liga", label: "Liga" }} />
      {/* 5.27.0 · El alta, tras su botón (abierta si aún no hay rivales) */}
      <details className="mb-6" open={rivals.length === 0 || undefined}>
        <summary className="btn-primary w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden"><Plus size={18} aria-hidden /> Nuevo rival</summary>
        <section className="card mt-3 max-w-2xl"><RivalForm action={saveRival.bind(null, null)} /></section>
      </details>
      <section className="grid min-w-0 items-start gap-2 lg:grid-cols-2">
        {rivals.length === 0 ? (
          <Empty art="shield" title="Sin rivales todavía">Aún no hay rivales. Añade el primero o créalo al meter un partido.</Empty>
        ) : (
          rivals.map((r) => {
            const rows = byRival.get(r.id) ?? [];
            const rec = record(rows);
            return (
              <details key={r.id} className="group rounded-2xl bg-white shadow-sm ring-1 ring-black/5 open:ring-rojo/40">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
                  <Crest rival={r} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{r.name}</span>
                    <span className="block truncate text-xs text-negro/65">{r.home_venue ?? "Sin campo apuntado"}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-negro/65">
                    {rows.length ? <>{rows.length} {rows.length === 1 ? "partido" : "partidos"}{rec.played > 0 && <><br /><b className="text-green-700">{rec.W}V</b> <b>{rec.D}E</b> <b className="text-rojo">{rec.L}D</b></>}</> : "Sin partidos"}
                  </span>
                  <span aria-hidden className="text-negro/40 transition group-open:rotate-90">›</span>
                </summary>
                <div className="space-y-3 border-t border-black/5 p-4">
                  <RivalForm action={saveRival.bind(null, r.id)} rival={r} />
                  {s.can("matches", "delete") && rows.length === 0 && (
                    <DeleteButton action={deleteRival.bind(null, r.id)} label="Eliminar rival" confirmText={`¿Eliminar a ${r.name}?`} />
                  )}
                </div>
              </details>
            );
          })
        )}
      </section>
    </>
  );
}
