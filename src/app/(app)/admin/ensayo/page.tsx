import { redirect } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { fetchMentionMatches } from "@/lib/temporada/rayos-oro-server";
import { seasonOf } from "@/lib/comun/season";
import { PageHeader } from "@/components/ui";
import { madridDay } from "@/lib/comun/dates";
import { GalaRehearsal } from "@/components/admin/ensayo-gala";
import { TurnRehearsal } from "@/components/admin/ensayo-relevo";
import { BomboRehearsal, MatchRehearsal, PushRehearsal } from "@/components/admin/ensayo";

export const metadata = { title: "Modo ensayo" };
// La voz de Don Rayo puede tardar (rehearseGalaVoice)
export const maxDuration = 180;

/**
 * 4.61.0 · Gestión → Control → Ensayo (solo superadministrador): probar avisos, el bombo de la rifa,
 * la gala del MVP, la de los Rayos de Oro (5.7.0), el relevo entre ligas (5.30.0) y la pantalla de ¡GOOOL! sin que le llegue a nadie más ni se guarde nada.
 */
export default async function RehearsalPage() {
  const s = await getSession();
  if (s.realRole !== "superadmin") redirect("/?error=permiso");
  const supabase = await createClient();
  const [all, matches] = await Promise.all([fetchRoster(supabase, seasonOf()).catch(() => []), fetchMentionMatches(supabase, seasonOf()).catch(() => [])]);
  const roster = all.filter((r) => r.status !== "left");
  return (
    <>
      <PageHeader title="Modo ensayo" subtitle="Prueba lo que verá el equipo antes de hacerlo de verdad. Todo pasa solo en tu pantalla: no se guarda nada ni le llega a nadie más." />
      <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
        <FlaskConical size={14} /> Ensayo: solo lo ves tú
      </p>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="lg:col-span-2"><GalaRehearsal roster={roster} matches={matches} me={s.user.id} year={Number(madridDay().slice(0, 4))} /></div>
        <div className="lg:col-span-2"><TurnRehearsal /></div>
        <PushRehearsal />
        <BomboRehearsal />
        <div className="lg:col-span-2"><MatchRehearsal roster={roster} me={s.user.id} /></div>
      </div>
    </>
  );
}
