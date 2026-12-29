import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logDbError } from "@/lib/comun/db-result";

export const dynamic = "force-dynamic";

/**
 * 4.52.2 · Qué novedades consta en la cuenta que ya vio, preguntado a Supabase Auth en el momento.
 * La sesión de cada pantalla lleva una copia que puede tener hasta una hora (el token), así que antes
 * de enseñar la ventana se mira aquí por si las cerró hace un rato en otro dispositivo. Solo se llama
 * cuando hay algo que anunciar. Si falla, devuelve null y manda lo del propio móvil.
 * 5.31.1 · Era una acción de servidor, y mientras contestaba React no terminaba de arrancar Inicio.
 */
export async function GET() {
  let seen: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    const v = error ? null : (data.user?.user_metadata as { novedades?: unknown } | undefined)?.novedades;
    if (typeof v === "string") seen = v;
  } catch {}
  return NextResponse.json({ seen }, { headers: { "Cache-Control": "no-store" } });
}

/** 5.47.2 · Apunta en la cuenta la versión vista y renueva la sesión, sin volver a preparar la pantalla (components/save-seen.ts). */
export async function POST(request: Request) {
  const { version } = (await request.json().catch(() => ({}))) as { version?: unknown };
  if (typeof version !== "string" || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)) return new NextResponse(null, { status: 400 });
  try {
    const supabase = await createClient();
    const res = await supabase.auth.updateUser({ data: { novedades: version } });
    logDbError(res, "novedades vistas");
    if (!res.error) await supabase.auth.refreshSession();
  } catch {}
  return new NextResponse(null, { status: 204 });
}
