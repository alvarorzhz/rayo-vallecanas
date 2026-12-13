import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { capsuleTick } from "@/lib/temporada/capsule-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Cápsula del tiempo (v4.26.0). La lanza Vercel Cron cada noche (vercel.json), después de los partidos:
 * avisa al equipo cuando se abre una cápsula y, tres días antes de cerrarse, recuerda escribir
 * a quien aún no lo ha hecho. Nunca lee lo que hay dentro.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  return NextResponse.json(await capsuleTick());
}

/** 4.39.0 · Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("capsula", run);
