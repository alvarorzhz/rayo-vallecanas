"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePerm } from "@/lib/sistema/session";
import { sendPush } from "@/lib/push/push";
import { logDbError } from "@/lib/comun/db-result";
import { cleanLockerRoom, lockerLabel, lockerPush } from "@/lib/partidos/locker-room";
import { shirtName } from "@/lib/plantilla/squad";

export type LockerState = { error?: string; ok?: string; room?: string | null } | undefined;

/**
 * 5.2.0 · Apunta (o corrige, o borra) el vestuario del partido y avisa a los que van.
 * Los permisos los decide set_locker_room() en la base de datos: gestores, o jugadores con «Voy» el día del partido.
 */
export async function setLockerRoom(matchId: string, _: LockerState, f: FormData): Promise<LockerState> {
  const s = await requirePerm("matches", "read");
  const room = cleanLockerRoom(String(f.get("room") ?? ""));
  const supabase = await createClient();
  const prev = await supabase.from("matches").select("locker_room, venue").eq("id", matchId).maybeSingle();
  const res = await supabase.rpc("set_locker_room", { p_match: matchId, p_room: room ?? "" });
  // Los mensajes de set_locker_room() ya están en palabras de jugador
  if (res.error) return { error: res.error.code === "42501" || res.error.code === "P0002" ? res.error.message : "No se ha podido guardar el vestuario. Prueba otra vez." };
  revalidatePath(`/partidos/${matchId}`);
  revalidatePath("/");
  if (!res.data) return { ok: room ? `${lockerLabel(room)}, ya estaba apuntado.` : "No había vestuario apuntado.", room };
  if (!room) return { ok: "Vestuario borrado. No se ha avisado a nadie.", room };

  // Aviso a los que van (menos a quien lo apunta), con el nombre de camiseta de quien lo ha cogido
  const admin = createAdminClient();
  const [going, me] = await Promise.all([
    admin.from("match_callups").select("player:players!inner(user_id)").eq("match_id", matchId).eq("reply", "yes"),
    admin.from("players").select("first_name, last_name, nickname").eq("user_id", s.user.id).maybeSingle(),
  ]);
  logDbError(going, "vestuario (los que van)");
  const ids = (going.data ?? [])
    .map((r) => (Array.isArray(r.player) ? r.player[0] : r.player) as { user_id: string | null } | null)
    .map((p) => p?.user_id ?? null)
    .filter((id): id is string => !!id && id !== s.user.id);
  const by = me.data ? shirtName(me.data) : s.profile.full_name.split(" ")[0] || null;
  const { title, body } = lockerPush(room, prev.data?.venue ?? null, by, !!prev.data?.locker_room);
  await sendPush(ids, { title, body, url: `/partidos/${matchId}`, tag: `vestuario-${matchId}` });
  return { ok: ids.length ? `${lockerLabel(room)} apuntado. Se ha avisado a los que van.` : `${lockerLabel(room)} apuntado.`, room };
}
