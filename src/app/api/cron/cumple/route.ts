import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { todayMadrid } from "@/lib/partidos/matches";
import { squadBirthdays } from "@/lib/fiestas/birthday-push";
import { ensureBirthdayGreeting } from "@/lib/fiestas/birthday-greeting";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * 4.35.0 · Cada mañana, antes de los avisos: Don Rayo graba la felicitación de quien cumple años hoy
 * (texto de la IA y su voz, una vez por jugador y año). Si falla, Inicio lo vuelve a intentar por detrás.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  const today = todayMadrid();
  const b = await squadBirthdays(today, 0);
  const out: Record<string, string> = {};
  for (const r of b.today) out[r.player_id] = await ensureBirthdayGreeting(r.player_id, Number(today.slice(0, 4))).catch(() => "error");
  return NextResponse.json({ ok: true, greetings: out });
}

/** 4.39.0 · Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("cumple", run);
