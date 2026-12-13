"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { pollAudienceUsers, pollButtons } from "@/lib/votaciones/poll-push";
import { checkClose, cleanOptions, closesAt, timeLeft, type PollAudience } from "@/lib/votaciones/polls";
import { fecha } from "@/lib/comun/format";
import { logDbError } from "@/lib/comun/db-result";

export type PollState = { error?: string; ok?: string } | undefined;

const canManage = (s: Awaited<ReturnType<typeof getSession>>) => s.can("users", "update") || s.can("lottery_admin", "update");

function refresh() {
  revalidatePath("/votaciones", "layout");
  revalidatePath("/admin/avisos");
  revalidatePath("/");
}

/** Lanza una votación y avisa a sus destinatarios. */
export async function createPoll(_: PollState, f: FormData): Promise<PollState> {
  const s = await getSession();
  if (!canManage(s)) return { error: "No tienes permiso para lanzar votaciones" };
  const question = String(f.get("question") ?? "").trim().slice(0, 140);
  const details = String(f.get("details") ?? "").trim().slice(0, 500) || null;
  const audience = String(f.get("audience") ?? "all") as PollAudience;
  if (!["all", "player", "admin"].includes(audience)) return { error: "Elige a quién va dirigida" };
  if (question.length < 3) return { error: "Escribe la pregunta" };
  const custom = f.get("duration") === "custom";
  const at = closesAt(custom ? { until: String(f.get("until") ?? "") } : { hours: Number(f.get("duration")) });
  const bad = checkClose(at);
  if (bad) return { error: bad };
  // 4.43.0 · Varias opciones
  let options: string[] | null = null;
  if (f.get("kind") === "options") {
    const c = cleanOptions(f.getAll("option"));
    if ("error" in c) return { error: c.error };
    options = c.options;
  }

  const supabase = await createClient();
  const { data: poll, error } = await supabase.from("polls")
    .insert({ question, details, audience, options, anonymous: f.get("anonymous") === "on", live: f.get("live") === "on", closes_at: at!.toISOString(), created_by: s.user.id })
    .select("id, closes_at, options").single();
  if (error || !poll) return { error: "No se pudo crear la votación" };

  if (f.get("notify") === "on") {
    const users = (await pollAudienceUsers(audience)).filter((u) => u !== s.user.id);
    await sendPush(users, {
      title: "🗳️ Nueva votación",
      body: `${question} · ${timeLeft(poll.closes_at).replace("Quedan", "Tienes")} para votar.`,
      url: `/votaciones#${poll.id}`,
      tag: `votacion-${poll.id}`,
    }, await pollButtons(poll.id, poll.closes_at, poll.options as string[] | null));
  }
  refresh();
  redirect(`/votaciones?nueva=1#${poll.id}`);
}

/** Vota (o cambia el voto). */
export async function votePoll(pollId: string, vote: boolean): Promise<PollState> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("poll_vote", { p_poll: pollId, p_vote: vote });
  if (error) return { error: error.message };
  refresh();
  return { ok: vote ? "Has votado SÍ" : "Has votado NO" };
}

/** 4.43.0 · Elige una opción (o la cambia) en una votación de varias opciones. */
export async function votePollChoice(pollId: string, choice: number): Promise<PollState> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("poll_vote_choice", { p_poll: pollId, p_choice: choice });
  if (error) return { error: error.message };
  refresh();
  return { ok: "Voto guardado" };
}

/** Recuerda la votación a quien todavía no ha votado. */
export async function remindPoll(pollId: string): Promise<PollState> {
  const s = await getSession();
  if (!canManage(s)) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { data: p } = await supabase.from("polls").select("id, question, audience, closes_at, options").eq("id", pollId).maybeSingle();
  if (!p) return { error: "Esta votación ya no existe" };
  if (new Date(p.closes_at) <= new Date()) return { error: "La votación ya está cerrada" };
  // Quién ha votado: con la clave de servicio (cada uno solo ve su voto). No se enseña a nadie.
  const { data: votes } = await createAdminClient().from("poll_votes").select("user_id").eq("poll_id", pollId);
  const voted = new Set((votes ?? []).map((v) => v.user_id as string));
  const users = (await pollAudienceUsers(p.audience as PollAudience)).filter((u) => !voted.has(u) && u !== s.user.id);
  if (!users.length) return { ok: "Ya ha votado todo el mundo." };
  const sent = await sendPush(users, {
    title: "⏰ Falta tu voto",
    body: `${p.question} · ${timeLeft(p.closes_at)}.`,
    url: `/votaciones#${p.id}`,
    tag: `votacion-${p.id}`,
  }, await pollButtons(p.id, p.closes_at, p.options as string[] | null));
  logDbError(await supabase.from("polls").update({ reminded_at: new Date().toISOString() }).eq("id", pollId), "recordatorio de votación (marca)");
  refresh();
  return sent
    ? { ok: `Recordatorio enviado a ${users.length} ${users.length === 1 ? "persona" : "personas"} (${sent} ${sent === 1 ? "dispositivo" : "dispositivos"}).` }
    : { error: "Los que faltan no tienen los avisos activados." };
}

/** Cierra la votación ya, antes de su hora. */
export async function closePoll(pollId: string): Promise<PollState> {
  const s = await getSession();
  if (!canManage(s)) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { error } = await supabase.from("polls").update({ closes_at: new Date().toISOString() }).eq("id", pollId).gt("closes_at", new Date().toISOString());
  if (error) return { error: "No se pudo cerrar" };
  refresh();
  return { ok: "Votación cerrada" };
}

/** Pone en directo (o quita) una votación abierta: el recuento y los votos se ven mientras dura. */
export async function setPollLive(pollId: string, live: boolean): Promise<PollState> {
  const s = await getSession();
  if (!canManage(s)) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("polls").update({ live }).eq("id", pollId).gt("closes_at", new Date().toISOString()).select("id");
  if (error) return { error: "No se pudo cambiar" };
  if (!data?.length) return { error: "La votación ya está cerrada" };
  refresh();
  return { ok: live ? "Votación en directo: ya se ven los votos" : "Los votos se verán al cerrar" };
}

/** Borra la votación y sus votos. */
export async function deletePoll(pollId: string): Promise<PollState> {
  const s = await getSession();
  if (!canManage(s)) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { error } = await supabase.from("polls").delete().eq("id", pollId);
  if (error) return { error: "No se pudo borrar" };
  refresh();
  return { ok: "Votación borrada" };
}

/* ---------- 4.39.0 · Palancas del superadministrador ---------- */

/** Solo el superadministrador (y no mientras «ve la app como» otro perfil). */
async function superOnly(what: string): Promise<{ me: string } | string> {
  const s = await getSession();
  if (s.realRole !== "superadmin" || s.viewingAs) return `Solo el superadministrador puede ${what}`;
  const { data } = await (await createClient()).rpc("is_superadmin");
  return data ? { me: s.user.id } : `Solo el superadministrador puede ${what}`;
}

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Cambia la hora de cierre: si estaba abierta, la alarga o la acorta; si ya estaba cerrada, la reabre
 * (los votos que había se quedan y cada uno puede cambiar el suyo). Con `notify`, aviso con los botones de votar.
 */
export async function setPollCloseAt(pollId: string, until: string, notify: boolean): Promise<PollState> {
  const su = await superOnly("cambiar la hora de cierre");
  if (typeof su === "string") return { error: su };
  if (!UUID.test(pollId)) return { error: "Votación no válida" };
  const at = closesAt({ until: until.trim() });
  const bad = checkClose(at);
  if (bad) return { error: bad.replace("La votación tiene que durar al menos 15 minutos", "La hora de cierre tiene que ser dentro de 15 minutos o más") };
  const admin = createAdminClient();
  const { data: p } = await admin.from("polls").select("id, question, audience, closes_at, options").eq("id", pollId).maybeSingle();
  if (!p) return { error: "Esta votación ya no existe" };
  const wasOpen = new Date(p.closes_at) > new Date();
  const { error } = await admin.from("polls").update({ closes_at: at!.toISOString() }).eq("id", pollId);
  if (error) return { error: "No se pudo cambiar la hora" };
  const when = fecha(at!, true);
  if (notify) {
    const users = (await pollAudienceUsers(p.audience as PollAudience)).filter((u) => u !== su.me);
    await sendPush(users, {
      title: wasOpen ? "⏰ Cambia el cierre de una votación" : "🗳️ Se reabre una votación",
      body: `${p.question} · Se puede votar hasta el ${when}.`,
      url: `/votaciones#${p.id}`,
      tag: `votacion-${p.id}`,
    }, await pollButtons(p.id, at!.toISOString(), p.options as string[] | null));
  }
  refresh();
  return { ok: `${wasOpen ? "Listo: ahora se cierra" : "¡Votación reabierta hasta"} el ${when}${wasOpen ? "" : "!"}${notify ? " Ya les ha llegado el aviso." : ""}` };
}

/** Quita el voto de una persona (por ejemplo, si votó por error o ya no está en el equipo). Queda en la auditoría. */
export async function removePollVote(pollId: string, userId: string): Promise<PollState> {
  const su = await superOnly("quitar votos");
  if (typeof su === "string") return { error: su };
  if (!UUID.test(pollId) || !UUID.test(userId)) return { error: "Voto no válido" };
  const admin = createAdminClient();
  const { data, error } = await admin.from("poll_votes").delete().eq("poll_id", pollId).eq("user_id", userId).select("vote, choice");
  if (error) return { error: "No se pudo quitar el voto" };
  if (!data?.length) return { error: "Ese voto ya no estaba" };
  const [{ data: p }, { data: who }] = await Promise.all([
    admin.from("polls").select("question, anonymous, options").eq("id", pollId).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  const removeLog = await admin.from("audit_log").insert({
    user_id: su.me, action: "REMOVE_VOTE", table_name: "poll_votes", record_id: pollId,
    new_data: { detail: `Quitado el voto de ${who?.full_name ?? "una persona"}${p?.anonymous ? "" : ` (${p?.options ? `«${(p.options as string[])[data[0].choice as number] ?? "?"}»` : data[0].vote ? "sí" : "no"})`}`, question: p?.question ?? null },
  });
  logDbError(removeLog, "quitar voto (registro en auditoría)");
  refresh();
  return { ok: `Voto de ${who?.full_name ?? "esa persona"} quitado.` };
}
