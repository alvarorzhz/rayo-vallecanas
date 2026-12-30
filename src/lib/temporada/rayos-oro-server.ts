import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { shirtName, type Player, type RosterEntry } from "@/lib/plantilla/squad";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { sendPush } from "@/lib/push/push";
import { logDbError, must } from "@/lib/comun/db-result";
import { madridNow } from "@/lib/comun/dates";
import { askGemini, geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { pressCues, rateOf, readCues, speechScript, splitSentences, type PressCues } from "@/lib/noticias/president";
import { saveVoice } from "@/lib/noticias/voice-store";
import {
  AWARDS, askAgain, buildGalaPrompt, closesText, fallbackLines, galaStage, goalId, joinNames, numberAwards, numberGoals, onHome, parseGalaLines, peopleAwards, reserveGoes, turnoutOf, voiceWanted,
  type AwardKey, type Edition, type GalaLines, type GalaStage, type GoalRow, type NumberAward, type PeopleRow, type Turnout,
} from "@/lib/temporada/rayos-oro";

import { mentionsFor, type Mention, type MentionMatch } from "@/lib/temporada/gala-mentions";

type DB = Awaited<ReturnType<typeof createClient>>;
const URL_VOTE = "/votaciones/rayos-de-oro";
const URL_GALA = `${URL_VOTE}/gala`;

type Flags = { announced: boolean; reminded: boolean; review_asked: boolean; opened: boolean };
export type EditionRow = Edition & Flags;

/** La gala de este año (o la última que hubo). Null si no hay, o si falta el SQL de la 5.4.0. */
export async function fetchEdition(supabase: Pick<DB, "from">, year?: number): Promise<EditionRow | null> {
  let q = supabase.from("gala_editions").select("year, season, closes_at, opens_at, announced, reminded, review_asked, opened");
  if (year) q = q.eq("year", year);
  const { data, error } = await q.order("year", { ascending: false }).limit(1).maybeSingle<EditionRow>();
  return error ? null : data;
}

export type MyVote = { award: AwardKey; player_id: string; match_id: string | null; nth: number | null; reason: string | null };
export async function fetchMyVotes(supabase: DB, year: number, userId: string): Promise<MyVote[]> {
  const { data } = await supabase.from("gala_votes").select("award, player_id, match_id, nth, reason").eq("year", year).eq("user_id", userId).returns<MyVote[]>();
  return data ?? [];
}

export async function fetchVoters(supabase: DB, year: number): Promise<number> {
  const { data } = await supabase.rpc("gala_voters", { p_year: year });
  return (data as number | null) ?? 0;
}

/** 5.7.0 · Participación. Con la clave de servicio porque cada uno solo lee sus votos: se pide quién, nunca a quién ni la frase. */
export async function fetchTurnout(year: number): Promise<Turnout | null> {
  const admin = createAdminClient();
  const [people, votes] = await Promise.all([
    admin.from("profiles").select("id, full_name").eq("active", true),
    admin.from("gala_votes").select("user_id").eq("year", year).limit(5000),
  ]);
  if (logDbError(people, "gala: usuarios") || logDbError(votes, "gala: participación")) return null;
  return turnoutOf(people.data ?? [], (votes.data ?? []) as { user_id: string }[]);
}

export type GalaHome = { edition: EditionRow; stage: GalaStage; mine: number; voters: number };
/** La tarjeta de Inicio: desde que se puede votar hasta una semana después de la gala. */
export async function fetchGalaHome(supabase: DB, userId: string): Promise<GalaHome | null> {
  const edition = await fetchEdition(supabase);
  if (!edition || !onHome(edition)) return null;
  const stage = galaStage(edition);
  if (stage !== "voting") return { edition, stage, mine: 0, voters: 0 };
  const [mine, voters] = await Promise.all([fetchMyVotes(supabase, edition.year, userId), fetchVoters(supabase, edition.year)]);
  return { edition, stage, mine: mine.length, voters };
}

// ───────────────────────── Candidatos ─────────────────────────

export type GoalOption = { id: string; match: string; player: string; nth: number; name: string; photo: string | null; mine: boolean; order: number; rival: string; score: string; date: string; assist: string | null };

type MatchLite = { id: string; match_date: string; goals_for: number | null; goals_against: number | null; rival: { name: string; short_name: string | null } };
const people = async (supabase: Pick<DB, "from">, ids: string[]) => {
  const out = new Map<string, Player>();
  if (!ids.length) return out;
  const { data } = await supabase.from("players").select("id, first_name, last_name, nickname, photo_url, user_id").in("id", ids);
  for (const p of (data ?? []) as Player[]) out.set(p.id, p);
  return out;
};

/** Los goles del Rayo en las actas de ese año (o solo los de unos partidos), del más reciente al más antiguo. */
export async function fetchGoals(supabase: Pick<DB, "from">, year: number, userId: string | null, only?: string[]): Promise<GoalOption[]> {
  let q = supabase.from("matches").select("id, match_date, goals_for, goals_against, rival:rivals!inner(name, short_name)")
    .eq("status", "played").gte("match_date", `${year}-01-01`).lte("match_date", `${year}-12-31`);
  if (only) q = q.in("id", only);
  const { data } = await q.order("match_date", { ascending: false });
  const ms = (data ?? []) as unknown as MatchLite[];
  if (!ms.length) return [];
  const { data: rows } = await supabase.from("match_goals").select("match_id, scorer_id, assist_id, own_goal, sort").in("match_id", ms.map((m) => m.id)).returns<GoalRow[]>();
  const goals = numberGoals(rows ?? []);
  const names = await people(supabase, [...new Set(goals.flatMap((g) => [g.player, g.assist]).filter(Boolean) as string[])]);
  const pos = new Map(ms.map((m, i) => [m.id, i]));
  const byId = new Map(ms.map((m) => [m.id, m]));
  return goals.sort((a, b) => pos.get(a.match)! - pos.get(b.match)! || a.order - b.order).flatMap((g) => {
    const p = names.get(g.player), m = byId.get(g.match)!;
    if (!p) return [];
    return [{
      id: goalId(g), match: g.match, player: g.player, nth: g.nth, name: shirtName(p), photo: p.photo_url ?? null, mine: !!userId && p.user_id === userId,
      order: g.order, rival: m.rival.name, score: `${m.goals_for ?? 0}-${m.goals_against ?? 0}`, date: m.match_date,
      assist: g.assist && names.get(g.assist) ? shirtName(names.get(g.assist)!) : null,
    }];
  });
}

// ───────────────────────── La gala ─────────────────────────

type ResultRow = { award: AwardKey; player_id: string; match_id: string | null; nth: number | null; winner: boolean; reason: string | null };
type ScriptRow = { year: number; lines: Partial<GalaLines> & { mentions?: Mention[]; reserve?: boolean }; numbers: NumberAward[]; welcome_url: string | null; welcome_cues: unknown; closing_url: string | null; closing_cues: unknown; tried_at: string };

export type Speech = { text: string; audioUrl: string | null; cues: PressCues | null };
export type Nominee = { key: string; name: string; photo: string | null; number: number | null; entry: RosterEntry | null; winner: boolean; me: boolean; detail: string | null; reason: string | null };
export type GalaAward = { key: AwardKey; label: string; emoji: string; before: string; after: string; nominees: Nominee[] };
export type MentionCard = Omit<Mention, "player"> & { key: string; name: string; photo: string | null; number: number | null; me: boolean };
export type GalaShowData = {
  year: number; welcome: Speech; closing: Speech; awards: GalaAward[]; numbers: { label: string; emoji: string; names: string; value: string; app: boolean }[];
  /** 5.8.0 · Quien no se lleva premio, con su mención de oro. */
  mentions: MentionCard[];
};

/** Los partidos con acta de la temporada (sin amistosos), para sacar el mérito de cada uno. */
export async function fetchMentionMatches(supabase: Pick<DB, "from">, season: string): Promise<MentionMatch[]> {
  const res = await supabase.from("matches")
    .select("id, goals_for, goals_against, rival:rivals!inner(name), match_appearances(player_id, goalkeeper), match_goals(scorer_id, own_goal), match_callups(player_id, reply)")
    .eq("season", season).eq("status", "played").neq("competition", "friendly").order("match_date");
  if (logDbError(res, "gala (menciones)")) return [];
  type Row = { id: string; goals_for: number | null; goals_against: number | null; rival: { name: string };
    match_appearances: { player_id: string; goalkeeper: boolean }[]; match_goals: { scorer_id: string | null; own_goal: boolean }[]; match_callups: { player_id: string; reply: string }[] };
  return (res.data as unknown as Row[]).filter((m) => m.match_appearances.length).map((m) => ({
    id: m.id, gf: m.goals_for ?? 0, ga: m.goals_against ?? 0, rival: m.rival.name,
    players: m.match_appearances.map((a) => a.player_id), keepers: m.match_appearances.filter((a) => a.goalkeeper).map((a) => a.player_id),
    scorers: m.match_goals.flatMap((g) => (g.scorer_id && !g.own_goal ? [g.scorer_id] : [])),
    asked: m.match_callups.map((c) => c.player_id), replied: m.match_callups.filter((c) => c.reply !== "pending").map((c) => c.player_id),
  }));
}
const mentionPlayers = (roster: RosterEntry[]) => roster.filter((r) => r.status !== "left").map((r) => ({ ...r, id: r.player_id }));
/** Los que no han ganado ni un premio votado ni uno de las cifras. */
async function readMentions(supabase: Pick<DB, "from">, e: Edition, roster: RosterEntry[], rows: ResultRow[], numbers: NumberAward[]): Promise<Mention[]> {
  const winners = [...rows.filter((r) => r.winner).map((r) => r.player_id), ...numbers.flatMap((n) => n.players)];
  return mentionsFor(mentionPlayers(roster), winners, await fetchMentionMatches(supabase, e.season));
}
const mentionCard = (m: Mention, r: RosterEntry | undefined, userId: string): MentionCard[] => (r ? [{
  key: m.player, emoji: m.emoji, label: m.label, fact: m.fact, line: m.line,
  name: shirtName(r.player), photo: r.player.photo_url ?? null, number: r.number, me: !!r.player.user_id && r.player.user_id === userId,
}] : []);

/** Los premios de las cifras: los del campo (Plantilla) y los de la app. */
async function readNumbers(supabase: Pick<DB, "rpc">, year: number, roster: RosterEntry[]): Promise<NumberAward[]> {
  const { data, error } = await supabase.rpc("gala_people", { p_year: year });
  logDbError({ error }, "gala (premios de la app)");
  return [...numberAwards(roster), ...peopleAwards((data ?? []) as PeopleRow[])];
}
const numberNames = (n: NumberAward, nameOf: (id: string) => string) => joinNames([...n.players.map(nameOf), ...(n.others ?? [])]);

/** Finalistas con nombre, foto y cromo; las filas, en el orden de la base de datos (no dice quién va primero). */
async function readResults(supabase: Pick<DB, "from" | "rpc">, e: Edition) {
  const res = must(await supabase.rpc("gala_results", { p_year: e.year }), "leer los premios de la gala");
  const rows = (res.data ?? []) as ResultRow[];
  const matches = [...new Set(rows.map((r) => r.match_id).filter(Boolean) as string[])];
  const [roster, players, goals] = await Promise.all([
    fetchRoster(supabase as DB, e.season),
    people(supabase, [...new Set(rows.map((r) => r.player_id))]),
    matches.length ? fetchGoals(supabase, e.year, null, matches) : Promise.resolve([] as GoalOption[]),
  ]);
  return { rows, roster, players, goals: new Map(goals.map((g) => [g.id, g])) };
}
/** Los ganadores de cada premio (dos golazos empatados del mismo jugador cuentan como uno al nombrarle). */
function winnersOf(rows: ResultRow[], nameOf: (id: string) => string): Partial<Record<AwardKey, string[]>> {
  const ids: Partial<Record<AwardKey, Set<string>>> = {};
  for (const r of rows) if (r.winner) (ids[r.award] ??= new Set()).add(r.player_id);
  return Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, [...v].map(nameOf)]));
}
const goalText = (g: GoalOption | undefined) => (g ? `Contra ${g.rival} (${g.score})${g.assist ? `, a pase de ${g.assist}` : ""}` : null);

/** Todo lo de la gala. Antes de abrirse, la base de datos no da nada. */
export async function fetchGalaShow(supabase: DB, e: Edition, userId: string): Promise<GalaShowData> {
  const [{ rows, roster, players, goals }, { data: script }] = await Promise.all([
    readResults(supabase, e),
    supabase.from("gala_scripts").select("*").eq("year", e.year).maybeSingle<ScriptRow>(),
  ]);
  const byPlayer = new Map(roster.map((r) => [r.player_id, r]));
  const nameOf = (id: string) => { const p = byPlayer.get(id)?.player ?? players.get(id); return p ? shirtName(p) : "Un excompañero"; };
  const winners = winnersOf(rows, nameOf);
  // Lo que falte en el guion (o si no se pudo preparar) sale de las frases de reserva
  const fb = fallbackLines(e.year, winners);
  const lines: GalaLines = { welcome: script?.lines?.welcome ?? fb.welcome, closing: script?.lines?.closing ?? fb.closing, winners: { ...fb.winners, ...script?.lines?.winners } };
  const numbers = script?.numbers?.length ? script.numbers : await readNumbers(supabase, e.year, roster);
  const mentions = script?.lines?.mentions ?? await readMentions(supabase, e, roster, rows, numbers);
  const speech = (text: string, url: string | null | undefined, cues: unknown): Speech => {
    const c = url ? readCues(cues, splitSentences(text).length) : null;
    return { text, audioUrl: c ? url! : null, cues: c };
  };
  return {
    year: e.year,
    welcome: speech(lines.welcome, script?.welcome_url, script?.welcome_cues),
    closing: speech(lines.closing, script?.closing_url, script?.closing_cues),
    awards: AWARDS.flatMap((a) => {
      const mine = rows.filter((r) => r.award === a.key);
      if (!mine.length) return [];
      return [{
        key: a.key, label: a.label, emoji: a.emoji, before: a.before, after: lines.winners[a.key] ?? "",
        nominees: mine.map((r) => {
          const entry = byPlayer.get(r.player_id) ?? null;
          const p = entry?.player ?? players.get(r.player_id);
          return {
            key: r.match_id ? goalId({ match: r.match_id, player: r.player_id, nth: r.nth! }) : r.player_id,
            name: nameOf(r.player_id), photo: p?.photo_url ?? null, number: entry?.number ?? null, entry, winner: r.winner, me: !!p?.user_id && p.user_id === userId,
            detail: r.match_id ? goalText(goals.get(goalId({ match: r.match_id, player: r.player_id, nth: r.nth! }))) : null, reason: r.reason,
          };
        }),
      }];
    }),
    mentions: mentions.flatMap((m) => mentionCard(m, byPlayer.get(m.player), userId)),
    numbers: numbers.map((n) => ({ label: n.label, emoji: n.emoji, value: n.value, app: !!n.app, names: numberNames(n, nameOf) })),
  };
}

/** Las frases para revisar (solo el superadministrador): sin autor ni a quién votó. */
export type ReasonRow = { id: string; award: AwardKey; reason: string; hidden: boolean };
export async function fetchReasons(supabase: DB, year: number): Promise<ReasonRow[]> {
  const { data } = await supabase.rpc("gala_reasons", { p_year: year });
  return (data as ReasonRow[] | null) ?? [];
}

// ───────────────────────── Don Rayo ─────────────────────────

/** Pone en voz un texto y lo guarda. Null si no se ha podido (la gala usa entonces la voz del móvil). */
async function record(year: number, part: "welcome" | "closing", text: string, budgetMs: number) {
  const v = await speakWithGemini(speechScript(text, "gala"), { budgetMs });
  if (!v.pcm) return null;
  const rate = rateOf(v.mime);
  const cues = pressCues(new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2)), rate, text);
  if (cues.duration < 2) return null;
  // Nombre imposible de adivinar: el discurso no se puede escuchar antes de la gala
  const saved = await saveVoice(`gala/${year}-${part}-${crypto.randomUUID()}`, v.pcm, rate);
  return saved && { [`${part}_url`]: saved.url, [`${part}_cues`]: cues };
}

/**
 * Prepara la gala con la votación ya cerrada: congela los premios de las cifras, escribe lo que dice Don Rayo y graba
 * la bienvenida y el discurso. Se puede llamar varias veces: solo hace lo que falta. A la IA van apodos y cifras,
 * nunca los votos ni las frases del equipo.
 * 5.46.3 · Si la IA no contesta, el guion se queda con las frases de reserva pero apuntado (`reserve`): se le vuelve a pedir en el
 * siguiente intento y el discurso no se graba hasta cuatro horas antes de la gala.
 */
export async function ensureGalaScript(e: Edition, waitMs = 6 * 60_000): Promise<"ok" | "sin-voz" | "busy"> {
  const admin = createAdminClient();
  const db = admin as unknown as DB;
  // Solo se lee una vez: llamada desde una pantalla, Next repite la respuesta de dos lecturas iguales y la segunda saldría vieja.
  // Por eso, después, la fila es la que devuelve cada escritura.
  let row = (await admin.from("gala_scripts").select("*").eq("year", e.year).maybeSingle<ScriptRow>()).data;
  if (row?.welcome_url && row.closing_url) return "ok";
  // Se aparta: si otra vuelta está en ello, no se graba dos veces
  if (row) {
    if (Date.now() - Date.parse(row.tried_at) < waitMs) return "busy";
    const { data } = await admin.from("gala_scripts").update({ tried_at: new Date().toISOString() }).eq("year", e.year).eq("tried_at", row.tried_at).select("year");
    if (!data?.length) return "busy";
  } else {
    const { data, error } = await admin.from("gala_scripts").insert({ year: e.year }).select("*").single<ScriptRow>();
    if (error) return "busy";
    row = data;
  }
  if (!row?.lines?.closing || askAgain({ reserve: row.lines.reserve, closing_url: row.closing_url }, e)) {
    const { rows, roster, players, goals } = await readResults(db, e);
    const nameOf = (id: string) => { const p = roster.find((r) => r.player_id === id)?.player ?? players.get(id); return p ? shirtName(p) : "un excompañero"; };
    const winners = winnersOf(rows, nameOf);
    const numbers = await readNumbers(db, e.year, roster);
    const fb = fallbackLines(e.year, winners);
    const best = rows.filter((r) => r.winner && r.award === "golazo");
    const g = best.length === 1 ? goals.get(goalId({ match: best[0].match_id!, player: best[0].player_id, nth: best[0].nth! })) : undefined;
    let lines: GalaLines & { reserve?: boolean } = fb;
    // Sin los premiados sin ficha (`others`): de ellos solo se sabe el nombre, y a la IA solo van apodos
    if (geminiConfigured() && Object.keys(winners).length) {
      const r = await askGemini(buildGalaPrompt(e.year, winners, { golazo: g?.assist ? `a pase de ${g.assist}` : null, numbers: numbers.filter((n) => n.players.length).map((n) => `${n.label}: ${joinNames(n.players.map(nameOf))}, ${n.value}`) }), { maxTokens: 3000 });
      lines = (r.text ? parseGalaLines(r.text, fb) : null) ?? { ...fb, reserve: true };
    }
    const mentions = await readMentions(db, e, roster, rows, numbers);
    row = must(await admin.from("gala_scripts").update({ lines: { ...lines, mentions }, numbers }).eq("year", e.year).select("*").single<ScriptRow>(), "guardar el guion de la gala").data;
  }
  if (!row || !geminiConfigured()) return "sin-voz";
  let ok = true;
  for (const part of ["welcome", "closing"] as const) {
    if (row[`${part}_url`]) continue;
    if (part === "closing" && row.lines.reserve && !reserveGoes(e)) { ok = false; continue; }
    const saved = await record(e.year, part, row.lines[part] ?? "", 100_000).catch((err) => { console.error(`[gala] voz «${part}»:`, err instanceof Error ? err.message : err); return null; });
    if (saved) logDbError(await admin.from("gala_scripts").update(saved).eq("year", e.year), "gala (voz)");
    else ok = false;
  }
  return ok ? "ok" : "sin-voz";
}

/**
 * 5.11.0 · La voz se graba una sola vez y es la misma para todos. La pide por detrás la primera persona que abre Inicio (o la
 * gala) con la votación cerrada, sin esperar a la tarea de la mañana; si falla, se reintenta como mucho cada media hora para no
 * gastar el cupo gratis. Nadie espera por ella y nunca lanza error.
 */
export async function galaVoiceTick(e: Edition): Promise<void> {
  if (!voiceWanted(e)) return;
  try { await ensureGalaScript(e, 30 * 60_000); } catch (err) {
    console.error("No se ha podido preparar la voz de la gala:", err instanceof Error ? err.message : err);
  }
}

// ───────────────────────── Avisos ─────────────────────────

/** Marca un aviso como mandado; true solo para quien lo consigue (si dos lo intentan a la vez, sale una vez). */
async function claim(year: number, flag: keyof Flags): Promise<boolean> {
  const { data } = await createAdminClient().from("gala_editions").update({ [flag]: true }).eq("year", year).eq(flag, false).select("year");
  return !!data?.length;
}

/**
 * Los avisos de la gala, cada uno una sola vez. Lo llaman la tarea de cada día y, por detrás, Inicio (así el de «a votar»
 * y el de «empieza la gala» no esperan a la tarea). Nunca lanza error.
 */
export async function galaTick(now = new Date()): Promise<{ sent: string[] }> {
  const sent: string[] = [];
  try {
    const admin = createAdminClient();
    const e = await fetchEdition(admin as unknown as DB);
    if (!e || !onHome(e, now)) return { sent };
    const stage = galaStage(e, now);
    const everyone = async () => ((await admin.from("profiles").select("id").eq("active", true)).data ?? []).map((p) => p.id as string);
    const hour = Number(madridNow(now).slice(11, 13));
    const left = new Date(e.closes_at).getTime() - now.getTime();

    if (stage === "voting" && !e.announced && hour >= 9 && hour < 23 && await claim(e.year, "announced")) {
      sent.push("announced");
      await sendPush(await everyone(), {
        title: `🏆 Rayos de Oro ${e.year}: ¡a votar!`,
        body: "Golazo, fallo del año, rey del tercer tiempo… Vota los siete premios antes del 30 por la noche. El 31, gala con Don Rayo.",
        url: URL_VOTE, tag: `rayos-oro-${e.year}`,
      });
    } else if (stage === "voting" && !e.reminded && left < 40 * 3600_000 && hour >= 9 && hour < 23 && await claim(e.year, "reminded")) {
      const { data: votes } = await admin.from("gala_votes").select("user_id").eq("year", e.year).limit(5000);
      const done = new Map<string, number>();
      for (const v of votes ?? []) done.set(v.user_id as string, (done.get(v.user_id as string) ?? 0) + 1);
      sent.push("reminded");
      await sendPush((await everyone()).filter((u) => (done.get(u) ?? 0) < AWARDS.length), {
        title: "⏳ Te faltan Rayos de Oro por votar",
        body: `La votación se cierra ${closesText(e.closes_at, now)}. Es un minuto y luego no vale quejarse del palmarés.`,
        url: URL_VOTE, tag: `rayos-oro-${e.year}`,
      });
    }
    if (stage === "counting" && !e.review_asked && hour >= 8) {
      const { count } = await admin.from("gala_votes").select("id", { count: "exact", head: true }).eq("year", e.year).not("reason", "is", null).eq("reason_hidden", false);
      if (count && await claim(e.year, "review_asked")) {
        const { data: bosses } = await admin.from("profiles").select("id").eq("active", true).eq("role", "superadmin");
        sent.push("review");
        await sendPush((bosses ?? []).map((p) => p.id as string), {
          title: "🧐 Repasa las frases de la gala",
          body: `La votación está cerrada. Hay ${count} ${count === 1 ? "frase" : "frases"} que pueden salir hoy: quita las que no te gusten antes de que se abra el telón.`,
          url: `${URL_VOTE}#frases`, tag: `rayos-oro-frases-${e.year}`,
        });
      }
    }
    if (stage === "open" && !e.opened && await claim(e.year, "opened")) {
      sent.push("opened");
      await sendPush(await everyone(), {
        title: "🎬 ¡Empieza la gala Rayos de Oro!",
        body: "Don Rayo tiene los sobres: entra y descubre si te llevas algo. 🔊 Con sonido: quita el silencio y sube el volumen.",
        url: URL_GALA, tag: `rayos-oro-${e.year}`,
      });
    }
  } catch (err) {
    console.error("No se ha podido revisar la gala Rayos de Oro:", err instanceof Error ? err.message : err);
  }
  return { sent };
}

/** ¿Hay algún aviso por mandar? Para no molestar a la base de datos desde Inicio cuando no toca. */
export const galaTickDue = (e: EditionRow, stage: GalaStage) => (stage === "voting" ? !e.announced : stage === "open" ? !e.opened : false);
