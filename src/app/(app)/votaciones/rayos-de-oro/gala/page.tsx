import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { fetchEdition, fetchGalaShow, galaTick, galaTickDue, galaVoiceTick } from "@/lib/temporada/rayos-oro-server";
import { galaStage, voiceWanted } from "@/lib/temporada/rayos-oro";
import { RayosShow } from "@/components/gala/rayos-show";

export const metadata = { title: "Gala Rayos de Oro" };

/** La gala a pantalla completa. Antes de su hora (o sin premios), vuelve a la página de los Rayos de Oro. */
export default async function RayosGalaPage() {
  const s = await requirePerm("squad");
  const supabase = await createClient();
  const e = await fetchEdition(supabase);
  if (!e || galaStage(e) !== "open") redirect("/votaciones/rayos-de-oro");
  if (galaTickDue(e, "open")) after(() => galaTick());
  if (voiceWanted(e)) after(() => galaVoiceTick(e));
  const data = await fetchGalaShow(supabase, e, s.user.id);
  if (!data.awards.length) redirect("/votaciones/rayos-de-oro");
  return <RayosShow g={data} closeHref="/votaciones/rayos-de-oro?vista=1" />;
}
