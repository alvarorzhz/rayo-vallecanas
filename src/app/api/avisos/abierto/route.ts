import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logDbError } from "@/lib/comun/db-result";

export const dynamic = "force-dynamic";

/**
 * 4.69.0 · Apunta que alguien ha tocado un aviso (lo llama el service worker). Solo con sesión, y una vez por
 * aviso y persona (push_opened). Sirve para Gestión → Uso → Avisos que se abren.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const pid = Number((body as { pid?: unknown }).pid);
  if (Number.isSafeInteger(pid) && pid > 0) {
    const supabase = await createClient();
    logDbError(await supabase.rpc("push_opened", { p_log: pid }), "avisos (abierto)");
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
