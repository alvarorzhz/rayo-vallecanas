import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { appSecret } from "@/lib/comun/app-secret";
import { readToken, signToken } from "@/lib/push/signed-token";
import { tokenRevoked } from "@/lib/push/token-guard";
import { SITE_URL } from "@/lib/comun/site";
import { callupLinkExpiry } from "@/lib/convocatorias/callup-wa";

/**
 * 4.60.0 · Enlace personal del WhatsApp de la convocatoria: /convocatoria/<token>.
 * Va firmado para ese partido y esa FICHA de jugador (también vale para quien no tiene cuenta en la app).
 * Al contrario que los botones del aviso push, sirve varias veces: el jugador puede cambiar su respuesta
 * mientras la convocatoria siga abierta (el enlace le llega a su chat privado, como su propia ficha).
 * Caduca el día siguiente al partido (como mucho 15 días) y, si la ficha tiene cuenta, deja de valer
 * cuando a esa persona le cierran las sesiones, cambia la contraseña o la desactivan.
 * Misma clave que los botones del aviso; el uso «callup_wa» impide mezclar unos tokens con otros.
 */
const SECRET = "callup_reply_secret";

export async function callupLinkSigner(matchId: string, matchDate: string): Promise<(playerId: string) => string> {
  const key = await appSecret(SECRET);
  const exp = callupLinkExpiry(matchDate);
  return (playerId) => `${SITE_URL}/convocatoria/${signToken(key, "callup_wa", matchId, playerId, exp)}`;
}

export type CallupLink = { matchId: string; playerId: string; userId: string | null; issuedAt: number };

export async function verifyCallupLink(token: string): Promise<CallupLink | null> {
  let t;
  try {
    t = readToken(await appSecret(SECRET), "callup_wa", token);
  } catch {
    return null; // sin clave no se puede comprobar: el enlace no vale
  }
  if (!t) return null;
  const { data: player } = await createAdminClient().from("players").select("id, user_id").eq("id", t.userId).maybeSingle();
  if (!player) return null;
  const userId = (player.user_id as string | null) ?? null;
  if (userId && (await tokenRevoked(userId, t.issuedAt))) return null;
  return { matchId: t.subjectId, playerId: t.userId, userId, issuedAt: t.issuedAt };
}
