import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/finanzas/finance";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { seasonFromSlug, seasonSlug, shirtName } from "@/lib/plantilla/squad";
import { PageHeader } from "@/components/ui";
import { PlayerForm } from "@/components/squad/player-form";
import { createPlayer } from "../actions";
import { BoardMessage } from "@/components/board-message";

export const metadata = { title: "Nuevo jugador" };

export default async function NewPlayerPage({ searchParams }: { searchParams: Promise<{ temporada?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await requirePerm("squad", "create");
  const season = seasonFromSlug(sp.temporada) ?? seasonOf();
  const supabase = await createClient();
  const roster = await fetchRoster(supabase, season);
  const used = roster
    .filter((r) => r.number != null && r.status !== "left")
    .map((r) => ({ number: r.number!, name: shirtName(r.player) }))
    .sort((a, b) => a.number - b.number);
  return (
    <>
      <PageHeader title="Fichar jugador" subtitle={`Alta en la plantilla de la temporada ${season}`} back={{ href: `/plantilla?temporada=${seasonSlug(season)}`, label: "Plantilla" }} />
      {sp.ok && <BoardMessage className="mb-4">¡Fichado! Puedes dar de alta al siguiente.</BoardMessage>}
      <PlayerForm key={sp.ok ?? "new"} action={createPlayer} season={season} usedNumbers={used} canCreate={s.can("squad", "create")} canPrivate={s.can("squad_private", "update")} />
    </>
  );
}
