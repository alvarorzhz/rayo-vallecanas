import { NextResponse } from "next/server";
import { countPending } from "@/lib/sistema/pending-server";

export const dynamic = "force-dynamic";

/** 4.46.0 · El número del icono de la app (lo pide el service worker al llegar un aviso y la app al volver). */
export async function GET() {
  const count = await countPending();
  return NextResponse.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
