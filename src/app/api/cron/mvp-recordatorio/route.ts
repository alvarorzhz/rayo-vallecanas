import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { remindMvpVoters } from "@/lib/mvp/mvp-remind";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * 4.65.0 · Recordatorio del MVP: si una votación cierra mañana, a las 23:xx de Madrid se avisa a quien aún
 * no ha votado. Vercel la lanza dos veces cada noche (21:00 y 22:00 UTC, en algún momento de esa hora en el
 * plan gratis) para cubrir horario de verano e invierno: solo actúa la que cae en las 23 de Madrid.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, ...(await remindMvpVoters()) });
}

export const GET = cronRoute("mvp-recordatorio", run);
