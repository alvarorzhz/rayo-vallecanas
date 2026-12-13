"use server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/sistema/session";
import { madridDay } from "@/lib/comun/dates";
import { seasonOf } from "@/lib/finanzas/finance";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import { CON_DATOS, estaciones, madridParts, type Fiesta, type Texto } from "@/lib/fiestas/fiestas";
import { cartaReyes, golesFantasma, gordo, parejaDelAno, parteMeteo, type Estacion, type GoalRow, type PlayedRow } from "@/lib/fiestas/fiestas-datos";

type MatchRow = { id: string; match_date: string; status: string; goals_for: number | null; goals_against: number | null; mvp_player_id: string | null; rival: { name: string } };

const ANTES: Record<Estacion, Estacion> = { primavera: "invierno", verano: "primavera", otono: "verano", invierno: "otono" };
const DESPUES: Record<Estacion, Estacion> = { primavera: "verano", verano: "otono", otono: "invierno", invierno: "primavera" };

/** Fechas de la estación que acaba y de la que empieza (la siguiente). */
function tramos(e: Estacion, today: string) {
  const y = Number(today.slice(0, 4));
  const now = estaciones(y);
  const start = now[e];
  const prevYear = e === "primavera" ? y - 1 : y;
  const prevStart = estaciones(prevYear)[ANTES[e]];
  const next = e === "invierno" ? estaciones(y + 1).primavera : now[DESPUES[e]];
  return { prevStart, start, next };
}

/**
 * 4.34.0 · Lo que dice el saludo de un día señalado con los datos del club: la carta de los Reyes,
 * el número del sorteo de Navidad, la pareja del año, los goles fantasma o el parte de la estación.
 * Solo se pide cuando sale el saludo. Sin permiso para ver partidos, el saludo de siempre.
 */
export async function fiestaSaludo(f: Fiesta): Promise<Texto | null> {
  if (!CON_DATOS.includes(f)) return null;
  const s = await getSession();
  const supabase = await createClient();
  const { data: me } = await supabase.from("players").select("id, first_name, last_name, nickname").eq("user_id", s.user.id)
    .maybeSingle<Pick<Player, "id" | "first_name" | "last_name" | "nickname">>();
  const myName = me ? shirtName(me) : s.profile.full_name.split(" ")[0] || null;

  if (f === "gordo") {
    if (!s.can("lottery_sell") && !s.can("lottery_admin")) return gordo({ number: null, sold: null, prizeCents: null, shares: null });
    const { year } = madridParts(new Date());
    const { data: c } = await supabase.from("lottery_campaigns").select("id, lottery_number, total_shares, winning_prize_cents")
      .eq("year", year).ilike("draw_type", "%navidad%").neq("status", "draft").order("created_at", { ascending: false }).limit(1)
      .maybeSingle<{ id: string; lottery_number: string; total_shares: number; winning_prize_cents: number | null }>();
    let sold: number | null = null;
    if (c) {
      const { data: sales } = await supabase.from("lottery_sales").select("quantity").eq("campaign_id", c.id).eq("seller_id", s.user.id).is("cancelled_at", null)
        .returns<{ quantity: number }[]>();
      sold = (sales ?? []).reduce((a, x) => a + x.quantity, 0);
    }
    return gordo({ number: c?.lottery_number ?? null, sold, prizeCents: c?.winning_prize_cents ?? null, shares: c?.total_shares ?? null });
  }

  if (!s.can("matches")) return null;
  const today = madridDay();
  const isSeason = f === "primavera" || f === "verano" || f === "otono" || f === "invierno";

  // Partidos: los de la temporada, o los de la estación que acaba (puede caer en la temporada pasada)
  let q = supabase.from("matches").select("id, match_date, status, goals_for, goals_against, mvp_player_id, rival:rivals!inner(name)").in("status", ["played", "scheduled"]);
  const t = isSeason ? tramos(f as Estacion, today) : null;
  q = t ? q.gte("match_date", t.prevStart).lt("match_date", t.next) : q.eq("season", seasonOf());
  const { data } = await q.limit(400).returns<MatchRow[]>();
  const rows = data ?? [];
  const played = rows.filter((m) => m.status === "played" && m.goals_for != null && m.goals_against != null && m.match_date <= today);
  const asPlayed = (ms: MatchRow[]): PlayedRow[] => ms.map((m) => ({ id: m.id, date: m.match_date, gf: m.goals_for!, ga: m.goals_against!, rival: m.rival.name }));

  if (t) {
    const before = played.filter((m) => m.match_date < t.start);
    const upcoming = rows.filter((m) => m.status === "scheduled" && m.match_date >= today && m.match_date < t.next).length;
    return parteMeteo(f as Estacion, asPlayed(before), upcoming);
  }

  const ids = played.map((m) => m.id);
  const { data: goals } = ids.length
    ? await supabase.from("match_goals").select("match_id, scorer_id, assist_id, own_goal").in("match_id", ids).returns<GoalRow[]>()
    : { data: [] as GoalRow[] };

  if (f === "halloween") return golesFantasma(goals ?? [], asPlayed(played));

  const people = new Set<string>();
  for (const g of goals ?? []) for (const id of [g.scorer_id, g.assist_id]) if (id) people.add(id);
  let voy: string[] = [];
  if (f === "reyes" && ids.length) {
    const { data: c } = await supabase.from("match_callups").select("player_id").in("match_id", ids).eq("reply", "yes").returns<{ player_id: string }[]>();
    voy = (c ?? []).map((x) => x.player_id);
    for (const id of voy) people.add(id);
  }
  const mvps = played.map((m) => m.mvp_player_id).filter((x): x is string => !!x);
  for (const id of mvps) people.add(id);
  const { data: ps } = people.size
    ? await supabase.from("players").select("id, first_name, last_name, nickname").in("id", [...people]).returns<Pick<Player, "id" | "first_name" | "last_name" | "nickname">[]>()
    : { data: [] as Pick<Player, "id" | "first_name" | "last_name" | "nickname">[] };
  const names = new Map((ps ?? []).map((p) => [p.id, shirtName(p)]));

  if (f === "sanvalentin") return parejaDelAno(goals ?? [], names);

  // Reyes
  let myPlayed = 0;
  if (me && ids.length) {
    const { count } = await supabase.from("match_appearances").select("id", { count: "exact", head: true }).in("match_id", ids).eq("player_id", me.id);
    myPlayed = count ?? 0;
  }
  const myGoals = me ? (goals ?? []).filter((g) => g.scorer_id === me.id).length : 0;
  return cartaReyes({ goals: goals ?? [], voy, mvps, names, me: { id: me?.id ?? null, name: myName, goals: myGoals, played: myPlayed } });
}
