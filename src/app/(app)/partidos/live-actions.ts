"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { refreshHeader } from "@/lib/sistema/header-cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/sistema/session";
import { sendPush } from "@/lib/push/push";
import { resultNotice } from "@/lib/liga/result-watch";
import { CLUB_NAME, CLUB_SHORT, todayMadrid, type MatchRow } from "@/lib/partidos/matches";
import { shirtName } from "@/lib/plantilla/squad";
import { logDbError } from "@/lib/comun/db-result";
import { breakNotice, fixedNotice, goalNotice, type LiveNoticeCtx } from "@/lib/partidos/live-push";
import { liveClock, liveScore, type LiveEvent, type LiveKind } from "@/lib/partidos/live";
import { fetchLiveEvents } from "@/lib/partidos/live-queries";

export type LiveState = { error?: string; ok?: string } | undefined;

const UUID = /^[0-9a-f-]{36}$/i;
const KINDS: LiveKind[] = ["goal", "goal_against", "yellow", "red", "keeper"];
const errMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e);
  if (/row-level security|42501/.test(m)) return "No tienes permiso para hacer esto";
  return m;
};

async function ready(matchId: string) {
  const s = await getSession();
  if (!s.can("matches", "update")) throw new Error("No tienes permiso para hacer esto");
  if (!UUID.test(matchId)) throw new Error("Partido no encontrado");
  const supabase = await createClient();
  const { data: m } = await supabase.from("matches").select("*, rival:rivals!inner(*)").eq("id", matchId).maybeSingle<MatchRow>();
  if (!m) throw new Error("Partido no encontrado");
  return { s, supabase, m };
}

function refresh(id: string) {
  revalidatePath("/");
  revalidatePath(`/partidos/${id}`);
  revalidatePath(`/partidos/${id}/directo`);
}

/** Lo que se guarda para un móvil sin cobertura: pasada una hora, el marcador de entonces ya no dice nada. */
const LIVE_TTL = 60 * 60;
const topicOf = (matchId: string) => matchId.replaceAll("-", "").slice(0, 32);

/**
 * 5.5.0 · Avisa a todo el equipo (menos a quien lleva el acta) con el marcador de ahora mismo. Todos los del partido
 * llevan la misma etiqueta: en la pantalla bloqueada solo queda el último. Sale después de contestar, para no hacer
 * esperar a quien apunta, y solo el día del partido (en otro día el directo se abre para corregir o probar).
 */
function notifyLive(m: MatchRow, me: string, build: (events: LiveEvent[], c: LiveNoticeCtx) => { title: string; body: string } | null, renotify = true) {
  if (!m.live_started_at || m.match_date !== todayMadrid()) return;
  after(async () => {
    try {
      const admin = createAdminClient();
      const evs = await admin.from("match_live_events").select("*").eq("match_id", m.id).order("created_at").returns<LiveEvent[]>();
      logDbError(evs, "avisos del directo (lo apuntado)");
      if (!evs.data) return; // sin los datos saldría un 0-0 falso
      const ids = [...new Set(evs.data.flatMap((e) => [e.player_id, e.assist_id]).filter((x): x is string => !!x))];
      const [team, players] = await Promise.all([
        admin.from("profiles").select("id").eq("active", true).neq("id", me),
        ids.length ? admin.from("players").select("id, first_name, last_name, nickname").in("id", ids) : Promise.resolve({ data: [], error: null }),
      ]);
      logDbError(team, "avisos del directo (equipo)");
      logDbError(players, "avisos del directo (nombres)");
      const names = new Map((players.data ?? []).map((p) => [p.id as string, shirtName(p)]));
      const n = build(evs.data, { club: CLUB_SHORT, rival: m.rival.name, name: (id) => (id ? names.get(id) ?? null : null) });
      if (!n) return;
      await sendPush((team.data ?? []).map((p) => p.id as string), { ...n, url: "/", tag: `partido-${m.id}`, renotify }, undefined, { ttl: LIVE_TTL, topic: topicOf(m.id), urgent: true });
    } catch (e) {
      console.error("avisos del directo", e); // un aviso no debe romper el acta
    }
  });
}

/** Pitido inicial (o empieza la segunda parte). */
export async function startHalf(matchId: string, half: 1 | 2): Promise<LiveState> {
  try {
    const { supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya no está pendiente");
    const patch = half === 1 ? { live_started_at: new Date().toISOString() } : { live_second_at: new Date().toISOString() };
    if (half === 2 && !m.live_started_at) Object.assign(patch, { live_started_at: new Date().toISOString() });
    const { error } = await supabase.from("matches").update(patch).eq("id", matchId);
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(matchId);
  return { ok: half === 1 ? "¡Arranca el partido!" : "Segunda parte" };
}

/** 5.5.0 · Descanso: para el minutero y avisa al equipo con el marcador (una sola vez, aunque se toque dos). */
export async function halfTime(matchId: string): Promise<LiveState> {
  try {
    const { s, supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya no está pendiente");
    if (!m.live_started_at) throw new Error("El partido aún no ha empezado");
    const { data, error } = await supabase.from("matches").update({ live_break_at: new Date().toISOString() })
      .eq("id", matchId).is("live_break_at", null).is("live_second_at", null).select("id");
    if (error) throw error;
    if (data.length) notifyLive(m, s.user.id, breakNotice);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(matchId);
  return { ok: "Descanso" };
}

/** Apunta un gol, un gol del rival, una tarjeta o un cambio de portero, con el minuto de ese momento. */
export async function addLiveEvent(matchId: string, input: { kind: LiveKind; player_id?: string | null; assist_id?: string | null; own_goal?: boolean }): Promise<LiveState> {
  try {
    const { s, supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya está finalizado: los cambios, en el acta");
    if (!KINDS.includes(input.kind)) throw new Error("No válido");
    const player = input.kind === "goal_against" || input.own_goal ? null : input.player_id && UUID.test(input.player_id) ? input.player_id : null;
    const assist = input.kind === "goal" && !input.own_goal && input.assist_id && UUID.test(input.assist_id) && input.assist_id !== player ? input.assist_id : null;
    if ((input.kind === "yellow" || input.kind === "red") && !player) throw new Error("Elige a quién le han sacado la tarjeta");
    if (input.kind === "keeper" && !player) throw new Error("Elige quién se pone de portero");
    const clock = liveClock(m);
    const { data: saved, error } = await supabase.from("match_live_events").insert({
      match_id: matchId, kind: input.kind, player_id: player, assist_id: assist, own_goal: input.kind === "goal" && !!input.own_goal,
      half: clock?.half ?? null, minute: clock?.minute ?? null,
    }).select("id").single();
    if (error) throw error;
    if (input.kind === "goal" || input.kind === "goal_against") {
      notifyLive(m, s.user.id, (events, c) => {
        const e = events.find((x) => x.id === saved.id);
        return e ? goalNotice(e, events, c) : null; // ya borrado: no se anuncia
      });
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(matchId);
  return { ok: "Apuntado" };
}

/** Borra algo apuntado por error. */
export async function deleteLiveEvent(matchId: string, eventId: string): Promise<LiveState> {
  try {
    const { s, supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya está finalizado: los cambios, en el acta");
    if (!UUID.test(eventId)) throw new Error("No encontrado");
    const { data: gone, error } = await supabase.from("match_live_events").delete().eq("id", eventId).eq("match_id", matchId).select("kind");
    if (error) throw error;
    // Si era un gol, el marcador que tiene el equipo en el móvil ya no vale: se cambia por el bueno, sin volver a sonar
    if (gone.some((e) => e.kind === "goal" || e.kind === "goal_against")) notifyLive(m, s.user.id, fixedNotice, false);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(matchId);
  return { ok: "Borrado" };
}

/** Empezar de cero: quita el pitido inicial y todo lo apuntado (por si se empezó sin querer). */
export async function resetLive(matchId: string): Promise<LiveState> {
  try {
    const { supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya está finalizado");
    const { error: e1 } = await supabase.from("match_live_events").delete().eq("match_id", matchId);
    if (e1) throw e1;
    const { error } = await supabase.from("matches").update({ live_started_at: null, live_break_at: null, live_second_at: null }).eq("id", matchId);
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(matchId);
  return { ok: "Directo reiniciado" };
}

/** Pitido final: guarda el marcador, avisa al equipo (si se quiere) y lleva al acta express, ya rellena con lo apuntado. */
export async function finishLive(matchId: string, notify: boolean): Promise<LiveState> {
  try {
    const { s, supabase, m } = await ready(matchId);
    if (m.status !== "scheduled") throw new Error("El partido ya está finalizado");
    const { gf, ga } = liveScore(await fetchLiveEvents(supabase, matchId));
    const { error } = await supabase.from("matches").update({ goals_for: gf, goals_against: ga, status: "played" }).eq("id", matchId);
    if (error) throw error;
    if (notify) {
      const n = resultNotice({ gf, ga, home: m.is_home, club: CLUB_NAME, rival: m.rival.name });
      const { data } = await createAdminClient().from("profiles").select("id").eq("active", true).neq("id", s.user.id);
      await sendPush((data ?? []).map((p) => p.id), { title: n.title, body: n.body, url: `/partidos/${matchId}`, tag: `partido-${matchId}`, renotify: true }, undefined, { topic: topicOf(matchId), urgent: true });
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/partidos", "layout");
  refreshHeader(); // 4.56.0 · el resultado en la tira «Hoy jugamos»
  refresh(matchId);
  redirect(`/partidos/${matchId}/acta-express?directo=1`); // 4.66.0 · al resumen del acta express
}
