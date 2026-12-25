import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { logDbError } from "@/lib/comun/db-result";
import { seasonOf } from "@/lib/comun/season";
import { madridDay } from "@/lib/comun/dates";
import { sendPush } from "@/lib/push/push";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import type { MatchRow } from "@/lib/partidos/matches";
import type { ReportDraft } from "@/lib/partidos/reports";
import { pickZone, type ZoneQuote, type ZoneStatus } from "@/lib/noticias/mixed-zone";

/** 5.42.0 · La zona mixta de La Voz: preguntar tras el partido y leer lo que han contestado. */
type DB = Awaited<ReturnType<typeof createClient>>;
const DAY = 86_400_000;
const UUID = /^[0-9a-f-]{36}$/i;
type Who = Pick<Player, "id" | "first_name" | "last_name" | "nickname" | "photo_url" | "user_id">;
const WHO = "player:players!inner(id, first_name, last_name, nickname, photo_url, user_id)";

export const zoneTitle = (m: { round: string | null } | null | undefined) => (m?.round ? `Zona mixta, ${m.round.toLowerCase()}` : "Zona mixta");

/** El aviso al preguntado. */
export const sendZonePush = (userId: string, id: string, question: string) => sendPush([userId], {
  title: "🎙️ Zona mixta: una pregunta y te dejamos ir",
  body: `${question} Contesta en una frase y sale en La Voz.`,
  url: `/la-voz/zona-mixta/${id}`,
  tag: `zona-${id}`,
});

/**
 * Al guardar el acta por primera vez: pregunta a tres de los que jugaron y tienen la app. Solo si el partido es de esta
 * semana (un acta antigua que se pasa ahora no molesta a nadie) y si aún no se ha preguntado a nadie.
 */
export async function openZone(m: MatchRow, draft: ReportDraft): Promise<void> {
  try {
    if (m.goals_for == null || m.goals_against == null || Date.parse(madridDay()) - Date.parse(m.match_date) > 7 * DAY) return;
    const admin = createAdminClient();
    const ids = Object.keys(draft.apps);
    if (!ids.length) return;
    const [already, players, recent] = await Promise.all([
      admin.from("mixed_zone").select("id").eq("match_id", m.id).limit(1),
      admin.from("players").select("id, user_id, profile:profiles!players_user_id_fkey(active)").in("id", ids).not("user_id", "is", null)
        .returns<{ id: string; user_id: string; profile: { active: boolean } | null }[]>(),
      admin.from("mixed_zone").select("player_id").gte("created_at", new Date(Date.now() - 16 * DAY).toISOString()),
    ]);
    if (already.error || players.error || already.data?.length) return void logDbError(already.error ? already : players, "zona mixta (preparar)");
    const users = new Map((players.data ?? []).filter((p) => p.profile?.active).map((p) => [p.id, p.user_id]));
    const before = new Set((recent.data ?? []).map((r) => r.player_id as string));
    const picks = pickZone({ id: m.id, rival: m.rival.name, goalsFor: m.goals_for, goalsAgainst: m.goals_against }, ids.filter((id) => users.has(id)).map((id) => ({
      id, ...draft.apps[id], recent: before.has(id),
      goals: draft.goals.filter((g) => g.scorer === id).length, assists: draft.goals.filter((g) => g.assist === id).length,
    })));
    if (!picks.length) return;
    // Si dos personas guardan el acta a la vez, la segunda no repite preguntas ni avisos
    const r = await admin.from("mixed_zone").upsert(picks.map((p) => ({ match_id: m.id, ...p })), { onConflict: "match_id,player_id", ignoreDuplicates: true })
      .select("id, player_id, question").returns<{ id: string; player_id: string; question: string }[]>();
    logDbError(r, "zona mixta (preguntar)");
    await Promise.all((r.data ?? []).map((z) => sendZonePush(users.get(z.player_id)!, z.id, z.question)));
  } catch (e) {
    // La zona mixta es un extra: nunca estropea el acta
    console.error("Zona mixta:", e instanceof Error ? e.message : e);
  }
}

/** Lo contestado en cada partido (sin lo que haya quitado la redacción), con la cara y el dorsal de quien habla. */
export async function fetchZones(supabase: DB, matchIds: (string | null | undefined)[]): Promise<Map<string, ZoneQuote[]>> {
  const ids = [...new Set(matchIds.filter((x): x is string => !!x))];
  const out = new Map<string, ZoneQuote[]>();
  if (!ids.length) return out;
  const r = await supabase.from("mixed_zone").select(`id, match_id, question, answer, ${WHO}`).in("match_id", ids).eq("status", "answered").eq("hidden", false)
    .order("answered_at").order("id").returns<{ id: string; match_id: string; question: string; answer: string; player: Who }[]>();
  logDbError(r, "zona mixta (leer)");
  if (!r.data?.length) return out;
  const { data: squad } = await supabase.from("squad_members").select("player_id, number").eq("season", seasonOf()).in("player_id", r.data.map((z) => z.player.id))
    .returns<{ player_id: string; number: number | null }[]>();
  const number = new Map((squad ?? []).map((x) => [x.player_id, x.number]));
  for (const z of r.data) {
    out.set(z.match_id, [...(out.get(z.match_id) ?? []), { id: z.id, name: shirtName(z.player), number: number.get(z.player.id) ?? null, photo: z.player.photo_url, question: z.question, answer: z.answer }]);
  }
  return out;
}

/** Lo mismo para la web, por la dirección de cada crónica: solo lo que tiene visto bueno, y sin fotos. */
export async function fetchPublicZones(slugs: string[]): Promise<Map<string, ZoneQuote[]>> {
  const out = new Map<string, ZoneQuote[]>();
  if (!slugs.length) return out;
  const r = await createPublicClient().rpc("news_public_zone", { p_slugs: slugs });
  logDbError(r, "zona mixta (web)");
  for (const [i, z] of ((r.data ?? []) as { slug: string; name: string; question: string; answer: string }[]).entries()) {
    out.set(z.slug, [...(out.get(z.slug) ?? []), { id: String(i), name: z.name, number: null, photo: null, question: z.question, answer: z.answer }]);
  }
  return out;
}

export type ZoneRow = {
  id: string; match_id: string; question: string; answer: string | null; status: ZoneStatus; hidden: boolean; web: boolean;
  closes_at: string; answered_at: string | null; player: Who;
};
const ROW = `id, match_id, question, answer, status, hidden, web, closes_at, answered_at, ${WHO}`;
export type ZoneQuestion = ZoneRow & { match: Pick<MatchRow, "id" | "round" | "is_home" | "goals_for" | "goals_against"> & { rival: { name: string } } };

/** Una pregunta, para contestarla (la base de datos solo da las propias, o todas a la redacción). */
export async function fetchZoneQuestion(supabase: DB, id: string): Promise<ZoneQuestion | null> {
  if (!UUID.test(id)) return null;
  const { data } = await supabase.from("mixed_zone").select(`${ROW}, match:matches!inner(id, round, is_home, goals_for, goals_against, rival:rivals!inner(name))`).eq("id", id).maybeSingle<ZoneQuestion>();
  return data;
}

/** Las preguntas que me esperan (para Inicio). */
export async function fetchMyZone(supabase: DB, userId: string): Promise<{ id: string; question: string; closes_at: string }[]> {
  const { data } = await supabase.from("mixed_zone").select("id, question, closes_at, player:players!inner(user_id)").eq("status", "pending").eq("player.user_id", userId)
    .gt("closes_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(2).returns<{ id: string; question: string; closes_at: string }[]>();
  return data ?? [];
}

/** Todo lo preguntado en un partido (solo la redacción). */
export async function fetchZoneDesk(supabase: DB, matchId: string): Promise<ZoneRow[]> {
  const r = await supabase.from("mixed_zone").select(ROW).eq("match_id", matchId).order("created_at").order("id").returns<ZoneRow[]>();
  logDbError(r, "zona mixta (redacción)");
  return r.data ?? [];
}

/** La zona mixta más reciente, en una línea, para la redacción: cuántos han contestado. */
export async function fetchLatestZone(supabase: DB): Promise<{ matchId: string; asked: number; answered: number } | null> {
  const { data } = await supabase.from("mixed_zone").select("match_id, status").gte("created_at", new Date(Date.now() - 7 * DAY).toISOString())
    .order("created_at", { ascending: false }).limit(20).returns<{ match_id: string; status: ZoneStatus }[]>();
  if (!data?.length) return null;
  const mine = data.filter((z) => z.match_id === data[0].match_id);
  return { matchId: data[0].match_id, asked: mine.length, answered: mine.filter((z) => z.status === "answered").length };
}
