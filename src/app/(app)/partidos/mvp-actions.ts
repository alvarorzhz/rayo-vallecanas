"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchMatch } from "@/lib/partidos/match-queries";
import { activeUsers, announceMvpOpen, finishMvp, scoreLine } from "@/lib/mvp/mvp-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkMvpClose, mvpClosesAt, untilLabel } from "@/lib/mvp/mvp";
import { closesAt } from "@/lib/votaciones/polls";
import { sendPush } from "@/lib/push/push";
import { fecha } from "@/lib/comun/format";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import { validScore } from "@/lib/mvp/ratings";

export type MvpState = { error?: string; ok?: string } | undefined;

const UUID = /^[0-9a-f-]{36}$/i;

function refresh(matchId: string) {
  revalidatePath(`/partidos/${matchId}`);
  revalidatePath("/");
}

/** Vota (o cambia el voto). */
export async function voteMvp(matchId: string, playerId: string): Promise<MvpState> {
  await getSession();
  if (!UUID.test(matchId) || !UUID.test(playerId)) return { error: "Voto no válido" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mvp_vote", { p_match: matchId, p_candidate: playerId });
  if (error) return { error: error.message };
  refresh(matchId);
  return { ok: "¡Voto guardado!" };
}

/** Empate (o nadie votó): un gestor elige al MVP. */
export async function pickMvp(matchId: string, playerId: string): Promise<MvpState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  if (!UUID.test(matchId) || !UUID.test(playerId)) return { error: "Jugador no válido" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mvp_pick", { p_match: matchId, p_player: playerId });
  if (error) return { error: error.message };
  refresh(matchId);
  revalidatePath("/plantilla", "layout");
  return { ok: "MVP elegido" };
}

/**
 * 4.38.7–4.38.8 · Palancas solo del superadministrador (y no mientras «ve la app como» otro perfil).
 * Devuelve su cliente de Supabase o el error que hay que enseñar.
 */
async function superOnly(matchId: string, what: string) {
  const s = await getSession();
  const no = `Solo el superadministrador puede ${what}`;
  if (s.realRole !== "superadmin" || s.viewingAs) return no;
  if (!UUID.test(matchId)) return "Partido no válido";
  const supabase = await createClient();
  const { data: isSuper } = await supabase.rpc("is_superadmin");
  return isSuper ? { db: supabase, me: s.user.id } : no;
}

/**
 * 4.38.7 · El superadministrador cierra ya la votación del MVP (y con ella las notas, que cierran a la vez):
 * adelanta la hora de cierre a ahora y hace el recuento con las reglas de siempre (votos → nota → goles → gestor).
 * La hora se cambia con la clave de servicio (la tabla solo se puede leer); el recuento va con su sesión,
 * así en Auditoría sale quién lo cerró.
 */
export async function closeMvpNow(matchId: string): Promise<MvpState> {
  const su = await superOnly(matchId, "cerrar la votación");
  if (typeof su === "string") return { error: su };
  const supabase = su.db;
  const now = new Date().toISOString();
  const admin = createAdminClient();
  const { data: poll } = await admin.from("mvp_polls").select("closes_at, closed_at").eq("match_id", matchId).maybeSingle();
  if (!poll) return { error: "Este partido no tiene votación del MVP" };
  if (poll.closed_at) return { error: "La votación ya estaba cerrada" };
  if (new Date(poll.closes_at as string) > new Date(now)) {
    const { error } = await admin.from("mvp_polls").update({ closes_at: now }).eq("match_id", matchId).is("closed_at", null);
    if (error) return { error: error.message };
  }
  const r = await finishMvp(supabase, matchId);
  refresh(matchId);
  revalidatePath("/plantilla", "layout");
  if (!r.just_closed) return { ok: "Votación cerrada" };
  if (r.winner_id) return { ok: "¡Votación cerrada! Ya hay MVP y le ha llegado el aviso al equipo." };
  if (r.tie) return { ok: "Votación cerrada con empate a votos, nota y goles: elige tú al MVP." };
  return { ok: "Votación cerrada. Nadie había votado: puedes elegir tú al MVP." };
}

/** Abre la votación a mano: con los que jugaron según el acta o, si no hay acta, con los que dijeron «Voy». */
export async function openMvp(matchId: string): Promise<MvpState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const m = await fetchMatch(supabase, matchId);
  if (!m || m.status !== "played") return { error: "Primero pon el resultado del partido" };
  const { data: apps } = await supabase.from("match_appearances").select("player_id").eq("match_id", matchId);
  let ids = (apps ?? []).map((a) => a.player_id as string);
  if (!ids.length) {
    const { data: going } = await supabase.from("match_callups").select("player_id").eq("match_id", matchId).eq("reply", "yes");
    ids = (going ?? []).map((c) => c.player_id as string);
  }
  if (!ids.length) return { error: "No hay a quién votar: rellena el acta o la convocatoria" };
  const closes = mvpClosesAt();
  const { data: opened, error } = await supabase.rpc("mvp_open", { p_match: matchId, p_candidates: ids, p_closes: closes.toISOString() });
  if (error) return { error: error.message };
  if (opened) await announceMvpOpen(m, untilLabel(closes), { except: s.user.id });
  refresh(matchId);
  return { ok: "¡Votación abierta! Ya le ha llegado el aviso al equipo." };
}

/**
 * Pone, cambia o quita (score = null) la nota de un jugador. No refresca la página:
 * la nota ya se ve en pantalla y así se puede puntuar a todos seguido sin esperas.
 */
export async function rateMatchPlayer(matchId: string, playerId: string, score: number | null): Promise<MvpState> {
  await getSession();
  if (!UUID.test(matchId) || !UUID.test(playerId)) return { error: "Nota no válida" };
  if (score !== null && !validScore(score)) return { error: "La nota va del 1 al 10, de medio en medio punto" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rating_set", { p_match: matchId, p_player: playerId, p_score: score });
  if (error) return { error: error.message };
  return { ok: "Nota guardada" };
}

type PollRow = { closes_at: string; closed_at: string | null; winner_id: string | null };
const isOpen = (p: PollRow, now = new Date()) => !p.closed_at && new Date(p.closes_at) > now;

/** Lee la hora que llega del formulario (hora de Madrid) y la comprueba. */
function parseUntil(until: string): Date | string {
  const at = closesAt({ until: until.trim() });
  return checkMvpClose(at) ?? at!;
}

/**
 * 4.38.8 · Cambia la hora de cierre de una votación abierta (para alargarla o acortarla).
 * Las notas cierran a la vez, así que también cambian. Con `notify`, aviso al equipo.
 */
export async function setMvpClose(matchId: string, until: string, notify: boolean): Promise<MvpState> {
  const su = await superOnly(matchId, "cambiar la hora de cierre");
  if (typeof su === "string") return { error: su };
  const at = parseUntil(until);
  if (typeof at === "string") return { error: at };
  const admin = createAdminClient();
  const { data: poll } = await admin.from("mvp_polls").select("closes_at, closed_at, winner_id").eq("match_id", matchId).maybeSingle<PollRow>();
  if (!poll) return { error: "Este partido no tiene votación del MVP" };
  if (!isOpen(poll)) return { error: "La votación ya está cerrada: usa «Reabrir la votación»" };
  const { data: done, error } = await admin.from("mvp_polls").update({ closes_at: at.toISOString() })
    .eq("match_id", matchId).is("closed_at", null).gt("closes_at", new Date().toISOString()).select("match_id");
  if (error) return { error: error.message };
  if (!done?.length) return { error: "La votación se acaba de cerrar: usa «Reabrir la votación»" };
  if (notify) {
    const m = await fetchMatch(su.db, matchId);
    if (m) await sendPush(await activeUsers(su.me), {
      title: "⏰ Cambia el cierre del MVP",
      body: `${scoreLine(m)} · Ahora se vota (y se ponen notas) hasta el ${fecha(at.toISOString(), true)}.`,
      url: `/partidos/${matchId}#mvp`,
      tag: `mvp-${matchId}`,
    });
  }
  refresh(matchId);
  return { ok: `Listo: la votación se cierra el ${fecha(at.toISOString(), true)}.` };
}

/**
 * 4.38.8 · Reabre una votación ya cerrada hasta la hora elegida. Se quedan los votos y las notas que había
 * (cada uno puede cambiarlos); se quita el ganador, también del partido, hasta el nuevo recuento.
 * Al volver a cerrarse sale otra vez la gala, ya con el ganador nuevo.
 */
export async function reopenMvp(matchId: string, until: string, notify: boolean): Promise<MvpState> {
  const su = await superOnly(matchId, "reabrir la votación");
  if (typeof su === "string") return { error: su };
  const at = parseUntil(until);
  if (typeof at === "string") return { error: at };
  const admin = createAdminClient();
  const { data: poll } = await admin.from("mvp_polls").select("closes_at, closed_at, winner_id").eq("match_id", matchId).maybeSingle<PollRow>();
  if (!poll) return { error: "Este partido no tiene votación del MVP" };
  if (isOpen(poll)) return { error: "La votación ya está abierta: cambia la hora de cierre" };
  const { error } = await admin.from("mvp_polls")
    .update({ closes_at: at.toISOString(), closed_at: null, winner_id: null, tie_ids: null, picked_by: null })
    .eq("match_id", matchId);
  if (error) return { error: error.message };
  const { error: e2 } = await admin.from("matches").update({ mvp_player_id: null }).eq("id", matchId);
  if (e2) return { error: e2.message };
  if (notify) {
    const m = await fetchMatch(su.db, matchId);
    if (m) await announceMvpOpen(m, `hasta el ${fecha(at.toISOString(), true)}`, { except: su.me, reopened: true });
  }
  refresh(matchId);
  revalidatePath("/plantilla", "layout");
  return { ok: `¡Votación reabierta hasta el ${fecha(at.toISOString(), true)}!${notify ? " Ya le ha llegado el aviso al equipo." : ""}` };
}

/**
 * 4.38.8 · Repite la gala del MVP: a todos les vuelve a salir sola al entrar (en Inicio o en la ficha).
 * La gala se marca como vista por partido y hora de cierre, así que basta con mover la hora de cierre
 * (ya pasada) a ahora: la votación sigue cerrada y el ganador, los votos y las notas no cambian.
 */
export async function replayMvpGala(matchId: string, notify: boolean): Promise<MvpState> {
  const su = await superOnly(matchId, "repetir la gala");
  if (typeof su === "string") return { error: su };
  const admin = createAdminClient();
  const { data: poll } = await admin.from("mvp_polls").select("closes_at, closed_at, winner_id").eq("match_id", matchId).maybeSingle<PollRow>();
  if (!poll?.closed_at || !poll.winner_id) return { error: "La gala sale cuando la votación está cerrada y hay ganador" };
  const { error } = await admin.from("mvp_polls").update({ closes_at: new Date().toISOString() })
    .eq("match_id", matchId).not("closed_at", "is", null);
  if (error) return { error: error.message };
  if (notify) {
    const [m, { data: p }] = await Promise.all([
      fetchMatch(su.db, matchId),
      admin.from("players").select("*").eq("id", poll.winner_id).maybeSingle<Player>(),
    ]);
    if (m) await sendPush(await activeUsers(su.me), {
      title: "🎬 ¡Otra vez la gala del MVP!",
      body: `${scoreLine(m)} · Entra y vuelve a ver cómo sale el cromo de ${p ? shirtName(p) : "el MVP"}.`,
      url: `/partidos/${matchId}#mvp`,
      tag: `mvp-gala-${matchId}`,
    });
  }
  refresh(matchId);
  return { ok: notify ? "¡Gala lista! A todos les saldrá al entrar y ya les ha llegado el aviso." : "¡Gala lista! A todos les saldrá otra vez al entrar." };
}
