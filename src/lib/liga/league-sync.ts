import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanStoredCrests, crestPath, prepareCrest } from "@/lib/liga/crest-image";
import { sendPush } from "@/lib/push/push";
import { CLUB_NAME, CLUB_SHORT, hhmm, longDay } from "@/lib/partidos/matches";
import { seasonOf } from "@/lib/comun/season";
import {
  inspectCalendar, inspectPlayer, inspectSheet, inspectTable, inspectTeam, parseCompetitionMenu, parseCompetitionName, parseSheet, prettyTeam,
  type LeaguePlayer, type LeagueRow, type SheetRow,
} from "@/lib/liga/league-parse";
import {
  NoRetry, findOurTeam, inBatches, leagueFinished, mergeLeagueStats, mergeMatch, previewOf, suspiciousRead, withRetry,
  type LeaguePreview, type LeagueStats, type SeenMatch,
} from "@/lib/liga/league-plan";
import { madridDay } from "@/lib/comun/dates";
import { resultNotice } from "@/lib/liga/result-watch";
import { alertLeagueProblem, recordLeagueFailure, type LeagueStatus } from "@/lib/liga/league-alerts";
import { matchPlayer, mergeNewcomers, newcomersText, storedNewcomers, type Newcomer } from "@/lib/liga/newcomers";
import { logDbError } from "@/lib/comun/db-result";
import { dayMoved, MOVED_PATCH } from "@/lib/partidos/moved";
import { askAgain, resetReplies } from "@/lib/convocatorias/callup-moved";

// Los lectores de páginas viven en league-parse.ts (sin dependencias, con pruebas propias)
export { competitionFromUrl } from "@/lib/liga/league-parse";
export type { SheetRow } from "@/lib/liga/league-parse";

const finance_season = (date: string) => seasonOf(new Date(`${date}T12:00:00Z`));

/**
 * Sincronización con la web de la liga (futormes.com, gestionada con ServerSports).
 * Se leen las páginas públicas de la competición: equipos, escudos, calendario,
 * campos y resultados. Solo se tocan los partidos de nuestro equipo.
 *
 * Si algo no se puede leer (la liga ha cambiado su web, falla una ficha…), la
 * sincronización sigue con lo que sí ha leído, apunta cada incidencia y avisa a
 * quienes gestionan los partidos (ver league-alerts.ts).
 */

const BASE = "https://www.futormes.com/mod/soccer";
const UA = "Mozilla/5.0 (compatible; RayoVallecanasApp/3.0; +https://rayo-vallecanas.vercel.app)";

export type LeagueData = { competitionName: string | null; teams: { id: string; name: string }[]; rows: LeagueRow[]; issues: string[] };

/** La web guarda la competición elegida en la sesión: primero se abre su portada y luego el resto con la misma cookie. */
export async function openSession(competition: string) {
  const jar = new Map<string, string>();
  // La web de la liga se cae o tarda a ratos: cada página se intenta hasta tres veces
  const get = (path: string) => withRetry(async () => {
    let res: Response;
    try {
      res = await fetch(`${BASE}/${path}`, {
        headers: { "User-Agent": UA, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
        redirect: "follow",
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
    } catch (e) {
      throw new Error(e instanceof Error && e.name === "TimeoutError" ? "La web de la liga tarda demasiado en contestar" : "No se ha podido conectar con la web de la liga");
    }
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    // Un 404 o un 403 no se arreglan repitiendo; un 500 o un 503, a veces sí
    if (!res.ok) throw new (res.status >= 500 ? Error : NoRetry)(`La web de la liga no responde (${res.status})`);
    return res.text();
  });
  const situation = await get(`situation.aspx?itm=${competition}`);
  return { get, situation };
}

export async function fetchLeague(competition: string, sess?: Awaited<ReturnType<typeof openSession>>): Promise<LeagueData> {
  const { get, situation } = sess ?? (await openSession(competition));
  const calendar = await get("calendar.aspx");
  const cal = inspectCalendar(calendar);
  const rows = cal.items;
  if (!rows.length) throw new Error(cal.issues[0] ?? "No se ha encontrado el calendario. Revisa la dirección de la competición.");
  const teams = new Map<string, string>();
  for (const r of rows) {
    teams.set(r.homeId, r.homeName);
    teams.set(r.awayId, r.awayName);
  }
  const comp = parseCompetitionName(situation);
  const issues = [...cal.issues];
  if (!comp) issues.push("Portada: no aparece el nombre de la competición.");
  return { competitionName: comp, teams: [...teams].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es")), rows, issues };
}

/** Escudo grande y, si no hay, el pequeño. */
const crestUrls = (teamId: string) => ["shields_g", "shields_p"].map((d) => `https://www.futormes.com/storage/soccer/${d}/${teamId}.png`);

// ---------------------------------------------------------------- Plantilla

/** Lee las fichas de la plantilla en futormes de cinco en cinco. Una ficha que no se lee no tumba el resto. */
async function readPlayers(get: (p: string) => Promise<string>, ids: string[], issues: string[]) {
  const list: LeaguePlayer[] = [];
  const unread: string[] = [];
  const failed: string[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    const batch = await Promise.all(ids.slice(i, i + 5).map(async (id) => {
      try {
        const r = inspectPlayer(id, await get(`player.aspx?itm=${id}`));
        if (r.issues.length) unread.push(...r.issues);
        return r.player;
      } catch {
        failed.push(id);
        return null;
      }
    }));
    list.push(...batch.filter((p): p is LeaguePlayer => !!p));
  }
  if (failed.length) issues.push(`Plantilla: ${failed.length} de ${ids.length} fichas de jugador no se han podido descargar.`);
  for (const msg of new Set(unread)) issues.push(`${msg} (${unread.filter((m) => m === msg).length} de ${ids.length})`);
  return list;
}

/**
 * Actualiza a los jugadores de la plantilla que ya están en la app (lo que falte de su ficha y las
 * estadísticas de la liga). Los que faltan en la plantilla de la temporada no se añaden solos
 * desde la 4.17.0: se devuelven para que un gestor los revise en Plantilla.
 */
async function syncSquad(admin: ReturnType<typeof createAdminClient>, get: (p: string) => Promise<string>, team: string, season: string, competition: string, issues: string[]) {
  const roster = inspectTeam(await get(`team.aspx?itm=${team}`));
  issues.push(...roster.issues);
  const list = await readPlayers(get, roster.items, issues);
  const [{ data: players }, { data: members }] = await Promise.all([
    admin.from("players").select("id, first_name, last_name, nickname, foot, height_cm, ext_id"),
    admin.from("squad_members").select("id, player_id, number, status, league_stats_by").eq("season", season),
  ]);
  const memberOf = new Map((members ?? []).map((m) => [m.player_id as string, m]));
  const numberOf = new Map((members ?? []).map((m) => [m.player_id as string, m.number as number | null]));
  const missing: (LeaguePlayer & { playerId: string | null })[] = [];
  let playersUpdated = 0;
  for (const lp of list) {
    const ext = `futormes:${lp.extId}`;
    const p = matchPlayer(players ?? [], numberOf, lp);
    const m = p ? memberOf.get(p.id) : undefined;
    if (!p || !m) {
      missing.push({ ...lp, playerId: p?.id ?? null });
      continue;
    }
    // Solo se rellena lo que falta: lo editado en la app manda
    const patch: Record<string, unknown> = {};
    // En cada competición la liga puede dar otro número al mismo jugador: manda el de la actual
    if (p.ext_id !== ext) patch.ext_id = ext;
    if (!p.foot && lp.foot) patch.foot = lp.foot;
    if (!p.height_cm && lp.height) patch.height_cm = lp.height;
    if (!p.nickname && lp.nickname) patch.nickname = lp.nickname;
    if (Object.keys(patch).length) { logDbError(await admin.from("players").update(patch).eq("id", p.id), "liga (datos del jugador)"); playersUpdated++; }
    if (lp.birth) logDbError(await admin.from("player_private").update({ birth_date: lp.birth }).eq("player_id", p.id).is("birth_date", null), "liga (fecha de nacimiento)");
    // Las fotos de la liga no se traen: son diminutas (71×85) y en el cromo se ven pixeladas.
    // Los totales de la liga van aparte: la app suma previas + actas y, de cada dato, lo que la liga tenga de más.
    // Se guardan por competición y league_stats lleva la suma de la temporada: empezar otra liga no borra la anterior.
    const merged = mergeLeagueStats(m.league_stats_by as Record<string, LeagueStats> | null | undefined, competition, leagueStatsOf(lp));
    logDbError(await admin.from("squad_members").update({ league_stats: merged.total, league_stats_by: merged.by }).eq("id", m.id), "liga (estadísticas del jugador)");
  }
  return { missing, playersUpdated, players: list.length };
}

/** Estadísticas de la liga de un jugador tal y como se guardan por competición. */
export const leagueStatsOf = (lp: LeaguePlayer): LeagueStats => ({ apps: lp.apps, goals: lp.goals, conceded: lp.line === "POR" ? lp.conceded : 0, yellows: lp.yellows, reds: lp.reds });

/** Quien recibe el aviso de jugadores nuevos: quien puede fichar en Plantilla. */
async function squadManagers(except?: string) {
  const { data } = await createAdminClient().rpc("users_with_perm", { p_module: "squad", p_action: "create" });
  return ((data ?? []) as string[]).filter((id) => id !== except);
}

/**
 * Rehace la lista de jugadores nuevos con los que faltan ahora y avisa de los que no estaban.
 * Devuelve la lista para guardarla en league_sync.last_summary (quien llama la guarda).
 */
async function reviewNewcomers(summary: Record<string, unknown> | null, missing: (LeaguePlayer & { playerId: string | null })[], except?: string) {
  const { newcomers: prev, ignored } = storedNewcomers(summary);
  const { list, fresh } = mergeNewcomers({ missing, prev, ignored, now: new Date().toISOString() });
  let sent = 0;
  if (fresh.length) {
    try {
      sent = await sendPush(await squadManagers(except), { ...newcomersText(fresh), url: "/plantilla#nuevos-liga", tag: "liga-fichajes" });
    } catch (e) {
      console.error("No se ha podido avisar de los jugadores nuevos:", e instanceof Error ? e.message : e);
    }
  }
  return { list, fresh: fresh.length, sent };
}

/**
 * Comprobación diaria (v4.17.0): lee la plantilla del Rayo en futormes y apunta a quien falta en
 * la de la temporada en la app. Solo baja las fichas de los jugadores que no reconoce por su enlace
 * con la liga. No añade a nadie ni toca partidos.
 */
export async function checkNewcomers() {
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("league_sync").select("competition, team").eq("id", 1).maybeSingle();
  if (!cfg) return { status: "sin-liga" as const };
  const { get } = await openSession(cfg.competition);
  const roster = inspectTeam(await get(`team.aspx?itm=${cfg.team}`));
  if (!roster.items.length) throw new Error(roster.issues[0] ?? "La plantilla de la liga sale vacía");
  const season = seasonOf();
  const [{ data: players }, { data: members }] = await Promise.all([
    admin.from("players").select("id, first_name, last_name, ext_id"),
    admin.from("squad_members").select("player_id, number").eq("season", season),
  ]);
  const inSquad = new Set((members ?? []).map((m) => m.player_id as string));
  const numberOf = new Map((members ?? []).map((m) => [m.player_id as string, m.number as number | null]));
  const known = new Set((players ?? []).filter((p) => p.ext_id && inSquad.has(p.id)).map((p) => (p.ext_id as string).replace("futormes:", "")));
  const issues: string[] = [];
  const unknown = await readPlayers(get, roster.items.filter((id) => !known.has(id)), issues);
  const missing = unknown.flatMap((lp) => {
    const p = matchPlayer(players ?? [], numberOf, lp);
    return p && inSquad.has(p.id) ? [] : [{ ...lp, playerId: p?.id ?? null }];
  });
  // Si alguna ficha no se ha podido leer, no se sabe si falta alguien: se conservan los que ya estaban
  const { data: row } = await admin.from("league_sync").select("last_summary").eq("id", 1).maybeSingle();
  const summary = (row?.last_summary ?? {}) as Record<string, unknown>;
  const r = await reviewNewcomers(summary, missing);
  const list = issues.length ? [...r.list, ...storedNewcomers(summary).newcomers.filter((o) => !r.list.some((n) => n.extId === o.extId))] : r.list;
  logDbError(await admin.from("league_sync").update({ last_summary: { ...summary, newcomers: list, newcomersCheckedAt: new Date().toISOString() } }).eq("id", 1), "liga (nuevos)");
  return { status: "ok" as const, players: roster.items.length, read: unknown.length, pending: list.length, fresh: r.fresh, sent: r.sent, issues };
}

export type SyncSummary = {
  /** Jugadores de la liga que faltan en la plantilla de la temporada (se revisan en Plantilla) */
  newcomers: number; players: number; squadError?: string; rivalsNew: number; matchesNew: number; matchesUpdated: number; results: number;
  competition: string | null; at: string;
  /** Partidos nuestros leídos y cuántos están jugados */
  matches: number; played: number;
  /** No nos queda nada por jugar en esta competición: toca buscar la siguiente */
  finished: boolean;
  /** ok: todo leído · partial: guardado lo que se pudo leer, con incidencias · failed: no se guardó nada */
  status: LeagueStatus;
  issues: string[];
  /** 5.3.1 · Partidos en los que la liga da otro marcador y se queda el nuestro */
  kept: string[];
};

/**
 * Trae los partidos de nuestro equipo y los guarda. Los cambios que haga un gestor
 * a mano (observaciones, enlace de mapa, marcador, fecha, hora, campo o estado) no se pisan, salvo que la liga
 * publique después una fecha, un campo o un estado nuevos (ver mergeMatch en league-plan.ts).
 * Si falla o queda a medias, se avisa a los gestores (menos a quien la lanzó, que lo ve en pantalla).
 */
export async function syncLeague(opts: { notifyExcept?: string } = {}): Promise<SyncSummary> {
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("league_sync").select("*").eq("id", 1).maybeSingle();
  if (!cfg) throw new Error("Primero configura la liga");
  try {
    const summary = await runSync(admin, cfg, opts);
    if (summary.status !== "ok") await alertLeagueProblem({ status: summary.status, issues: summary.issues, source: "sync", except: opts.notifyExcept });
    return summary;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await recordLeagueFailure(msg);
    await alertLeagueProblem({ status: "failed", issues: [msg], source: "sync", except: opts.notifyExcept });
    throw e;
  }
}

type Cfg = { competition: string; team: string; team_name: string | null; competition_name: string | null; last_summary: Record<string, unknown> | null };

async function runSync(admin: ReturnType<typeof createAdminClient>, cfg: Cfg, opts: { notifyExcept?: string }): Promise<SyncSummary> {
  const sess = await openSession(cfg.competition);
  const league = await fetchLeague(cfg.competition, sess);
  const issues = [...league.issues];
  const ours = league.rows.filter((r) => r.homeId === cfg.team || r.awayId === cfg.team);
  if (!ours.length) throw new Error("No aparece nuestro equipo en esa competición");

  // ---- Freno de seguridad: si la web enseña bastantes menos partidos que los que ya teníamos, no se toca nada
  const { count: stored } = await admin.from("matches").select("id", { count: "exact", head: true }).eq("league_competition", cfg.competition);
  const brake = suspiciousRead({ stored: stored ?? 0, read: ours.length });
  if (brake) throw new Error(brake);

  // ---- Rivales: todos los equipos de la liga menos el nuestro
  const { data: existing } = await admin.from("rivals").select("id, name, ext_id, crest_url");
  const byExt = new Map((existing ?? []).filter((r) => r.ext_id).map((r) => [r.ext_id as string, r]));
  const byName = new Map((existing ?? []).map((r) => [r.name.trim().toLowerCase(), r]));
  const rivalId = new Map<string, string>();
  let rivalsNew = 0;
  for (const t of league.teams) {
    if (t.id === cfg.team) continue;
    const ext = `futormes:${t.id}`;
    const name = prettyTeam(t.name).slice(0, 60);
    let r = byExt.get(ext) ?? byName.get(name.toLowerCase()) ?? byName.get(t.name.toLowerCase());
    // El mismo rival puede tener otro número en la competición nueva: manda el de la actual (así cuadra con la clasificación)
    if (r && r.ext_id !== ext) logDbError(await admin.from("rivals").update({ ext_id: ext }).eq("id", r.id), "liga (rival)");
    if (!r) {
      const { data, error } = await admin.from("rivals").insert({ name, ext_id: ext }).select("id, name, ext_id, crest_url").single();
      if (error) throw error;
      r = data;
      rivalsNew++;
    }
    rivalId.set(t.id, r!.id);
    // Escudo: se copia a nuestro almacenamiento la primera vez
    if (!r!.crest_url) {
      try {
        for (const u of crestUrls(t.id)) {
          const img = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
          if (!img.ok || !img.headers.get("content-type")?.startsWith("image/png")) continue;
          const buf = await img.arrayBuffer();
          if (buf.byteLength >= 1024 * 1024) continue;
          // 4.59.0: sin el cuadrado de fondo, recortado y del mismo tamaño que los demás
          const clean = await prepareCrest(buf);
          const path = clean ? crestPath(r!.id) : `${r!.id}/${Date.now()}.png`;
          const up = await admin.storage.from("rival-crests").upload(path, clean ?? buf, { contentType: "image/png", upsert: true });
          if (!up.error) {
            const url = admin.storage.from("rival-crests").getPublicUrl(path).data.publicUrl;
            logDbError(await admin.from("rivals").update({ crest_url: url }).eq("id", r!.id), "liga (escudo del rival)");
          }
          break;
        }
      } catch {
        /* sin escudo: se pinta el genérico */
      }
    }
  }

  // ---- Escudos guardados antes de la 4.59.0 (o subidos a mano sin limpiar): se limpian ahora
  try {
    await cleanStoredCrests(admin);
  } catch {
    /* se intenta en la próxima sincronización */
  }

  // ---- Partidos
  const { data: current } = await admin.from("matches").select("id, ext_id, match_date, kickoff, status, goals_for, goals_against, venue, is_home, round, rival_id, report_saved_at, callup_published_at")
    .in("ext_id", ours.map((r) => `futormes:${r.extId}`));
  const prev = new Map((current ?? []).map((m) => [m.ext_id as string, m]));
  const firstImport = !current?.length;
  let matchesNew = 0, matchesUpdated = 0, results = 0;
  const pushes: { title: string; body: string; id: string; moved?: string }[] = [];
  // 5.3.1 · Lo que dijo la liga la última vez, para distinguir una novedad suya de una corrección nuestra
  const before = (cfg.last_summary?.seen ?? {}) as Record<string, SeenMatch>;
  const seen: Record<string, SeenMatch> = {};
  const kept: string[] = [];
  const mismatches: { id: string; body: string }[] = [];
  // 4.66.0 · Partidos que acaban de recibir resultado y aún no tienen acta: a los gestores, «Acta lista»
  const actaReady: { id: string; score: string }[] = [];

  for (const r of ours) {
    const home = r.homeId === cfg.team;
    const oppId = home ? r.awayId : r.homeId;
    const oppName = prettyTeam(home ? r.awayName : r.homeName);
    const base = {
      match_date: r.date,
      kickoff: r.time,
      competition: "league" as const,
      league_competition: cfg.competition,
      round: r.round.slice(0, 40),
      rival_id: rivalId.get(oppId)!,
      is_home: home,
      venue: r.venue?.slice(0, 120) ?? null,
    };
    const score = r.status === "played" ? { goals_for: home ? r.goalsHome : r.goalsAway, goals_against: home ? r.goalsAway : r.goalsHome } : null;
    const ext = `futormes:${r.extId}`;
    const old = prev.get(ext);
    const now: SeenMatch = { date: r.date, time: r.time, venue: base.venue, home, round: base.round, status: r.status, gf: score?.goals_for ?? null, ga: score?.goals_against ?? null };
    seen[r.extId] = now;
    const vs = home ? `${CLUB_NAME} vs ${oppName}` : `${oppName} vs ${CLUB_NAME}`;
    if (!old) {
      const mapsQ = [r.venue, r.address].filter(Boolean).join(", ");
      const { error } = await admin.from("matches").insert({
        ...base, ext_id: ext,
        maps_url: mapsQ ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQ)}` : null,
        status: score ? "played" : r.status,
        ...(score ?? {}),
      });
      if (error) throw error;
      matchesNew++;
      if (score) results++;
      continue;
    }
    const { patch, mismatch } = mergeMatch(old, now, before[r.extId]);
    if (score && old.status === "played" && (old.goals_for !== score.goals_for || old.goals_against !== score.goals_against) && patch.goals_for === undefined) {
      const mine = home ? `${old.goals_for}-${old.goals_against}` : `${old.goals_against}-${old.goals_for}`;
      const theirs = home ? `${score.goals_for}-${score.goals_against}` : `${score.goals_against}-${score.goals_for}`;
      kept.push(`${vs} (${mine}, la liga dice ${theirs})`);
      if (mismatch) mismatches.push({ id: old.id, body: `${vs}: tenéis ${mine} y la liga dice ${theirs}. Se queda el vuestro; si está mal, corrígelo en el partido.` });
    }
    if (!old.report_saved_at && old.rival_id !== base.rival_id) patch.rival_id = base.rival_id;
    if (!Object.keys(patch).length) continue;
    const next = { match_date: String(patch.match_date ?? old.match_date), status: String(patch.status ?? old.status) };
    const moved = dayMoved(old, next, madridDay());
    const { error } = await admin.from("matches").update({ ...patch, competition: base.competition, league_competition: base.league_competition, ...(moved ? MOVED_PATCH : {}) }).eq("id", old.id);
    if (error) throw error;
    if (moved) await resetReplies(admin, old.id);
    matchesUpdated++;
    if (patch.status === "played" && old.status !== "played") {
      results++;
      const [gf, ga] = [score!.goals_for!, score!.goals_against!];
      pushes.push({ id: old.id, ...resultNotice({ gf, ga, home, club: CLUB_NAME, rival: oppName }) });
      if (!old.report_saved_at) actaReady.push({ id: old.id, score: home ? `${CLUB_SHORT} ${gf}-${ga} ${oppName}` : `${oppName} ${ga}-${gf} ${CLUB_SHORT}` });
    } else if (!score && (patch.match_date !== undefined || patch.kickoff !== undefined) && next.match_date >= madridDay()) {
      const at = patch.kickoff !== undefined ? r.time : hhmm(old.kickoff);
      pushes.push({ id: old.id, title: "🔁 Cambio en el partido", body: `${vs} · ahora el ${longDay(next.match_date)}${at ? ` a las ${at}` : ""}`,
        ...(moved && old.callup_published_at && next.status === "scheduled" ? { moved: next.match_date } : {}) });
    }
  }

  // Avisos (nunca en la primera importación, que serían todos a la vez)
  if (!firstImport && pushes.length) {
    const { data: people } = await admin.from("profiles").select("id").eq("active", true);
    const ids = (people ?? []).map((p) => p.id).filter((id) => id !== opts.notifyExcept);
    for (const p of pushes.slice(0, 5)) {
      // 5.3.1 · Otro día: a los convocados se les vuelve a preguntar; al resto, el aviso de siempre
      const asked = p.moved ? await askAgain(admin, { id: p.id, match_date: p.moved }, p.body, opts.notifyExcept) : [];
      await sendPush(ids.filter((id) => !asked.includes(id)), { title: p.title, body: p.body, url: `/partidos/${p.id}`, tag: `partido-${p.id}`, renotify: true });
    }
    // 4.66.0 · Quien lleva los partidos recibe, en lugar del aviso del resultado (misma etiqueta: lo sustituye),
    // el del acta express, que ya llega preparada con la convocatoria, el directo y la liga
    if (actaReady.length) {
      const { data: managers } = await admin.rpc("users_with_perm", { p_module: "matches", p_action: "update" });
      const to = ((managers ?? []) as string[]).filter((id) => ids.includes(id));
      for (const a of actaReady.slice(0, 3)) {
        await sendPush(to, { title: "📋 Acta express · 1 minuto", body: `${a.score}. El acta está casi hecha: revísala y guárdala para abrir el MVP.`, url: `/partidos/${a.id}/acta-express`, tag: `partido-${a.id}` });
      }
    }
  }

  if (mismatches.length) {
    const { data: managers } = await admin.rpc("users_with_perm", { p_module: "matches", p_action: "update" });
    const to = ((managers ?? []) as string[]).filter((id) => id !== opts.notifyExcept);
    for (const x of mismatches.slice(0, 3)) await sendPush(to, { title: "⚖️ La liga da otro marcador", body: x.body, url: `/partidos/${x.id}`, tag: `marcador-${x.id}` });
  }

  // ---- Plantilla de la temporada (si falla, el calendario ya está guardado)
  let squad = { newcomers: 0, players: 0 } as { newcomers: number; players: number; squadError?: string };
  let newcomers: Newcomer[] | null = null;
  try {
    const season = finance_season(ours[0].date);
    const r = await syncSquad(admin, sess.get, cfg.team, season, cfg.competition, issues);
    newcomers = (await reviewNewcomers(cfg.last_summary, r.missing, opts.notifyExcept)).list;
    squad = { newcomers: newcomers.length, players: r.players };
  } catch (e) {
    squad.squadError = e instanceof Error ? e.message : String(e);
    issues.push(`Plantilla: no se ha podido leer (${squad.squadError}).`);
  }

  // ---- Clasificación: no se guarda, pero se comprueba que se sigue leyendo bien
  try {
    issues.push(...inspectTable(await sess.get("table.aspx")).issues);
  } catch (e) {
    issues.push(`Clasificación: no se ha podido descargar (${e instanceof Error ? e.message : String(e)}).`);
  }

  const finished = leagueFinished(league.rows, cfg.team, madridDay());
  const summary: SyncSummary = {
    ...squad, rivalsNew, matchesNew, matchesUpdated, results, competition: league.competitionName, at: new Date().toISOString(),
    matches: ours.length, played: ours.filter((r) => r.status === "played").length, finished,
    status: issues.length ? "partial" : "ok", issues, kept,
  };
  // 5.7.2 · Si un día falta un partido en el calendario de la liga, se recuerda lo último que dijo de él (al cambiar de liga se vacía)
  // Se conservan la última revisión semanal, el último aviso enviado y la liga siguiente ya encontrada
  // y la lista de jugadores nuevos por revisar (si esta vez no se ha podido leer la plantilla, se queda la anterior)
  // 5.29.0 · Se vuelve a leer justo antes de guardar: la revisión de los lunes corre a la misma hora y puede haber apuntado algo
  const { data: fresh } = await admin.from("league_sync").select("last_summary").eq("id", 1).maybeSingle();
  const latest = (fresh?.last_summary ?? cfg.last_summary ?? {}) as Record<string, unknown>;
  const keep = Object.fromEntries(Object.entries(latest).filter(([k]) => ["health", "alert", "next", "newcomers", "ignoredPlayers"].includes(k)));
  const name = league.competitionName?.slice(0, 160) ?? cfg.competition_name;
  const teamName = league.teams.find((t) => t.id === cfg.team)?.name.slice(0, 120) ?? cfg.team_name;
  logDbError(await admin.from("league_sync").update({ last_synced_at: summary.at, last_summary: { ...keep, ...summary, seen: { ...before, ...seen }, ...(newcomers ? { newcomers } : {}) }, competition_name: name, team_name: teamName }).eq("id", 1), "liga (resumen)");
  // Histórico: esta competición queda apuntada con su temporada
  const hist = await admin.from("league_competitions").upsert({
    competition: cfg.competition, name, team: cfg.team, team_name: teamName, season: finance_season(ours[0].date), finished, last_synced_at: summary.at,
  });
  logDbError(hist, "liga (histórico de competiciones)");
  return summary;
}

// ---------------------------------------------------------------------
// Revisión semanal (solo lectura): ¿se sigue entendiendo la web de la liga?
// ---------------------------------------------------------------------
export type HealthReport = { status: LeagueStatus; issues: string[]; at: string; checked: string[]; finished?: boolean };

/**
 * Abre las mismas páginas que la sincronización (portada, calendario, clasificación,
 * plantilla, una ficha de jugador y la ficha de nuestro último partido) y comprueba que
 * se leen. No guarda partidos ni jugadores: de eso se encargan la sincronización de cada mañana y el botón.
 */
export async function checkLeagueHealth(competition: string, team: string): Promise<HealthReport> {
  const issues: string[] = [];
  const checked: string[] = [];
  const at = new Date().toISOString();
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      checked.push(name);
    } catch (e) {
      issues.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  let sess: Awaited<ReturnType<typeof openSession>>;
  try {
    sess = await openSession(competition);
  } catch (e) {
    return { status: "failed", issues: [`Portada: ${e instanceof Error ? e.message : String(e)}`], at, checked };
  }
  let rows: LeagueRow[] = [];
  await step("Calendario", async () => {
    const league = await fetchLeague(competition, sess);
    rows = league.rows;
    issues.push(...league.issues);
    if (!rows.some((r) => r.homeId === team || r.awayId === team)) issues.push("Calendario: no aparece nuestro equipo.");
  });
  await step("Clasificación", async () => {
    const t = inspectTable(await sess.get("table.aspx"));
    issues.push(...t.issues);
    if (t.items.length && !t.items.some((r) => r.teamId === team)) issues.push("Clasificación: no aparece nuestro equipo.");
  });
  await step("Plantilla", async () => {
    const roster = inspectTeam(await sess.get(`team.aspx?itm=${team}`));
    issues.push(...roster.issues);
    if (roster.items[0]) issues.push(...inspectPlayer(roster.items[0], await sess.get(`player.aspx?itm=${roster.items[0]}`)).issues);
  });
  const last = rows.filter((r) => r.status === "played" && (r.homeId === team || r.awayId === team)).at(-1);
  if (last) {
    await step("Ficha del partido", async () => {
      const sheet = inspectSheet(await sess.get(`match.aspx?itm=${last.extId}`), last.homeId === team ? "L" : "V");
      issues.push(...sheet.issues);
    });
  }
  const status: LeagueStatus = !checked.length ? "failed" : issues.length ? "partial" : "ok";
  return { status, issues, at, checked, ...(rows.length ? { finished: leagueFinished(rows, team, madridDay()) } : {}) };
}

// ---------------------------------------------------------------------
// Ficha de un partido (match.aspx): quién jugó, goles, encajados y tarjetas
// ---------------------------------------------------------------------
/** Ficha de uno de nuestros partidos en la web de la liga. */
export async function fetchSheet(competition: string, matchExt: string, home: boolean): Promise<SheetRow[]> {
  if (!/^\d{1,9}$/.test(matchExt)) throw new Error("Partido de la liga no válido");
  const { get } = await openSession(competition);
  const html = await get(`match.aspx?itm=${matchExt}`);
  return parseSheet(html, home ? "L" : "V");
}

// ---------------------------------------------------------------------
// Cambio de liga: vista previa y búsqueda de la competición siguiente
// ---------------------------------------------------------------------

/**
 * Lee una competición sin guardar nada y dice qué se traería de ella. Si nuestro equipo
 * no se encuentra solo, devuelve la lista de equipos para elegirlo.
 */
export async function previewLeague(
  competition: string, hint: { id?: string | null; name?: string | null } = {},
): Promise<{ preview: LeaguePreview } | { teams: { id: string; name: string }[] }> {
  const league = await fetchLeague(competition);
  const team = findOurTeam(league.teams, hint);
  if (!team) return { teams: league.teams };
  return { preview: previewOf(league, competition, team, madridDay()) };
}

export type FoundLeague = { competition: string; name: string; matches: number; played: number; from: string | null; finished: boolean };

/**
 * Busca a nuestro equipo en el resto de competiciones que la liga tiene abiertas
 * (las del menú de su web). Sirve para encontrar la liga nueva cuando acaba la actual.
 * Cada competición se abre en su propia sesión; las que fallan se saltan.
 */
export async function discoverLeagues(p: { current: string; teamName?: string | null; skip?: string[] }): Promise<FoundLeague[]> {
  const { situation } = await openSession(p.current);
  const skip = new Set([p.current, ...(p.skip ?? [])]);
  const candidates = parseCompetitionMenu(situation).filter((c) => !skip.has(c.id)).slice(0, 40);
  const today = madridDay();
  const found = await inBatches(candidates, 5, async (c): Promise<FoundLeague | null> => {
    try {
      const league = await fetchLeague(c.id);
      const team = findOurTeam(league.teams, { name: p.teamName });
      if (!team) return null;
      const pv = previewOf(league, c.id, team, today);
      return { competition: c.id, name: pv.name ?? c.label, matches: pv.matches, played: pv.played, from: pv.from, finished: pv.finished };
    } catch {
      return null;
    }
  });
  // Primero las que están en juego o por empezar, y de esas la más reciente
  return found.filter((f): f is FoundLeague => !!f)
    .sort((a, b) => Number(a.finished) - Number(b.finished) || (b.from ?? "").localeCompare(a.from ?? ""));
}
