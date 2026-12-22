import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { sortRoster, type FeeOverride, type FeePayment, type FeePlan, type Membership, type Player, type RosterEntry } from "@/lib/plantilla/squad";
import { rayoNegro, type RayoNegroMatch } from "@/lib/plantilla/rayo-negro";
import { ribbons, type Ribbon } from "@/lib/plantilla/ribbons";
import { goldenBoot, type GoldenBoot } from "@/lib/plantilla/golden-boot";
import { logDbError } from "@/lib/comun/db-result";

type DB = Awaited<ReturnType<typeof createClient>>;

/** Plantilla de una temporada, ordenada por línea y dorsal. */
export async function fetchRoster(supabase: DB, season: string): Promise<RosterEntry[]> {
  const { data } = await supabase
    .from("squad_members_full")
    .select("*, player:players!inner(*)")
    .eq("season", season)
    .returns<(Membership & { player: Player })[]>();
  return sortRoster(data ?? []);
}

/** Un jugador en la plantilla de una temporada (para su cromo). */
export async function fetchRosterEntry(supabase: DB, season: string, playerId: string): Promise<RosterEntry | null> {
  const { data } = await supabase
    .from("squad_members_full")
    .select("*, player:players!inner(*)")
    .eq("season", season)
    .eq("player_id", playerId)
    .maybeSingle<Membership & { player: Player }>();
  return data ?? null;
}

/**
 * Fichajes por presentar: jugadores dados de alta después de `since` (a mano o desde la web de la liga)
 * que están en la plantilla de esta temporada. Como mucho del último mes.
 */
export async function fetchNewSignings(supabase: DB, since: string, recent?: { id: string; created_at: string }[]): Promise<RosterEntry[]> {
  const month = new Date(Date.now() - 30 * 864e5).toISOString();
  const from = since > month ? since : month;
  // 4.31.5 · Va en todas las pantallas: primero se mira en la tabla de jugadores (casi siempre no hay ninguno nuevo)
  // y solo si hay alguno se piden sus cromos con las estadísticas (la vista que las suma es la consulta más cara)
  // 4.56.0 · El layout ya trae las altas del mes de la caché de la cabecera (recent): sin fichajes, cero consultas
  const fresh = recent
    ? recent.filter((p) => new Date(p.created_at).getTime() > new Date(from).getTime())
    : (await supabase.from("players").select("id").gt("created_at", from).limit(30)).data;
  if (!fresh?.length) return [];
  const { data } = await supabase
    .from("squad_members_full")
    .select("*, player:players!inner(*)")
    .eq("season", seasonOf())
    .neq("status", "left")
    .in("player_id", fresh.map((p) => p.id as string))
    .limit(30)
    .returns<(Membership & { player: Player })[]>();
  return data ?? [];
}

/** Temporadas con plantilla, más la actual. */
export async function fetchSeasons(supabase: DB): Promise<string[]> {
  const { data } = await supabase.from("squad_members").select("season").limit(1000);
  const set = new Set<string>((data ?? []).map((r) => r.season));
  set.add(seasonOf());
  return [...set].sort().reverse();
}


/** Cuotas de una temporada (solo con permiso de Finanzas: RLS devuelve vacío si no). */
export async function fetchFees(supabase: DB, season: string, playerId?: string) {
  let pay = supabase.from("finance_movements")
    .select("id, player_id, fee_season, amount_cents, op_date, method, voided_at")
    .eq("fee_season", season).is("voided_at", null).order("op_date");
  let ovr = supabase.from("squad_fee_overrides").select("*").eq("season", season);
  if (playerId) {
    pay = pay.eq("player_id", playerId);
    ovr = ovr.eq("player_id", playerId);
  }
  const [{ data: plan }, { data: overrides }, { data: payments }] = await Promise.all([
    supabase.from("squad_fee_plans").select("*").eq("season", season).maybeSingle<FeePlan>(),
    ovr.returns<FeeOverride[]>(),
    pay.returns<FeePayment[]>(),
  ]);
  const paid = new Map<string, number>();
  for (const p of payments ?? []) paid.set(p.player_id, (paid.get(p.player_id) ?? 0) + p.amount_cents);
  return {
    plan: plan ?? null,
    overrides: new Map((overrides ?? []).map((o) => [o.player_id, o])),
    payments: payments ?? [],
    paid,
  };
}

/**
 * «Mi cuota»: la cuota de la temporada de UN jugador, para enseñársela a él en Mi perfil.
 * Los jugadores no pueden leer Finanzas (RLS), así que se lee con la clave de servicio y SOLO
 * para el jugador enlazado a este usuario: nunca se enseña la de otro.
 */
export async function fetchMyFee(userId: string, season = seasonOf()) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  const { data: player } = await admin.from("players").select("id").eq("user_id", userId).maybeSingle<{ id: string }>();
  if (!player) return null;
  const { data: member } = await admin.from("squad_members").select("status").eq("player_id", player.id).eq("season", season).maybeSingle<{ status: string }>();
  const fees = await fetchFees(admin as unknown as DB, season, player.id);
  const override = fees.overrides.get(player.id) ?? null;
  const paid = fees.paid.get(player.id) ?? 0;
  // Fuera de la plantilla y sin pagos: no hay nada que enseñar
  if (!member && !paid) return null;
  return { season, plan: fees.plan, override, paid, payments: fees.payments };
}

/**
 * Distinciones del cromo, de una vez:
 * - 5.3.0 · Cintas de los 10, 50 y 100 partidos: todos los partidos oficiales de las actas (sin amistosos), de todas
 *   las temporadas. Son pocas filas (una por jugador y partido).
 * - 5.13.0 · Bota de oro de `season`: sus goles en partido oficial.
 */
export async function fetchHonours(supabase: DB, season: string): Promise<{ ribbons: Map<string, Ribbon>; boot: GoldenBoot | null }> {
  type When = { match_date: string; kickoff: string | null };
  type Row = { player_id: string; match_id: string; match: When | null };
  type GoalRow = { scorer_id: string; match_id: string; match: When | null };
  const [res, cards, goals, manual] = await Promise.all([
    supabase.from("match_appearances")
      .select("player_id, match_id, match:matches!inner(match_date, kickoff, status, competition)")
      .eq("match.status", "played").neq("match.competition", "friendly").limit(20000).returns<Row[]>(),
    // Lo que enseña el cromo de cada temporada (incluye lo de la web de la liga de antes de las actas)
    supabase.from("squad_members_full").select("player_id, season, status, apps, goals").limit(5000)
      .returns<{ player_id: string; season: string; status: string; apps: number | null; goals: number | null }[]>(),
    supabase.from("match_goals")
      .select("scorer_id, match_id, match:matches!inner(match_date, kickoff, season, status, competition)")
      .eq("match.season", season).eq("match.status", "played").neq("match.competition", "friendly")
      .not("scorer_id", "is", null).limit(5000).returns<GoalRow[]>(),
    // Goles apuntados a mano al empezar con la app: son de antes que los de las actas
    supabase.from("squad_members").select("player_id, goals").eq("season", season).gt("goals", 0).limit(500)
      .returns<{ player_id: string; goals: number }[]>(),
  ]);
  logDbError(res, "cintas de partidos");
  logDbError(cards, "distinciones (cromos)");
  logDbError(goals, "Bota de oro (goles)");
  logDbError(manual, "Bota de oro (goles de antes)");
  const at = (m: When) => `${m.match_date} ${m.kickoff?.slice(0, 5) ?? "12:00"}`;
  const totals = new Map<string, number>();
  for (const c of cards.data ?? []) totals.set(c.player_id, (totals.get(c.player_id) ?? 0) + (c.apps ?? 0));
  const before = new Map((manual.data ?? []).map((m) => [m.player_id, m.goals]));
  return {
    ribbons: ribbons((res.data ?? []).filter((r) => r.match).map((r) => ({ playerId: r.player_id, matchId: r.match_id, at: at(r.match!) })), totals),
    boot: goldenBoot(
      (goals.data ?? []).filter((g) => g.match).map((g) => ({ playerId: g.scorer_id, matchId: g.match_id, at: at(g.match!) })),
      // Quien ya no está en la plantilla deja la bota al siguiente
      (cards.data ?? []).filter((c) => c.season === season && c.status !== "left")
        .map((c) => ({ playerId: c.player_id, goals: c.goals ?? 0, before: before.get(c.player_id) ?? 0 })),
    ),
  };
}

/** 5.14.0 · Quién tiene el Rayo Negro: partidos oficiales con MVP de todas las temporadas (son pocos). */
export async function fetchRayoNegro(supabase: DB): Promise<Set<string>> {
  const res = await supabase.from("matches")
    .select("goals_for, goals_against, mvp_player_id, goals:match_goals(scorer_id, assist_id)")
    .eq("status", "played").neq("competition", "friendly").not("mvp_player_id", "is", null)
    .limit(2000).returns<RayoNegroMatch[]>();
  logDbError(res, "Rayo Negro");
  return rayoNegro(res.data ?? []);
}

/** «En forma»: el MVP del último partido jugado de la temporada (null si aún no está elegido). */
export async function fetchLastMvp(supabase: DB, season: string): Promise<string | null> {
  const { data } = await supabase.from("matches").select("mvp_player_id").eq("season", season).eq("status", "played")
    .order("match_date", { ascending: false }).order("kickoff", { ascending: false, nullsFirst: false }).limit(1);
  return (data?.[0]?.mvp_player_id as string | null | undefined) ?? null;
}
