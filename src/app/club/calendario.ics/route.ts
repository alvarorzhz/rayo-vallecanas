import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/comun/site";
import type { ClubSeason } from "@/lib/partidos/club-web";
import { clubCalendar } from "@/lib/partidos/ics";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

/**
 * 5.28.0 · Los partidos para la afición: el móvil se suscribe a esta dirección y se pone al día solo. Es la misma para
 * todos y sale de club_season_public(), la función pública de la web: ni notas, ni convocatoria, ni jugadores.
 * No pasa por el proxy (src/proxy.ts) y Vercel guarda la respuesta 15 minutos: los calendarios la piden a todas horas.
 */
export async function GET() {
  // Con la web cerrada o un fallo se contesta 503: el calendario conserva lo que tenía en vez de vaciarse
  const retry = { status: 503, headers: { "Retry-After": "3600", "Cache-Control": "no-store" } };
  if ((await getPublicStatus()).public_closed) return new NextResponse("La web está cerrada un momento", retry);
  const { data, error } = await createPublicClient().rpc("club_season_public");
  if (error) return new NextResponse("No se pudo leer el calendario", retry);
  const { season, matches } = data as ClubSeason;
  return new NextResponse(clubCalendar(matches, season, `${SITE_URL}/club/partidos`), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="rayo-vallecanas.ics"',
      "Cache-Control": "public, max-age=0, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}
