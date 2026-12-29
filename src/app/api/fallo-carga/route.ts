import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cleanMessage, cleanPath } from "@/lib/auditoria/error-log";
import { loadDetails, phoneVersion, withDetails, type LoadReport } from "@/lib/auditoria/load-report";
import { deviceKind } from "@/lib/auditoria/usage";
import { logDbError } from "@/lib/comun/db-result";

/** 4.30.4 · El vigía de arranque avisa de que la app lleva 12 s (15 hasta la 5.21.0) sin arrancar, o una pantalla sin llegar (components/last-view.tsx) (Gestión → Uso → Fallos). 5.47.1 · Con los datos para saber por qué (load-report.ts). */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { path?: string; errors?: string; online?: boolean; screen?: boolean } & LoadReport;
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return new NextResponse(null, { status: 204 });
    const extra = [body.online === false ? "sin conexión" : "", body.errors ? `fallos: ${body.errors}` : ""].filter(Boolean).join(" · ");
    const ua = request.headers.get("user-agent") ?? "";
    const text = cleanMessage(`${body.screen === true ? "Una pantalla tardó" : "La app se quedó cargando"} más de 12 s${body.screen === true ? " en abrirse" : ""}${extra ? ` (${extra})` : ""}`);
    const res = await supabase.rpc("log_app_error", {
      p_kind: "js",
      p_path: cleanPath(String(body.path ?? "/")),
      p_message: withDetails(text, loadDetails(body, ua, Date.now())),
      p_digest: null,
      // 5.47.2 · La del móvil, no la del servidor: tras publicar una versión no son la misma, y engañaba
      p_version: phoneVersion(body),
      p_device: deviceKind(ua),
    });
    logDbError(res, "registro de fallos (arranque)");
  } catch {}
  return new NextResponse(null, { status: 204 });
}
