import { after, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureBomboVoice, readBomboVoice } from "@/lib/loteria/bombo-voice-server";

export const runtime = "nodejs";
export const maxDuration = 180; // 4.64.3 · la voz de Don Rayo puede tardar hasta ~2,5 min

/**
 * 4.64.0 · Dónde está la voz de Don Rayo para el bombo (y qué trozo es cada pieza). Si aún no existe, se
 * graba por detrás (una sola vez para todas las rifas) y mientras tanto el bombo usa la voz del móvil.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const voice = await readBomboVoice().catch(() => null);
  if (!voice) after(() => ensureBomboVoice().catch(() => null));
  return NextResponse.json({ voice }, { headers: { "Cache-Control": "private, no-store" } });
}
