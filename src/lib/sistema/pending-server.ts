import "server-only";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchMatchday, fetchMatchdayFocus, fetchMyPlayerId } from "@/lib/partidos/match-queries";
import { fetchPorra } from "@/lib/partidos/porra-queries";
import { porraOpen } from "@/lib/partidos/porra";
import { fetchMyPendingInterviews } from "@/lib/noticias/news-queries";
import { fetchMyZone } from "@/lib/noticias/mixed-zone-server";
import type { Poll } from "@/lib/votaciones/polls";
import type { MvpBoard } from "@/lib/mvp/mvp";
import { pendingTargets } from "@/lib/sistema/pending";
import { actaPending } from "@/lib/partidos/acta-express";
import { kickoffDate } from "@/lib/partidos/matches";

/**
 * 4.46.0 · Cuántas cosas de «Te toca» te esperan (convocatoria sin contestar, MVP sin votar, votaciones, porra,
 * entrevistas, zona mixta y, a los gestores, el acta pendiente), con las mismas reglas que la tarjeta de Inicio. Solo lee: no cierra votaciones ni manda avisos.
 */
export async function countPending(): Promise<number> {
  const s = await getSession();
  const supabase = await createClient();
  const canMatches = s.can("matches");
  const canNews = s.can("news") && !s.off("news");
  const [[matchday, focus], myPlayerId, board, interviews, zone] = await Promise.all([
    canMatches ? Promise.all([fetchMatchday(supabase, 1), fetchMatchdayFocus(supabase)]) : Promise.resolve([null, null] as const),
    canMatches ? fetchMyPlayerId(supabase, s.user.id) : Promise.resolve(null),
    s.off("polls") ? Promise.resolve([] as Poll[]) : supabase.rpc("poll_board", { p_limit: 10 }).then((r) => (r.data ?? []) as Poll[]),
    canNews ? fetchMyPendingInterviews(supabase, s.user.id) : Promise.resolve([]),
    canNews ? fetchMyZone(supabase, s.user.id) : Promise.resolve([]),
  ]);
  const t = pendingTargets(focus ?? null, matchday?.next ?? null);
  const [callup, mvp, porra] = await Promise.all([
    t.callup && myPlayerId
      ? supabase.from("match_callups").select("reply").eq("match_id", t.callup.id).eq("player_id", myPlayerId).maybeSingle().then((r) => r.data?.reply === "pending")
      : false,
    t.mvp ? supabase.rpc("mvp_board", { p_match: t.mvp.id }).then((r) => { const b = r.data as MvpBoard | null; return !!b?.open && !b.my_vote; }) : false,
    t.porra && porraOpen(t.porra) && canMatches && !s.off("porra")
      ? fetchPorra(supabase, t.porra, s.user.id).then((p) => p.open && !p.mine).catch(() => false)
      : false,
  ]);
  const polls = board.filter((p) => p.open && p.can_vote && p.my_vote === null && p.my_choice == null).length;
  // 4.66.0 · A quien lleva los partidos, el acta pendiente (como en «Te toca» de Inicio)
  const acta = !!focus && s.can("matches", "update") && actaPending(focus.m, focus.phase, focus.m.kickoff ? kickoffDate(focus.m) : null);
  return Number(callup) + Number(mvp) + Number(porra) + polls + interviews.length + zone.length + Number(acta);
}
