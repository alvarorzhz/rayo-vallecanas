"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { fetchMatch } from "@/lib/match-queries";
import { announceMvpOpen, finishMvp } from "@/lib/mvp-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mvpClosesAt, untilLabel } from "@/lib/mvp";
import { validScore } from "@/lib/ratings";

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
 * 4.38.7 · El superadministrador cierra ya la votación del MVP (y con ella las notas, que cierran a la vez):
 * adelanta la hora de cierre a ahora y hace el recuento con las reglas de siempre (votos → nota → goles → gestor).
 * La hora se cambia con la clave de servicio (la tabla solo se puede leer); el recuento va con su sesión,
 * así en Auditoría sale quién lo cerró.
 */
export async function closeMvpNow(matchId: string): Promise<MvpState> {
  const s = await getSession();
  if (s.realRole !== "superadmin" || s.viewingAs) return { error: "Solo el superadministrador puede cerrar la votación" };
  if (!UUID.test(matchId)) return { error: "Partido no válido" };
  const supabase = await createClient();
  const { data: isSuper } = await supabase.rpc("is_superadmin");
  if (!isSuper) return { error: "Solo el superadministrador puede cerrar la votación" };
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
