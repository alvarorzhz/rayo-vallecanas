"use server";
import { revalidatePath, updateTag } from "next/cache";
import { refreshHeader } from "@/lib/sistema/header-cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/sistema/session";
import { sendPush } from "@/lib/push/push";
import { resultNotice } from "@/lib/liga/result-watch";
import { COMPETITIONS, CLUB_NAME, hhmm, longDay, type MatchRow, type MatchStatus } from "@/lib/partidos/matches";
import { logDbError, must } from "@/lib/comun/db-result";
import { dayMoved, MOVED_PATCH } from "@/lib/partidos/moved";
import { askAgain, resetReplies } from "@/lib/convocatorias/callup-moved";
import { madridDay } from "@/lib/comun/dates";
import { crestPath, prepareCrest } from "@/lib/liga/crest-image";

export type MatchState = { error?: string; ok?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string, max = 200) => str(f, k).slice(0, max) || null;
const errMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e);
  if (/rivals_name_uniq/.test(m)) return "Ya hay un rival con ese nombre";
  if (/matches_rival_id_fkey/.test(m)) return "Ese rival tiene partidos: no se puede eliminar";
  if (/maps_url_check|home_maps_url_check/.test(m)) return "El enlace del mapa tiene que empezar por https://";
  if (/row-level security|42501/.test(m)) return "No tienes permiso para hacer esto";
  return m;
};
const url = (f: FormData, k: string) => {
  const v = str(f, k);
  if (v && !/^https:\/\/\S+$/.test(v)) throw new Error("El enlace del mapa tiene que empezar por https://");
  return v.slice(0, 500) || null;
};

function refresh(id?: string) {
  refreshHeader(); // 4.56.0 · la tira «Hoy jugamos» de la cabecera
  revalidatePath("/partidos", "layout");
  revalidatePath("/");
  if (id) revalidatePath(`/partidos/${id}`);
}

/** Avisa a todo el equipo (menos a quien hace el cambio). */
async function notifyTeam(title: string, body: string, matchId: string, skip: string[] = []) {
  const s = await getSession();
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id").eq("active", true).neq("id", s.user.id);
  await sendPush((data ?? []).map((p) => p.id as string).filter((id) => !skip.includes(id)), { title, body, url: `/partidos/${matchId}`, tag: `partido-${matchId}`, renotify: true });
}

/** 5.3.1 · Otro día: se vacían las respuestas y, si la convocatoria está publicada, se vuelve a preguntar a los convocados. */
async function afterMove(supabase: Awaited<ReturnType<typeof createClient>>, m: MatchRow) {
  await resetReplies(supabase, m.id);
  if (!m.callup_published_at || m.status !== "scheduled") return [];
  const s = await getSession();
  return askAgain(supabase, m, `${vsText(m)} · ahora el ${whenText(m)}`, s.user.id);
}

const vsText = (m: Pick<MatchRow, "is_home"> & { rival: { name: string } }) => (m.is_home ? `${CLUB_NAME} vs ${m.rival.name}` : `${m.rival.name} vs ${CLUB_NAME}`);
const whenText = (m: Pick<MatchRow, "match_date" | "kickoff">) => `${longDay(m.match_date)}${m.kickoff ? ` a las ${hhmm(m.kickoff)}` : ""}`;

/** Rival elegido o uno nuevo escrito en el formulario del partido. */
async function rivalFrom(supabase: Awaited<ReturnType<typeof createClient>>, f: FormData) {
  const id = str(f, "rival_id");
  if (id && id !== "new") return id;
  const name = str(f, "new_rival").slice(0, 60);
  if (!name) throw new Error("Elige el rival o escribe su nombre");
  const { data: found } = await supabase.from("rivals").select("id").ilike("name", name.replace(/[%_]/g, "\\$&")).maybeSingle();
  if (found) return found.id as string;
  const { data, error } = await supabase.from("rivals").insert({ name }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

function matchFromForm(f: FormData) {
  const match_date = str(f, "match_date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(match_date)) throw new Error("Indica la fecha del partido");
  const k = str(f, "kickoff");
  if (k && !/^\d{2}:\d{2}$/.test(k)) throw new Error("Hora no válida");
  const competition = COMPETITIONS.some((c) => c.key === str(f, "competition")) ? str(f, "competition") : "league";
  return {
    match_date,
    kickoff: k || null,
    competition,
    round: opt(f, "round", 40),
    is_home: str(f, "is_home") !== "0",
    venue: opt(f, "venue", 120),
    maps_url: url(f, "maps_url"),
    notes: opt(f, "notes", 2000),
  };
}

export async function createMatch(_: MatchState, f: FormData): Promise<MatchState> {
  const supabase = await createClient();
  let id: string;
  try {
    const rival_id = await rivalFrom(supabase, f);
    const row = matchFromForm(f);
    // Fuera de casa, si no se indica el campo, el habitual del rival
    if (!row.is_home && !row.venue) {
      const { data: r } = await supabase.from("rivals").select("home_venue, home_maps_url").eq("id", rival_id).single();
      row.venue = r?.home_venue ?? null;
      row.maps_url = row.maps_url ?? r?.home_maps_url ?? null;
    }
    const { data, error } = await supabase.from("matches").insert({ ...row, rival_id }).select("id, is_home, match_date, kickoff, rival:rivals(name)").single();
    if (error) throw error;
    id = data.id;
    if (f.get("notify") === "on") {
      const m = data as unknown as MatchRow;
      await notifyTeam("📅 Nuevo partido en el calendario", `${vsText(m)} · ${whenText(m)}`, id);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh();
  redirect(f.get("again") ? `/partidos/nuevo?ok=1` : `/partidos/${id}?nuevo=1`);
}

export async function updateMatch(id: string, _: MatchState, f: FormData): Promise<MatchState> {
  const supabase = await createClient();
  try {
    const { data: before } = await supabase.from("matches").select("match_date, kickoff, venue, status").eq("id", id).single();
    const rival_id = await rivalFrom(supabase, f);
    const row = matchFromForm(f);
    const otherDay = !!before && dayMoved(before, { match_date: row.match_date, status: before.status }, madridDay());
    const { data, error } = await supabase.from("matches").update({ ...row, rival_id, ...(otherDay ? MOVED_PATCH : {}) }).eq("id", id)
      .select("id, is_home, match_date, kickoff, status, callup_published_at, rival:rivals(name)").single();
    if (error) throw error;
    const asked = otherDay ? await afterMove(supabase, data as unknown as MatchRow) : [];
    const moved = before && (before.match_date !== row.match_date || hhmm(before.kickoff) !== row.kickoff || (before.venue ?? null) !== row.venue);
    if (moved && before.status === "scheduled" && f.get("notify") === "on") {
      const m = data as unknown as MatchRow;
      await notifyTeam("🔁 Cambio en el partido", `${vsText(m)} · ahora el ${whenText(m)}${row.venue ? ` en ${row.venue}` : ""}`, id, asked);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(id);
  redirect(`/partidos/${id}?guardado=1`);
}

/** Marcador final: el partido pasa a finalizado. */
export async function saveResult(id: string, _: MatchState, f: FormData): Promise<MatchState> {
  const supabase = await createClient();
  try {
    const gf = Number(str(f, "goals_for"));
    const ga = Number(str(f, "goals_against"));
    if (![gf, ga].every((n) => Number.isInteger(n) && n >= 0 && n <= 99) || str(f, "goals_for") === "" || str(f, "goals_against") === "")
      throw new Error("Pon los goles de los dos equipos");
    const { data: before } = await supabase.from("matches").select("status").eq("id", id).single();
    const { data, error } = await supabase.from("matches").update({ goals_for: gf, goals_against: ga, status: "played" })
      .eq("id", id).select("id, is_home, rival:rivals(name)").single();
    if (error) throw error;
    if (f.get("notify") === "on" && before?.status !== "played") {
      const m = data as unknown as MatchRow;
      const n = resultNotice({ gf, ga, home: m.is_home, club: CLUB_NAME, rival: m.rival.name });
      await notifyTeam(n.title, n.body, id);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(id);
  return { ok: "Resultado guardado" };
}

/** Aplazar, suspender o volver a dejarlo pendiente (con fecha nueva opcional). */
export async function setMatchStatus(id: string, _: MatchState, f: FormData): Promise<MatchState> {
  const supabase = await createClient();
  try {
    const status = str(f, "status") as MatchStatus;
    if (!["scheduled", "postponed", "cancelled"].includes(status)) throw new Error("Estado no válido");
    const patch: Record<string, unknown> = { status };
    const nd = str(f, "new_date");
    if (nd) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nd)) throw new Error("Fecha no válida");
      patch.match_date = nd;
      patch.status = "scheduled";
      const nk = str(f, "new_kickoff");
      if (nk && !/^\d{2}:\d{2}$/.test(nk)) throw new Error("Hora no válida");
      patch.kickoff = nk || null;
    }
    // Al volver a pendiente se quita el marcador
    if (patch.status === "scheduled") Object.assign(patch, { goals_for: null, goals_against: null });
    const { data: before } = await supabase.from("matches").select("match_date").eq("id", id).single();
    const otherDay = !!before && !!nd && dayMoved(before, { match_date: nd, status: "scheduled" }, madridDay());
    const { data, error } = await supabase.from("matches").update({ ...patch, ...(otherDay ? MOVED_PATCH : {}) }).eq("id", id)
      .select("id, is_home, match_date, kickoff, status, callup_published_at, rival:rivals(name)").single();
    if (error) throw error;
    const asked = otherDay ? await afterMove(supabase, data as unknown as MatchRow) : [];
    if (f.get("notify") === "on") {
      const m = data as unknown as MatchRow;
      const reason = opt(f, "reason", 140);
      if (status === "postponed" && !nd) await notifyTeam("⏸️ Partido aplazado", `${vsText(m)}${reason ? ` · ${reason}` : ""}. Os avisaremos de la nueva fecha.`, id);
      else if (status === "cancelled") await notifyTeam("⛔ Partido suspendido", `${vsText(m)}${reason ? ` · ${reason}` : ""}`, id);
      else if (nd) await notifyTeam("📅 Nueva fecha del partido", `${vsText(m)} · ${whenText(m)}`, id, asked);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(id);
  return { ok: "Partido actualizado" };
}

export async function deleteMatch(id: string): Promise<MatchState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("matches").delete().eq("id", id).select("id");
  if (error) return { error: errMsg(error) };
  // 5.48.0 · Lo decide la base de datos: jugado o con acta, solo un superadministrador
  if (!data?.length) return { error: "No se ha eliminado. Si el partido ya se jugó o tiene acta, solo puede eliminarlo un superadministrador." };
  refresh();
  redirect("/partidos?eliminado=1");
}

// ---------------------------------------------------------------- Rivales
function rivalFromForm(f: FormData) {
  const name = str(f, "name").slice(0, 60);
  if (!name) throw new Error("Indica el nombre del rival");
  const color = str(f, "color");
  return {
    name,
    short_name: opt(f, "short_name", 4)?.toUpperCase() ?? null,
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : null,
    home_venue: opt(f, "home_venue", 120),
    home_maps_url: url(f, "home_maps_url"),
    notes: opt(f, "notes", 1000),
  };
}

const CREST_MIME = ["image/png", "image/jpeg", "image/webp"];
/** El escudo que llega, ya comprobado. Se mira antes de guardar nada: así un escudo malo no deja el rival creado a medias. */
function crestFromForm(f: FormData) {
  const file = f.get("crest");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!CREST_MIME.includes(file.type)) throw new Error("El escudo tiene que ser una imagen PNG, JPG o WebP");
  if (file.size > 1024 * 1024) throw new Error("El escudo pesa demasiado (máximo 1 MB)");
  return file;
}
async function uploadCrest(supabase: Awaited<ReturnType<typeof createClient>>, id: string, f: FormData, file: File) {
  // 4.59.0: se le quita el fondo (salvo que se pida dejarlo), se recorta y se deja cuadrado en PNG
  const keepBackground = f.get("keep_background") === "on";
  const clean = await prepareCrest(await file.arrayBuffer(), { keepBackground });
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = clean ? crestPath(id, keepBackground) : `${id}/${Date.now()}.${ext}`;
  const { data: old } = await supabase.storage.from("rival-crests").list(id);
  const { error } = await supabase.storage.from("rival-crests").upload(path, clean ?? file, { contentType: clean ? "image/png" : file.type, upsert: true });
  if (error) throw error;
  if (old?.length) await supabase.storage.from("rival-crests").remove(old.map((o) => `${id}/${o.name}`));
  const crest_url = supabase.storage.from("rival-crests").getPublicUrl(path).data.publicUrl;
  const { error: e2 } = await supabase.from("rivals").update({ crest_url }).eq("id", id);
  if (e2) throw e2;
}

export async function saveRival(id: string | null, _: MatchState, f: FormData): Promise<MatchState> {
  const supabase = await createClient();
  let rid = id;
  try {
    const row = rivalFromForm(f);
    const crest = crestFromForm(f);
    if (rid) {
      const { error } = await supabase.from("rivals").update(row).eq("id", rid);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from("rivals").insert(row).select("id").single();
      if (error) throw error;
      rid = data.id as string;
    }
    if (f.get("remove_crest") === "on") {
      const { data: old } = await supabase.storage.from("rival-crests").list(rid);
      if (old?.length) await supabase.storage.from("rival-crests").remove(old.map((o) => `${rid}/${o.name}`));
      must(await supabase.from("rivals").update({ crest_url: null }).eq("id", rid), "No se ha podido quitar el escudo");
    } else if (crest) await uploadCrest(supabase, rid, f, crest);
  } catch (e) {
    // El formulario conserva lo escrito: que no lo vuelva a crear pensando que no se ha guardado nada
    if (rid && !id) {
      refresh();
      return { error: `El rival ya está creado, pero su escudo no se ha podido subir (${errMsg(e)}). Ábrelo en la lista y vuelve a ponérselo.` };
    }
    return { error: errMsg(e) };
  }
  refresh();
  return { ok: id ? "Rival guardado" : "Rival añadido" };
}

export async function deleteRival(id: string): Promise<MatchState> {
  const supabase = await createClient();
  const { error } = await supabase.from("rivals").delete().eq("id", id);
  if (error) return { error: errMsg(error) };
  const { data: old } = await supabase.storage.from("rival-crests").list(id);
  if (old?.length) await supabase.storage.from("rival-crests").remove(old.map((o) => `${id}/${o.name}`));
  refresh();
  return { ok: "Rival eliminado" };
}

// ---------------------------------------------------------------- Liga (futormes)
export type LeagueState = {
  error?: string; ok?: string; teams?: { id: string; name: string }[]; competition?: string;
  /** Lo que se traería de la competición: se enseña antes de guardarla */
  preview?: import("@/lib/liga/league-plan").LeaguePreview & { change: boolean };
  /** Otras competiciones de la liga donde aparece nuestro equipo */
  found?: import("@/lib/liga/league-sync").FoundLeague[];
} | undefined;

type LeagueCfg = { competition: string; team: string; team_name: string | null };

/** Al cambiar de liga solo se conservan los jugadores descartados (o nada, si no hay). */
const ignoredOnly = (summary: Record<string, unknown> | null) =>
  Array.isArray(summary?.ignoredPlayers) && summary.ignoredPlayers.length ? { ignoredPlayers: summary.ignoredPlayers } : null;

/**
 * Guardar la competición va en dos pasos: primero se lee y se enseña lo que se va a traer;
 * al confirmar, se guarda. Cambiar de liga no borra nada de la anterior.
 */
export async function saveLeague(_: LeagueState, f: FormData): Promise<LeagueState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  const { competitionFromUrl, previewLeague } = await import("@/lib/liga/league-sync");
  const competition = competitionFromUrl(str(f, "url"));
  if (!competition) return { error: "Pega la dirección de la competición en futormes (la que acaba en «?itm=…»)" };
  try {
    const supabase = await createClient();
    const { data: cfg } = await supabase.from("league_sync").select("competition, team, team_name, last_summary").eq("id", 1)
      .maybeSingle<LeagueCfg & { last_summary: Record<string, unknown> | null }>();
    const change = !!cfg && cfg.competition !== competition;
    const prevSummary = cfg?.last_summary ?? null;
    // Nuestro equipo: el elegido a mano, el que ya teníamos si es la misma competición o, si no, por su nombre
    const r = await previewLeague(competition, { id: str(f, "team") || (cfg && !change ? cfg.team : null), name: cfg?.team_name });
    if ("teams" in r) return { error: "No encuentro a Rayo Vallecañas en esa competición: elige nuestro equipo.", teams: r.teams, competition };
    const pv = r.preview;
    if (!pv.matches) return { error: "Ese equipo no tiene partidos en la competición.", teams: undefined, competition };
    if (str(f, "confirm") !== competition) return { preview: { ...pv, change }, competition };

    const row = { competition, team: pv.team, competition_name: pv.name?.slice(0, 160) ?? null, team_name: pv.teamName.slice(0, 120) || null };
    const { error } = await supabase.from("league_sync").upsert({
      id: 1, provider: "futormes", ...row, updated_by: s.user.id,
      // Liga nueva: el resumen y los avisos de la anterior ya no valen
      // (4.30.3: menos los jugadores que se descartaron en «Nuevos en la liga», que siguen sin ser de los nuestros)
      ...(change ? { last_synced_at: null, last_summary: ignoredOnly(prevSummary) } : {}),
    });
    if (error) throw error;
    const { error: e2 } = await supabase.from("league_competitions").upsert({ competition, name: row.competition_name, team: row.team, team_name: row.team_name });
    if (e2) throw e2;
    // 4.28.0 · La liga que se deja queda como terminada si no le queda nada por jugar (antes solo se
    // marcaba al sincronizar pasados 5 días del último partido, y si se cambiaba antes se quedaba «en juego»)
    if (change && cfg) {
      const { nothingPending } = await import("@/lib/liga/league-plan");
      const { data: old } = await supabase.from("matches").select("status").eq("league_competition", cfg.competition);
      if (old?.length && nothingPending(old)) logDbError(await supabase.from("league_competitions").update({ finished: true }).eq("competition", cfg.competition), "liga (competición terminada)");
    }
    updateTag("league-table");
    revalidatePath("/partidos", "layout");
    return { ok: change ? "Liga cambiada. Pulsa «Sincronizar con la liga» para traer sus partidos. Los de la liga anterior se quedan como están." : "Liga guardada. Ya puedes sincronizar." };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/** Busca a nuestro equipo en las demás competiciones abiertas de futormes (para encontrar la liga nueva). */
export async function findLeagues(): Promise<LeagueState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  try {
    const supabase = await createClient();
    const { data: cfg } = await supabase.from("league_sync").select("competition, team, team_name").eq("id", 1).maybeSingle<LeagueCfg>();
    if (!cfg) return { error: "La primera vez hay que pegar la dirección de la competición. Después la app ya sabe buscar las siguientes." };
    const { discoverLeagues } = await import("@/lib/liga/league-sync");
    const found = await discoverLeagues({ current: cfg.competition, teamName: cfg.team_name });
    if (!found.length) return { ok: "No aparecemos en ninguna otra competición abierta de futormes. Cuando la liga publique la nueva, vuelve a buscar o pega su dirección." };
    return { found };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function runLeagueSync(): Promise<LeagueState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  try {
    const { syncLeague } = await import("@/lib/liga/league-sync");
    const r = await syncLeague({ notifyExcept: s.user.id });
    updateTag("league-table");
    refresh();
    const bits = [
      r.matchesNew && `${r.matchesNew} ${r.matchesNew === 1 ? "partido nuevo" : "partidos nuevos"}`,
      r.matchesUpdated && `${r.matchesUpdated} ${r.matchesUpdated === 1 ? "partido actualizado" : "partidos actualizados"}`,
      r.rivalsNew && `${r.rivalsNew} ${r.rivalsNew === 1 ? "rival nuevo" : "rivales nuevos"}`,
    ].filter(Boolean);
    // Los jugadores que faltan no se añaden solos: se revisan en Plantilla
    const kept = r.kept.length ? ` Se ${r.kept.length === 1 ? "queda vuestro marcador" : "quedan vuestros marcadores"}: ${r.kept.slice(0, 3).join(" · ")}.` : "";
    const review = r.newcomers ? ` ${r.newcomers === 1 ? "Hay 1 jugador nuevo" : `Hay ${r.newcomers} jugadores nuevos`} en la liga: revísalos en Plantilla.` : "";
    revalidatePath("/plantilla", "layout");
    revalidatePath("/partidos/liga");
    if (r.status === "partial") {
      const done = bits.length ? `Guardado: ${bits.join(", ")}.` : "Lo que se ha podido leer está al día.";
      return { error: `Sincronización incompleta. ${done} ${r.issues.length === 1 ? "Incidencia" : `${r.issues.length} incidencias`}: ${r.issues.slice(0, 3).join(" · ")}${r.issues.length > 3 ? " · …" : ""} Queda apuntado en Partidos → Liga.${review}` };
    }
    return { ok: (bits.length ? `¡Listo! ${bits.join(", ")}.` : "Todo al día: no había cambios en la liga.") + kept + review };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
