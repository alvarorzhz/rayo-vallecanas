import { NextResponse, type NextRequest } from "next/server";
import { deviceKind } from "@/lib/auditoria/usage";
import { isBot } from "@/lib/auditoria/web-visits";
import { logDbError } from "@/lib/comun/db-result";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 5.22.0 · Suma una visita a la web del club (components/web-visit-tracker.tsx → Gestión → Uso → Web). Sin sesión.
 * No se guarda ni la IP ni nada de quién es. No cuentan los robots ni el equipo: la cookie «rv-app» (src/proxy.ts)
 * dice que en ese navegador se ha entrado en la app. No pasa por el proxy, para no gastar.
 */
export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  try {
    const ua = request.headers.get("user-agent") ?? "";
    const site = request.headers.get("sec-fetch-site");
    if (isBot(ua) || request.cookies.has("rv-app") || (site && site !== "same-origin")) return done;
    const text = await request.text();
    if (text.length > 1000) return done;
    const b = JSON.parse(text) as { page?: unknown; source?: unknown; entry?: unknown; fresh?: unknown; touch?: unknown };
    if (typeof b?.page !== "string" || typeof b.source !== "string") return done;
    const res = await createAdminClient().rpc("track_web_visit", {
      p_page: b.page, p_source: b.source, p_device: deviceKind(ua, Number(b.touch) || 0), p_entry: b.entry === true, p_new: b.fresh === true,
    });
    logDbError(res, "visitas de la web");
  } catch {}
  return done;
}
