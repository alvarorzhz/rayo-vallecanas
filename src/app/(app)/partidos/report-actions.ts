"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { checkSeasonGoals } from "@/lib/temporada/season-goals-server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/sistema/session";
import { sendPush } from "@/lib/push/push";
import { fetchLeagueDraft } from "@/lib/partidos/league-draft-server";
import { CLUB_NAME, type MatchRow } from "@/lib/partidos/matches";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import { activeUsers, announceMvpOpen } from "@/lib/mvp/mvp-server";
import { openZone } from "@/lib/noticias/mixed-zone-server";
import { mvpClosesAt, untilLabel } from "@/lib/mvp/mvp";
import { canExpress } from "@/lib/partidos/acta-express";
import { madridDay } from "@/lib/comun/dates";
import { refreshHeader } from "@/lib/sistema/header-cache";
import { type DraftApp, type ReportDraft } from "@/lib/partidos/reports";

export type ReportState = { error?: string; ok?: string } | undefined;
export type PrefillResult = { error?: string; ok?: string; draft?: ReportDraft };

const UUID = /^[0-9a-f-]{36}$/i;
const errMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e);
  if (/row-level security|42501/.test(m)) return "No tienes permiso para hacer esto";
  return m;
};

/** Comprueba y limpia lo que manda el formulario del acta. */
function cleanDraft(raw: unknown, goalsFor: number): ReportDraft {
  const d = raw as ReportDraft;
  if (!d || typeof d !== "object" || typeof d.apps !== "object" || !Array.isArray(d.goals)) throw new Error("Acta no válida");
  const apps: Record<string, DraftApp> = {};
  for (const [id, a] of Object.entries(d.apps)) {
    if (!UUID.test(id) || !a) continue;
    const gk = !!a.goalkeeper;
    apps[id] = {
      started: !!a.started,
      goalkeeper: gk,
      conceded: gk ? Math.max(0, Math.min(99, Math.trunc(Number(a.conceded) || 0))) : 0,
      yellows: Math.max(0, Math.min(2, Math.trunc(Number(a.yellows) || 0))),
      red: !!a.red,
    };
  }
  if (Object.keys(apps).length > 30) throw new Error("Demasiados jugadores en el acta");
  if (d.goals.length > goalsFor) throw new Error(`Hay más goles apuntados que los ${goalsFor} del marcador`);
  const goals = d.goals.map((g) => {
    const scorer = g?.scorer === "own" ? "own" : UUID.test(g?.scorer ?? "") ? g.scorer : "";
    const assist = UUID.test(g?.assist ?? "") ? g.assist : "";
    if (scorer && scorer !== "own" && !apps[scorer]) throw new Error("Un goleador no está marcado como que jugó");
    if (assist && !apps[assist]) throw new Error("Un asistente no está marcado como que jugó");
    if (assist && assist === scorer) throw new Error("Un jugador no puede darse la asistencia a sí mismo");
    return { scorer, assist };
  });
  return { apps, goals };
}

/** Guarda el acta (sustituye la anterior). */
export async function saveReport(matchId: string, _: ReportState, f: FormData): Promise<ReportState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  if (!UUID.test(matchId)) return { error: "Partido no encontrado" };
  const supabase = await createClient();
  let m: MatchRow;
  let draft: ReportDraft;
  try {
    const { data } = await supabase.from("matches").select("*, rival:rivals!inner(*)").eq("id", matchId).maybeSingle<MatchRow>();
    if (!data) throw new Error("Partido no encontrado");
    if (data.status !== "played") throw new Error("Primero pon el resultado del partido");
    m = data;
    draft = cleanDraft(JSON.parse(String(f.get("payload") ?? "{}")), data.goals_for ?? 0);
    await storeReport(supabase, matchId, draft);
  } catch (e) {
    return { error: errMsg(e) };
  }
  await afterReport(supabase, s.user.id, m, draft, !m.report_saved_at && f.get("notify") === "on");
  redirect(`/partidos/${matchId}?acta=1#acta`);
}

type DB = Awaited<ReturnType<typeof createClient>>;

/** 4.32.5 · Todo de una vez en la base de datos: si algo falla a medias, el acta anterior se queda como estaba. */
async function storeReport(supabase: DB, matchId: string, draft: ReportDraft) {
  const appRows = Object.entries(draft.apps).map(([player_id, a]) => ({ player_id, ...a }));
  const goalRows = draft.goals
    .map((g, i) => ({ scorer_id: g.scorer && g.scorer !== "own" ? g.scorer : null, assist_id: g.assist || null, own_goal: g.scorer === "own", sort: i }))
    .filter((g) => g.scorer_id || g.assist_id || g.own_goal);
  const { error } = await supabase.rpc("save_match_report", { p_match: matchId, p_apps: appRows, p_goals: goalRows });
  if (error) throw error;
}

/** Tras guardar el acta: objetivos de temporada, votación del MVP, aviso al equipo y pantallas al día. */
async function afterReport(supabase: DB, me: string, m: MatchRow, draft: ReportDraft, notify: boolean) {
  const matchId = m.id;
  // 4.20.0 · ¿Con este acta se cumple algún objetivo de la temporada? (por detrás)
  after(() => checkSeasonGoals());

  // Se abre la votación del MVP (o, si ya estaba abierta, se ponen al día los candidatos)
  const closes = mvpClosesAt();
  const { data: opened } = await supabase.rpc("mvp_open", { p_match: matchId, p_candidates: Object.keys(draft.apps), p_closes: closes.toISOString() });
  // 5.42.0 · Acta nueva: La Voz pregunta a tres de los que han jugado (por detrás; con La Voz apagada, no)
  if (opened && !(await getSession()).settings.modules_off.includes("news")) after(() => openZone(m, draft));
  if (opened || notify) {
    const ids = [...new Set(draft.goals.map((g) => g.scorer).filter((x) => x && x !== "own"))];
    const { data: ps } = ids.length ? await supabase.from("players").select("*").in("id", ids).returns<Player[]>() : { data: [] as Player[] };
    const name = (id: string) => { const p = ps?.find((x) => x.id === id); return p ? shirtName(p) : "?"; };
    const count = new Map<string, number>();
    for (const g of draft.goals) if (g.scorer && g.scorer !== "own") count.set(g.scorer, (count.get(g.scorer) ?? 0) + 1);
    const scorers = [...count].map(([id, n]) => `${name(id)}${n > 1 ? ` (${n})` : ""}`).join(", ");
    if (opened) {
      // Un solo aviso: la votación (con el resumen del acta si se dejó marcado «Avisar»)
      await announceMvpOpen(m, untilLabel(closes), { except: me, scorers: notify ? scorers : undefined });
    } else {
      const score = m.is_home ? `${CLUB_NAME} ${m.goals_for}-${m.goals_against} ${m.rival.name}` : `${m.rival.name} ${m.goals_against}-${m.goals_for} ${CLUB_NAME}`;
      await sendPush(await activeUsers(me), {
        title: "📋 Acta del partido",
        body: [score, scorers && `⚽ ${scorers}`].filter(Boolean).join(" · "),
        url: `/partidos/${matchId}`,
        tag: `acta-${matchId}`,
      });
    }
  }

  revalidatePath(`/partidos/${matchId}`);
  revalidatePath("/plantilla", "layout");
  revalidatePath("/");
}

/**
 * 4.66.0 · Acta express: guarda de una vez el marcador (si falta o se ha corregido) y el acta.
 * Primero el marcador; si el acta fallara después, el resultado ya queda puesto y se puede repetir.
 */
export async function saveExpress(matchId: string, input: { gf: number; ga: number; draft: ReportDraft; notify: boolean }): Promise<ReportState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  if (!UUID.test(matchId)) return { error: "Partido no encontrado" };
  const supabase = await createClient();
  let m: MatchRow;
  let draft: ReportDraft;
  try {
    const { gf, ga } = input ?? {};
    if (![gf, ga].every((n) => Number.isInteger(n) && n >= 0 && n <= 99)) throw new Error("Pon los goles de los dos equipos");
    const { data } = await supabase.from("matches").select("*, rival:rivals!inner(*)").eq("id", matchId).maybeSingle<MatchRow>();
    if (!data) throw new Error("Partido no encontrado");
    if (!canExpress(data, madridDay())) {
      throw new Error(data.report_saved_at ? "Este partido ya tiene acta: corrígela en el acta completa" : "Este partido no se puede cerrar todavía");
    }
    draft = cleanDraft(input.draft, gf);
    if (data.status !== "played" || data.goals_for !== gf || data.goals_against !== ga) {
      const { error } = await supabase.from("matches").update({ goals_for: gf, goals_against: ga, status: "played" }).eq("id", matchId);
      if (error) throw error;
      refreshHeader(); // 4.56.0 · el resultado en la tira «Hoy jugamos»
      revalidatePath("/partidos", "layout");
    }
    m = { ...data, goals_for: gf, goals_against: ga, status: "played" };
    await storeReport(supabase, matchId, draft);
  } catch (e) {
    return { error: errMsg(e) };
  }
  await afterReport(supabase, s.user.id, m, draft, !!input.notify);
  redirect(`/partidos/${matchId}?acta=1#acta`);
}

/** Borra el acta. */
export async function deleteReport(matchId: string): Promise<ReportState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  if (!UUID.test(matchId)) return { error: "Partido no encontrado" };
  // 4.32.5 · De una vez (el MVP votado se queda aunque se borre el acta)
  const { error } = await supabase.rpc("delete_match_report", { p_match: matchId });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/partidos/${matchId}`);
  revalidatePath("/plantilla", "layout");
  redirect(`/partidos/${matchId}`);
}

/** Trae de la web de la liga quién jugó, los goles, los encajados y las tarjetas (no guarda: rellena el formulario). */
export async function leaguePrefill(matchId: string): Promise<PrefillResult> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  return fetchLeagueDraft(await createClient(), matchId);
}
