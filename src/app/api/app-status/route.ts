import { NextResponse } from "next/server";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { APP_VERSION } from "@/lib/sistema/changelog";

export const dynamic = "force-dynamic";

/**
 * 4.31.0 · Marcas de los mandos (forzar actualización y último cambio), que la app mira al cambiar de pantalla.
 * 4.38.5 · Y la versión publicada, para que el móvil se ponga al día (y salga la ventana de Novedades).
 */
export async function GET() {
  const st = await getPublicStatus();
  return NextResponse.json({ reload_at: st.reload_at, updated_at: st.updated_at, version: APP_VERSION }, { headers: { "Cache-Control": "no-store" } });
}
