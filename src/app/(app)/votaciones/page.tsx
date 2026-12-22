import Link from "next/link";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { Empty, PageHeader } from "@/components/ui";
import { PollCard } from "@/components/polls/poll-card";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SuperVote } from "@/components/polls/poll-forms";
import { choiceLabel, type Poll } from "@/lib/votaciones/polls";

import { RayosCard } from "@/components/gala/home-card";
import { fetchGalaHome } from "@/lib/temporada/rayos-oro-server";

export const metadata = { title: "Votaciones" };

export default async function PollsPage({ searchParams }: { searchParams: Promise<{ nueva?: string }> }) {
  const { nueva } = await searchParams;
  const s = await getSession();
  const canManage = s.can("users", "update") || s.can("lottery_admin", "update");
  const supabase = await createClient();
  // 4.39.0 · El superadministrador puede quitar votos: quién ha votado (y qué, salvo en las secretas)
  const isSuper = s.realRole === "superadmin" && !s.viewingAs;
  const boardP = supabase.rpc("poll_board", { p_limit: 50 }).then((r) => (r.data ?? []) as Poll[]);
  // 5.20.0 · Los votos se piden en cuanto llegan las votaciones, sin esperar a la gala
  const [polls, votes, rayos] = await Promise.all([
    boardP,
    boardP.then((list) => (isSuper && list.length
      ? createAdminClient().from("poll_votes").select("poll_id, user_id, vote, choice, voted_at, who:profiles(full_name)")
          .in("poll_id", list.map((p) => p.id)).order("voted_at", { ascending: false }).then((r) => r.data)
      : null)),
    s.can("squad") && s.can("matches") ? fetchGalaHome(supabase, s.user.id) : null,
  ]);
  const superVotes = new Map<string, SuperVote[]>();
  if (isSuper && polls.length) {
    const secret = new Set(polls.filter((p) => p.anonymous).map((p) => p.id));
    for (const p of polls) superVotes.set(p.id, []);
    const byId = new Map(polls.map((p) => [p.id, p]));
    for (const v of (votes ?? []) as unknown as { poll_id: string; user_id: string; vote: boolean | null; choice: number | null; who: { full_name: string } | null }[])
      superVotes.get(v.poll_id)?.push({ user_id: v.user_id, name: v.who?.full_name ?? "Antiguo miembro", label: secret.has(v.poll_id) ? null : choiceLabel(byId.get(v.poll_id)!, v) });
  }
  const sv = (id: string) => (isSuper ? superVotes.get(id) ?? [] : null);
  const open = polls.filter((p) => p.open);
  const closed = polls.filter((p) => !p.open);

  return (
    <>
      <PageHeader title="Votaciones" subtitle="Preguntas de sí o no, o con varias opciones, para decidir entre todos."
        actions={canManage ? <Link href="/admin/avisos?tipo=votacion" className="btn-primary"><Plus size={16} /> Nueva votación</Link> : undefined} />
      {nueva && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">¡Votación lanzada! Les ha llegado el aviso a quienes lo tienen activado.</div>}

      {rayos && <RayosCard h={rayos} />}

      <section aria-label="Abiertas" className="mb-8 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-negro/65">Abiertas · {open.length}</h2>
        {open.length ? (
          <div className="grid gap-4 lg:grid-cols-2">{open.map((p) => <PollCard key={p.id} p={p} canManage={canManage} superVotes={sv(p.id)} />)}</div>
        ) : (
          <Empty art="ballot" title="Urna vacía">No hay ninguna votación abierta ahora mismo.</Empty>
        )}
      </section>

      {closed.length > 0 && (
        <section aria-label="Cerradas" className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-negro/65">Cerradas</h2>
          <div className="grid gap-4 lg:grid-cols-2">{closed.map((p) => <PollCard key={p.id} p={p} canManage={canManage} superVotes={sv(p.id)} />)}</div>
        </section>
      )}
    </>
  );
}
