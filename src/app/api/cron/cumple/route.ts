import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/cron";
import { todayMadrid } from "@/lib/matches";
import { squadBirthdays } from "@/lib/birthday-push";
import { ensureBirthdayGreeting } from "@/lib/birthday-greeting";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * 4.35.0 · Cada mañana, antes de los avisos: Don Rayo graba la felicitación de quien cumple años hoy
 * (texto de la IA y su voz, una vez por jugador y año). Si falla, Inicio lo vuelve a intentar por detrás.
 */
export async function GET(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  const today = todayMadrid();
  const b = await squadBirthdays(today, 0);
  const out: Record<string, string> = {};
  for (const r of b.today) out[r.player_id] = await ensureBirthdayGreeting(r.player_id, Number(today.slice(0, 4))).catch(() => "error");
  return NextResponse.json({ ok: true, greetings: out });
}
