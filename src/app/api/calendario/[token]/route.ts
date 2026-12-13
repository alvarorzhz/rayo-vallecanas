import { NextResponse } from "next/server";
import { appSecret } from "@/lib/comun/app-secret";
import { readCalendarToken } from "@/lib/partidos/calendar-token";
import { tokenRevoked } from "@/lib/push/token-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { matchesCalendar } from "@/lib/partidos/ics";
import { byKickoff, type MatchRow } from "@/lib/partidos/matches";
import { addDays } from "@/lib/partidos/matchday";
import { madridDay } from "@/lib/comun/dates";
import { siteUrl } from "@/lib/loteria/receipt";

export const dynamic = "force-dynamic";

/** Cuánto hacia atrás salen partidos ya jugados (para ver los resultados en el calendario). */
const PAST_DAYS = 400;

/**
 * 4.32.4 · Calendario con todos los partidos para suscribirse desde el móvil (Google, Apple, Outlook).
 * El móvil lo pide sin sesión, así que va con un enlace personal firmado (lib/partidos/calendar-token.ts).
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = readCalendarToken(await appSecret("calendar_feed_secret"), token.replace(/\.ics$/i, ""));
  if (!t) return new NextResponse("Enlace no válido", { status: 404 });
  const admin = createAdminClient();
  const [{ data: allowed }, revoked] = await Promise.all([
    admin.rpc("users_with_perm", { p_module: "matches", p_action: "read" }),
    tokenRevoked(t.userId, t.issuedAt),
  ]);
  const ok = Array.isArray(allowed) && allowed.some((id: unknown) => id === t.userId);
  if (!ok || revoked) return new NextResponse("Este enlace ya no vale. Vuelve a añadir el calendario desde la app.", { status: 410 });

  const { data, error } = await admin.from("matches").select("*, rival:rivals!inner(*)")
    .gte("match_date", addDays(madridDay(), -PAST_DAYS)).returns<MatchRow[]>();
  if (error) return new NextResponse("No se pudo leer el calendario", { status: 503 });

  return new NextResponse(matchesCalendar((data ?? []).sort(byKickoff), siteUrl()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="rayo-vallecanas.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
