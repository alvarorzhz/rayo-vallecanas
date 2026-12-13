import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { SERVES, suspensionsByPlayer, type ServedMatch, type Suspension } from "@/lib/partidos/suspensions";

type DB = Awaited<ReturnType<typeof createClient>>;

/** Sanciones apuntadas (v4.38.1) de esos jugadores, o de todos, con lo que les queda por cumplir. */
export async function fetchSuspensions(supabase: DB, playerIds?: string[]) {
  let q = supabase.from("player_suspensions").select("id, player_id, matches, reason, created_at");
  if (playerIds) q = q.in("player_id", playerIds);
  const { data } = await q.returns<Suspension[]>();
  const rows = data ?? [];
  if (!rows.length) return suspensionsByPlayer([], []);
  const since = rows.map((r) => r.created_at.slice(0, 10)).sort()[0];
  const { data: matches } = await supabase.from("matches").select("match_date, kickoff, status, competition")
    .gte("match_date", since).eq("status", "played").in("competition", [...SERVES]).returns<ServedMatch[]>();
  return suspensionsByPlayer(rows, matches ?? []);
}
