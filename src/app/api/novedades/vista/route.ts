import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
