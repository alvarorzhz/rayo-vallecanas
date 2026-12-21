import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureGalaScript, fetchEdition, galaTick } from "@/lib/temporada/rayos-oro-server";
import { galaStage, onHome } from "@/lib/temporada/rayos-oro";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * 5.4.0 · Gala «Rayos de Oro». Dos vueltas al día: por la mañana recuerda votar y, el día de la gala, prepara a Don Rayo;
 * a la hora de la gala avisa a todos (y vuelve a intentar la voz si por la mañana falló). El resto del año no hace nada.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  const { sent } = await galaTick();
  const e = await fetchEdition(createAdminClient() as unknown as Parameters<typeof fetchEdition>[0]);
  const script = e && onHome(e) && galaStage(e) !== "voting" ? await ensureGalaScript(e) : null;
  return NextResponse.json({ ok: true, sent: sent.length, script });
}

/** Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("gala", run);
