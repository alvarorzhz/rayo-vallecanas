import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { CLUB_NAME, type MatchRow } from "@/lib/partidos/matches";
import { madridHour, mvpRemindDue, mvpRemindTag } from "@/lib/mvp/mvp";

/** Sin next/server, para poder probarlo contra la base de datos con node:test (tests/db/mvp-remind.test.ts). */

export const scoreLine = (m: Pick<MatchRow, "is_home" | "goals_for" | "goals_against"> & { rival: { name: string } }) =>
  m.is_home ? `${CLUB_NAME} ${m.goals_for}-${m.goals_against} ${m.rival.name}` : `${m.rival.name} ${m.goals_against}-${m.goals_for} ${CLUB_NAME}`;

/** Personas activas de la app (todas pueden votar). */
export async function activeUsers(except?: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id").eq("active", true);
  return (data ?? []).map((p) => p.id as string).filter((id) => id !== except);
}

/**
 * 4.65.0 · La noche antes de que cierre la votación (23:xx de Madrid), aviso a quien aún no ha votado al MVP.
 * Solo una vez por votación y día de cierre: si ya consta en el registro de avisos, no se repite.
 */
export async function remindMvpVoters(now = new Date()) {
  const admin = createAdminClient();
  const { data: polls } = await admin.from("mvp_polls").select("match_id, closes_at, created_at, closed_at").is("closed_at", null);
  const due = (polls ?? []).filter((p) => mvpRemindDue(p as { closes_at: string; created_at: string; closed_at: string | null }, now));
  let reminded = 0;
  let sent = 0;
  for (const p of due) {
    const matchId = p.match_id as string;
    const tag = mvpRemindTag(matchId, p.closes_at as string);
    const { count } = await admin.from("push_log").select("id", { count: "exact", head: true }).eq("tag", tag);
    if (count) continue;
    const [{ data: m }, { data: votes }, users] = await Promise.all([
      admin.from("matches").select("*, rival:rivals!inner(*)").eq("id", matchId).maybeSingle<MatchRow>(),
      admin.from("mvp_votes").select("voter_id").eq("match_id", matchId),
      activeUsers(),
    ]);
    if (!m) continue;
    const voted = new Set((votes ?? []).map((v) => v.voter_id as string));
    const missing = users.filter((id) => !voted.has(id));
    if (!missing.length) continue;
    reminded++;
    sent += await sendPush(missing, {
      title: "⭐ Aún no has votado al MVP",
      body: `${scoreLine(m)} · La votación cierra mañana a las 23:59. Vota y ponles nota a tus compañeros.`,
      url: `/partidos/${matchId}#mvp`,
      tag,
    });
  }
  return { madrid_hour: madridHour(now), due: due.length, reminded, sent };
}
