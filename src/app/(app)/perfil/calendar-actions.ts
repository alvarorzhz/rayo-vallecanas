"use server";
import { getSession } from "@/lib/sistema/session";
import { appSecret } from "@/lib/comun/app-secret";
import { signCalendarToken } from "@/lib/partidos/calendar-token";
import { siteUrl } from "@/lib/loteria/receipt";

/** 4.32.4 · Enlace personal al calendario con todos los partidos (para suscribirse desde el móvil). */
export async function calendarLink(): Promise<{ url?: string; error?: string }> {
  const s = await getSession();
  if (!s.can("matches")) return { error: "No tienes acceso a los partidos" };
  const token = signCalendarToken(await appSecret("calendar_feed_secret"), s.user.id);
  return { url: `${siteUrl()}/api/calendario/${token}.ics` };
}
