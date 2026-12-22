import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cleanMessage, cleanPath } from "@/lib/auditoria/error-log";
import { deviceKind } from "@/lib/auditoria/usage";
import { APP_VERSION } from "@/lib/sistema/changelog";
import { logDbError } from "@/lib/comun/db-result";

/** 4.30.4 · El vigía de arranque avisa de que la app lleva 12 s (15 hasta la 5.21.0) sin arrancar, o una pantalla sin llegar (components/last-view.tsx) (Gestión → Uso → Fallos). */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { path?: string; errors?: string; online?: boolean; screen?: boolean };
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return new NextResponse(null, { status: 204 });
    const extra = [body.online === false ? "sin conexión" : "", body.errors ? `fallos: ${body.errors}` : ""].filter(Boolean).join(" · ");
    const res = await supabase.rpc("log_app_error", {
      p_kind: "js",
      p_path: cleanPath(String(body.path ?? "/")),
      p_message: cleanMessage(`${body.screen === true ? "Una pantalla tardó" : "La app se quedó cargando"} más de 12 s${body.screen === true ? " en abrirse" : ""}${extra ? ` (${extra})` : ""}`),
      p_digest: null,
      p_version: APP_VERSION,
      p_device: deviceKind(request.headers.get("user-agent") ?? ""),
    });
    logDbError(res, "registro de fallos (arranque)");
  } catch {}
  return new NextResponse(null, { status: 204 });
}
