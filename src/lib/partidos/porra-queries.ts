import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { shirtName } from "@/lib/plantilla/squad";
import { porraOpen, porraPoints, porraTable, type Prediction } from "@/lib/partidos/porra";
import type { Match } from "@/lib/partidos/matches";
import { todayMadrid } from "@/lib/partidos/matches";
import { nostradamusSet, oracleFor, type Oracle, type PlayedMatch } from "@/lib/partidos/nostradamus";

type DB = Awaited<ReturnType<typeof createClient>>;
export type PorraName = { name: string; avatar: string | null };

/**
 * Nombres de los que juegan la porra: el apodo de su ficha de jugador o, si no tiene, su nombre.
 * Los jugadores no pueden leer la lista de usuarios, así que se lee con la clave de servicio (solo el nombre y la foto).
 */
export async function porraNames(ids: string[]): Promise<Map<string, PorraName>> {
  const out = new Map<string, PorraName>();
  if (!ids.length) return out;
  const admin = createAdminClient();
  const [{ data: profiles }, { data: players }] = await Promise.all([
    admin.from("profiles").select("id, full_name, avatar_url").in("id", ids),
    admin.from("players").select("user_id, first_name, last_name, nickname, photo_url").in("user_id", ids),
  ]);
  for (const p of profiles ?? []) out.set(p.id as string, { name: String(p.full_name).split(" ")[0], avatar: (p.avatar_url as string | null) ?? null });
  for (const p of players ?? []) {
    const prev = out.get(p.user_id as string);
    out.set(p.user_id as string, { name: shirtName(p as { first_name: string; last_name: string; nickname: string | null }), avatar: (p.photo_url as string | null) ?? prev?.avatar ?? null });
  }
  return out;
}

export type PorraPick = { user_id: string; goals_for: number; goals_against: number; points: number | null; name: string; avatar: string | null; me: boolean };
export type PorraBoard = { open: boolean; mine: { goals_for: number; goals_against: number } | null; count: number; picks: PorraPick[] };

/**
 * 4.31.5 · Los pronósticos de un partido y, mientras está abierta, el total; las dos consultas a la vez.
 * Se guarda durante la petición: Inicio la pide por adelantado (preloadPorra) en cuanto sabe el partido,
 * y la tarjeta de la porra ya se la encuentra hecha en vez de esperar a que acabe todo lo demás.
 */
const porraRowsCached = cache(async (matchId: string, open: boolean) => fetchPorraRows(await createClient(), matchId, open));
async function fetchPorraRows(supabase: DB, matchId: string, open: boolean) {
  const [{ data }, total] = await Promise.all([
    supabase.from("match_predictions").select("match_id, user_id, goals_for, goals_against").eq("match_id", matchId).returns<Prediction[]>(),
    // Mientras está abierta cada uno ve solo el suyo: el total se cuenta con la clave de servicio (solo el número)
    open ? createAdminClient().from("match_predictions").select("match_id", { count: "exact", head: true }).eq("match_id", matchId).then((r) => r.count) : null,
  ]);
  return { data, total };
}
// Fuera de una petición de React (pruebas…) cache no guarda nada: se usa el cliente que llega
const porraRows = (supabase: DB, matchId: string, open: boolean) => porraRowsCached(matchId, open).catch(() => fetchPorraRows(supabase, matchId, open));

/** Empieza a leer la porra de un partido (solo si está abierta, que es cuando sale la tarjeta). */
export function preloadPorra(m: Pick<Match, "id" | "status" | "match_date" | "kickoff">) {
  if (porraOpen(m)) porraRowsCached(m.id, true).catch(() => null);
}

/** La porra de un partido: mi pronóstico, cuántos han jugado y, ya cerrada, los de todos con sus puntos. */
export async function fetchPorra(supabase: DB, m: Pick<Match, "id" | "status" | "match_date" | "kickoff" | "goals_for" | "goals_against">, userId: string): Promise<PorraBoard> {
  const open = porraOpen(m);
  const { data, total } = await porraRows(supabase, m.id, open);
  const rows = data ?? [];
  const mineRow = rows.find((r) => r.user_id === userId) ?? null;
  const mine = mineRow ? { goals_for: mineRow.goals_for, goals_against: mineRow.goals_against } : null;
  if (open) return { open, mine, count: total ?? rows.length, picks: [] };
  const names = await porraNames(rows.map((r) => r.user_id));
  const picks = rows
    .map((r) => ({ ...r, points: porraPoints(r, m), name: names.get(r.user_id)?.name ?? "—", avatar: names.get(r.user_id)?.avatar ?? null, me: r.user_id === userId }))
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name, "es"));
  return { open, mine, count: rows.length, picks };
}

/** Clasificación de la porra de una temporada (solo partidos ya jugados). */
export async function fetchPorraSeason(supabase: DB, season: string) {
  // 5.20.0 · Partidos y pronósticos a la vez (antes, unos detrás de otros)
  const [{ data: matches }, { data: preds }] = await Promise.all([
    supabase.from("matches").select("id, status, goals_for, goals_against, match_date").eq("season", season).eq("status", "played").neq("competition", "friendly"),
    supabase.from("match_predictions").select("match_id, user_id, goals_for, goals_against, match:matches!inner(id)")
      .eq("match.season", season).eq("match.status", "played").neq("match.competition", "friendly").returns<Prediction[]>(),
  ]);
  const table = porraTable(preds ?? [], (matches ?? []) as { id: string; status: string; goals_for: number | null; goals_against: number | null }[]);
  const names = await porraNames(table.map((r) => r.user_id));
  // 4.30.2 · Sorpresa: quien lleva dos resultados clavados, «Nostradamus» durante una semana
  const nostra = nostradamusSet(preds ?? [], (matches ?? []) as PlayedMatch[], todayMadrid());
  return { table: table.map((r) => ({ ...r, ...(names.get(r.user_id) ?? { name: "—", avatar: null }), nostradamus: nostra.has(r.user_id) })), matches: (matches ?? []).length };
}

/**
 * 4.30.2 · Sorpresa de la porra: la bola de cristal si he clavado un resultado en los últimos días
 * y si me toca el mote de «Nostradamus». Solo mis pronósticos (los demás no hacen falta).
 */
export async function fetchMyOracle(supabase: DB, userId: string, season: string): Promise<{ oracle: Oracle | null; nostradamus: boolean }> {
  const { data } = await supabase.from("match_predictions")
    .select("match_id, user_id, goals_for, goals_against, match:matches!inner(id, match_date, status, goals_for, goals_against, season, rival:rivals!inner(name))")
    .eq("user_id", userId).eq("match.season", season).eq("match.status", "played")
    .returns<(Prediction & { match: PlayedMatch & { rival: { name: string } } })[]>();
  const rows = data ?? [];
  const today = todayMadrid();
  const matches = rows.map((r) => ({ ...r.match, rival: r.match.rival.name }));
  const oracle = oracleFor(userId, rows, matches, today);
  return { oracle, nostradamus: nostradamusSet(rows, matches, today).has(userId) };
}
