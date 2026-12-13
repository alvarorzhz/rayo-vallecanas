import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchRivals } from "@/lib/partidos/match-queries";
import { todayMadrid } from "@/lib/partidos/matches";
import { PageHeader } from "@/components/ui";
import { MatchForm } from "@/components/matches/match-forms";
import { createMatch } from "../actions";
import { BoardMessage } from "@/components/board-message";

export const metadata = { title: "Nuevo partido" };

export default async function NewMatchPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  await requirePerm("matches", "create");
  const supabase = await createClient();
  const rivals = await fetchRivals(supabase);
  return (
    <>
      <PageHeader title="Nuevo partido" subtitle="Añádelo al calendario de la temporada" back={{ href: "/partidos", label: "Partidos" }} />
      {sp.ok && <BoardMessage className="mb-4">¡Partido añadido! Puedes meter el siguiente.</BoardMessage>}
      <MatchForm key={sp.ok ?? "new"} action={createMatch} rivals={rivals} defaultDate={todayMadrid()} />
    </>
  );
}
