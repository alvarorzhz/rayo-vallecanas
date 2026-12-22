import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { usersOfPlayers } from "@/lib/convocatorias/callup-push";
import { seasonOf } from "@/lib/comun/season";
import { madridParts } from "@/lib/fiestas/fiestas";

export const navidadTag = (year: number) => `navidad-${year}`;

/**
 * 5.10.1 · La mañana del 24 de diciembre, aviso a quien tiene su felicitación en Inicio (los mismos que la ven:
 * jugadores de la plantilla con acceso). Una sola vez al año: si ya consta en el registro de avisos, no se repite.
 */
export async function navidadPush(now = new Date()) {
  const { year, month, day } = madridParts(now);
  if (month !== 12 || day !== 24) return 0;
  const admin = createAdminClient();
  const tag = navidadTag(year);
  const { count } = await admin.from("push_log").select("id", { count: "exact", head: true }).eq("tag", tag);
  if (count) return 0;
  const { data: squad } = await admin.from("squad_members").select("player_id").eq("season", seasonOf(now)).neq("status", "left");
  return sendPush(await usersOfPlayers((squad ?? []).map((m) => m.player_id as string)), {
    title: "🎁 ¡Feliz Navidad!",
    body: "Ya puedes abrir tu regalo: una felicitación con tu cromo para mandar a quien quieras. ⚡",
    url: "/",
    tag,
  });
}
