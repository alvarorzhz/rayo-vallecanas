"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { shirtName } from "@/lib/plantilla/squad";
import { refreshNews } from "@/lib/noticias/news-refresh";
import { cleanAnswer, ZONE_QUESTION_MAX } from "@/lib/noticias/mixed-zone";
import { fetchZoneQuestion, sendZonePush } from "@/lib/noticias/mixed-zone-server";

/** 5.42.0 · La zona mixta: contestar (el jugador) y llevarla (la redacción). */
export type ZoneState = { error?: string; ok?: string; status?: "answered" | "declined" } | undefined;

const UUID = /^[0-9a-f-]{36}$/i;
const fail = "No se ha podido guardar. Prueba otra vez.";
/** Los mensajes que la base de datos escribe para la persona; cualquier otro fallo, uno general. */
const say = (e: { message: string }) => (/^(Esta pregunta|La zona mixta|La respuesta|No tienes permiso|Aún no|Ha cambiado|Solo un super)/.test(e.message) ? e.message : fail);

/** El jugador contesta. Sin texto: «Hoy no hablo con la prensa». */
export async function answerZone(id: string, raw: string | null): Promise<ZoneState> {
  const s = await getSession();
  const supabase = await createClient();
  const z = await fetchZoneQuestion(supabase, id);
  if (!z || z.player.user_id !== s.user.id) return { error: "Esta pregunta no es para ti" };
  const answer = raw === null ? null : cleanAnswer(raw);
  if (answer === "") return { error: "Escribe algo antes de mandarlo" };
  const { data, error } = await supabase.rpc("answer_mixed_zone", { p_id: id, p_answer: answer });
  if (error) return { error: say(error) };
  if (data === "answered") {
    const { data: writers } = await createAdminClient().rpc("users_with_perm", { p_module: "news", p_action: "update" });
    await sendPush(((writers ?? []) as string[]).filter((u) => u !== s.user.id), {
      title: `🎙️ ${shirtName(z.player)}, en la zona mixta`,
      body: `«${answer}»`,
      url: `/la-voz/zona-mixta/partido/${z.match_id}`,
      tag: `zona-redaccion-${id}`,
    });
  }
  refreshNews();
  return { status: data as "answered" | "declined" };
}

async function writer() {
  const s = await getSession();
  return s.can("news", "create") || s.can("news", "update") ? s : null;
}
const NO = { error: "No tienes permiso para llevar la zona mixta" };

/** La redacción pregunta a uno más. */
export async function askZone(matchId: string, _: ZoneState, f: FormData): Promise<ZoneState> {
  const s = await writer();
  if (!s) return NO;
  const playerId = String(f.get("player_id") ?? "");
  const question = String(f.get("question") ?? "").replace(/\s+/g, " ").trim();
  if (!UUID.test(matchId) || !UUID.test(playerId)) return { error: "Elige a quién preguntar" };
  if (question.length < 3) return { error: "Escribe la pregunta" };
  if (question.length > ZONE_QUESTION_MAX) return { error: `La pregunta no puede pasar de ${ZONE_QUESTION_MAX} letras` };
  const supabase = await createClient();
  const { data: p } = await supabase.from("players").select("first_name, last_name, nickname, user_id").eq("id", playerId)
    .maybeSingle<{ first_name: string; last_name: string; nickname: string | null; user_id: string | null }>();
  if (!p) return { error: "Elige a quién preguntar" };
  if (!p.user_id) return { error: "Aún no tiene usuario en la app, así que no puede contestar" };
  const { data, error } = await supabase.from("mixed_zone").insert({ match_id: matchId, player_id: playerId, question, asked_by: s.user.id }).select("id").single<{ id: string }>();
  if (error) return { error: error.code === "23505" ? "Ya tiene una pregunta de este partido" : fail };
  await sendZonePush(p.user_id, data.id, question);
  revalidatePath(`/la-voz/zona-mixta/partido/${matchId}`);
  revalidatePath("/");
  return { ok: `Pregunta mandada a ${shirtName(p)}` };
}

/** Retira una pregunta que aún no se ha contestado. */
export async function dropZone(id: string, matchId: string): Promise<ZoneState> {
  if (!(await writer())) return NO;
  if (!UUID.test(id)) return { error: fail };
  const { data, error } = await (await createClient()).from("mixed_zone").delete().eq("id", id).select("id");
  if (error) return { error: fail };
  revalidatePath(`/la-voz/zona-mixta/partido/${matchId}`);
  revalidatePath("/");
  return data?.length ? { ok: "Pregunta retirada" } : { error: "Acaba de contestar: ya no se puede retirar" };
}

/** Quita o repone una respuesta en La Voz, y la saca o no a la web (`answer`: la que se estaba leyendo). */
export async function reviewZone(id: string, matchId: string, answer: string, hidden: boolean, web: boolean): Promise<ZoneState> {
  if (!(await writer())) return NO;
  if (!UUID.test(id)) return { error: fail };
  const { error } = await (await createClient()).rpc("review_mixed_zone", { p_id: id, p_answer: answer, p_hidden: hidden, p_web: web });
  refreshNews();
  revalidatePath(`/la-voz/zona-mixta/partido/${matchId}`);
  return error ? { error: say(error) } : {};
}
