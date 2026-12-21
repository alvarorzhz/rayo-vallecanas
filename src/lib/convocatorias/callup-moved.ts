import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPush } from "@/lib/push/push";
import { replyButtons, usersOfPlayers } from "@/lib/convocatorias/callup-push";
import { must } from "@/lib/comun/db-result";

/**
 * 5.3.1 · El partido ha cambiado de día: las respuestas a la convocatoria vuelven a «sin contestar» (la alineación
 * se queda). `replied_at` guarda el momento del cambio para que los botones de los avisos anteriores, que
 * preguntaban por el otro día, ya no valgan (ver usedSince).
 */
export async function resetReplies(db: SupabaseClient, matchId: string) {
  must(await db.from("match_callups").update({ reply: "pending", reply_note: null, replied_by: null, replied_at: new Date().toISOString() })
    .eq("match_id", matchId), "No se han podido vaciar las respuestas de la convocatoria");
}

/** Vuelve a preguntar a los convocados, con los botones. Devuelve a quién (para no mandarles también el aviso general). */
export async function askAgain(db: SupabaseClient, m: { id: string; match_date: string }, body: string, except?: string): Promise<string[]> {
  const { data: rows } = await db.from("match_callups").select("player_id").eq("match_id", m.id);
  const users = (await usersOfPlayers((rows ?? []).map((r) => r.player_id as string))).filter((u) => u !== except);
  await sendPush(users, {
    title: "📅 El partido cambia de día: ¿vas?",
    body: `${body}. Contesta otra vez a la convocatoria.`,
    url: `/partidos/${m.id}`,
    tag: `convocatoria-${m.id}`,
  }, await replyButtons(m.id, m.match_date));
  return users;
}
