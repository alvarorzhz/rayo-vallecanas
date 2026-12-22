import { NextResponse } from "next/server";
import { getSession } from "@/lib/sistema/session";
import { olderReleases } from "@/lib/sistema/novedades-server";
import { fecha } from "@/lib/comun/format";

export const dynamic = "force-dynamic";

/** 5.20.0 · Una tanda de versiones anteriores («5.10»), para Novedades: se pide solo al desplegarla. */
export async function GET(req: Request) {
  const s = await getSession();
  const key = new URL(req.url).searchParams.get("tanda");
  const group = olderReleases(s.profile.role !== "player").find((g) => g.key === key);
  if (!group) return NextResponse.json({ error: "No existe esa tanda" }, { status: 404 });
  return NextResponse.json({ releases: group.releases.map((r) => ({ ...r, date: fecha(r.date) })) }, { headers: { "Cache-Control": "no-store" } });
}
