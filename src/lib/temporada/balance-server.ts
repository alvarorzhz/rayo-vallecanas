import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { askGemini, geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { parsePress, pressCues, rateOf, readCues, speechScript, splitSentences, wavFile, type PressCues } from "@/lib/noticias/president";
import { findVoice, saveVoice } from "@/lib/noticias/voice-store";
import { getCompetitionStandings } from "@/lib/liga/league-table";
import { longDay, todayMadrid } from "@/lib/partidos/matches";
import { seasonOf } from "@/lib/comun/season";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { shirtName } from "@/lib/plantilla/squad";
import { competitionShort, fetchSummaryData } from "@/lib/temporada/season-summary-queries";
import {
  BALANCE_MAX, balanceStage, buildBalancePrompt, fallbackBalance, highlightsOf, reportCard, saysGrade,
  type BalanceFacts, type BalanceStage, type LeagueGame,
} from "@/lib/temporada/balance";

/**
 * 5.12.0 · «Don Rayo hace balance». Como la previa (previa-press.ts), sin tablas nuevas: lo que dice y sus tiempos van
 * con el propio archivo de voz, en news-press/balance/<clave>/voz.mp3. La clave cambia al jugarse otro partido o al
 * corregir un resultado, así que la nota definitiva se graba sola al acabar la liga.
 */

type DB = Awaited<ReturnType<typeof createClient>>;
const BUCKET = "news-press";
/** Si falla, no se reintenta hasta el turno siguiente: las voces gratis son pocas al día. */
const SLOT_MS = 3 * 3600_000;
const voice = (st: BalanceStage) => `balance/${st.key}/voz`;

export type BalanceHome = BalanceStage & { league: string; next: string | null };
/** `facts`: el boletín del que habla, congelado al grabarlo, para que lo que se oye y lo que se ve digan siempre lo mismo. */
export type BalancePress = { text: string; ai: boolean; audioUrl: string; cues: PressCues; facts: BalanceFacts };

type Row = { league_competition: string; season: string; match_date: string; status: string; goals_for: number | null; goals_against: number | null; rival: { name: string } };

/** ¿Toca hacer balance hoy? Una consulta; null si no toca. */
export async function fetchBalanceHome(supabase: DB): Promise<BalanceHome | null> {
  const { data } = await supabase.from("matches").select("league_competition, season, match_date, status, goals_for, goals_against, rival:rivals!inner(name)")
    .eq("season", seasonOf()).eq("competition", "league").not("league_competition", "is", null).order("match_date").returns<Row[]>();
  const rows = data ?? [];
  const st = balanceStage(rows.map((r): LeagueGame => ({ competition: r.league_competition, season: r.season, date: r.match_date, status: r.status, gf: r.goals_for, ga: r.goals_against })), todayMadrid());
  if (!st) return null;
  const { data: c } = await supabase.from("league_competitions").select("name").eq("competition", st.competition).maybeSingle<{ name: string | null }>();
  const next = st.left ? rows.find((r) => r.league_competition === st.competition && r.status !== "played" && r.status !== "cancelled") : null;
  return { ...st, league: competitionShort(c?.name), next: next ? `contra ${next.rival.name}, el ${longDay(next.match_date).replace(",", "")}` : null };
}

/**
 * El boletín y lo más destacado, con la clave de servicio: un jugador no puede leer las convocatorias de los demás y le
 * saldría otra nota. De aquí solo salen totales del equipo. Llamar después de comprobar el permiso de Partidos.
 */
export async function fetchBalanceFacts(b: BalanceHome, waitMs = 2500): Promise<BalanceFacts | null> {
  const supabase = createAdminClient() as unknown as DB;
  const [d, roster, st] = await Promise.all([
    fetchSummaryData(supabase, { kind: "competition", competition: b.competition, name: b.league, season: b.season, finished: b.final }),
    fetchRoster(supabase, b.season),
    getCompetitionStandings(supabase, b.competition, waitMs).catch(() => null),
  ]);
  const rows = st?.table.rows ?? [];
  const us = rows.find((r) => r.teamId === st?.us);
  const games = rows.reduce((n, r) => n + r.played, 0);
  const report = reportCard(d, us && games ? { pos: us.pos, total: rows.length, avgGoals: rows.reduce((n, r) => n + r.gf, 0) / games } : null);
  if (!report) return null;
  const names = new Map(roster.map((r) => [r.player_id, shirtName(r.player)]));
  const sum = (f: (m: (typeof d.matches)[number]) => number) => d.matches.reduce((n, m) => n + f(m), 0);
  return {
    league: b.league, played: d.matches.length,
    W: sum((m) => Number(m.goals_for! > m.goals_against!)), D: sum((m) => Number(m.goals_for === m.goals_against)), L: sum((m) => Number(m.goals_for! < m.goals_against!)),
    gf: sum((m) => m.goals_for ?? 0), ga: sum((m) => m.goals_against ?? 0),
    pos: us ? { pos: us.pos, total: rows.length } : null,
    report, highlights: highlightsOf(d, (id) => names.get(id) ?? "un excompañero"), next: b.next, left: b.left,
  };
}

/** Lo que ha dicho Don Rayo, o null si aún no ha hablado. */
export async function readBalancePress(b: BalanceStage): Promise<BalancePress | null> {
  const found = await findVoice(voice(b));
  const meta = found?.metadata as { text?: unknown; cues?: unknown; ai?: unknown; at?: unknown; facts?: unknown } | undefined;
  if (!found || typeof meta?.text !== "string" || typeof meta.cues !== "string" || typeof meta.facts !== "string") return null;
  try {
    const cues = readCues(JSON.parse(meta.cues), splitSentences(meta.text).length);
    // Con «Otra versión» el archivo se llama igual: la marca evita que el móvil ponga la voz vieja
    return cues ? { text: meta.text, ai: meta.ai !== "no", audioUrl: `${found.url}?v=${encodeURIComponent(String(meta.at ?? ""))}`, cues, facts: JSON.parse(meta.facts) as BalanceFacts } : null;
  } catch {
    return null;
  }
}

export type BalanceResult = { ok: true } | { ok: false; why: "busy" | "skip" | "error"; error?: string };

/** Escribe y graba el balance. Lanza error solo si falla la base de datos. */
async function record(b: BalanceHome): Promise<BalanceResult> {
  const facts = await fetchBalanceFacts(b, 20_000);
  if (!facts) return { ok: false, why: "skip" };
  // Sin la clasificación saldrían otras notas y se quedarían grabadas: mejor en el turno siguiente
  if (!facts.pos) return { ok: false, why: "error", error: "La web de la liga no responde. Prueba en un rato." };
  const prompt = buildBalancePrompt(facts);
  let text: string | null = null;
  // Si se inventa la nota, se le pide otra vez; a la segunda, lo escrito a mano
  for (let i = 0; i < 2 && !text; i++) {
    const r = await askGemini(prompt, { maxTokens: 2048 });
    if (!r.text) return { ok: false, why: "error", error: r.error };
    const t = parsePress(r.text, BALANCE_MAX);
    if (t && saysGrade(t, facts.report)) text = t;
  }
  const ai = !!text;
  text ??= fallbackBalance(facts);

  const v = await speakWithGemini(speechScript(text, "balance"), { budgetMs: 120_000 });
  if (!v.pcm) return { ok: false, why: "error", error: v.error };
  const rate = rateOf(v.mime);
  const cues = pressCues(new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2)), rate, text);
  if (cues.duration < 5) return { ok: false, why: "error", error: "La grabación ha salido mal." };
  const said = text;
  const saved = await saveVoice(voice(b), v.pcm, rate, { upsert: true, metadata: () => ({ text: said, cues: JSON.stringify(cues), facts: JSON.stringify(facts), ai: ai ? "si" : "no", at: String(Date.now()) }) });
  if (!saved) return { ok: false, why: "error", error: "No se ha podido guardar la voz." };
  // Si esta vez no se ha podido comprimir, fuera el MP3 de la versión anterior (es el que se busca primero)
  if (saved.path.endsWith(".wav")) await createAdminClient().storage.from(BUCKET).remove([`${voice(b)}.mp3`]);
  return { ok: true };
}

/** Lo graba si aún no lo está: una sola vez para todo el equipo. Se llama por detrás; nunca lanza error. */
export async function ensureBalance(b: BalanceHome): Promise<BalanceResult> {
  if (!geminiConfigured()) return { ok: false, why: "skip" };
  try {
    if (await readBalancePress(b)) return { ok: true };
    // El turno: si otro ya lo está haciendo (o falló hace poco), no se repite
    const slot = `balance/${b.key}/turno-${Math.floor(Date.now() / SLOT_MS)}.wav`;
    const { error } = await createAdminClient().storage.from(BUCKET)
      .upload(slot, new Blob([wavFile(new Uint8Array(0), 24000) as BlobPart], { type: "audio/wav" }), { contentType: "audio/wav", upsert: false });
    if (error) return { ok: false, why: "busy" };
    const r = await record(b);
    if (!r.ok) console.error(`[balance] ${b.key}: ${r.why} ${r.error ?? ""}`);
    return r;
  } catch (e) {
    console.error("[balance]", e instanceof Error ? e.message : e);
    return { ok: false, why: "error" };
  }
}

/** «Otra versión» (solo superadministradores): graba encima de la que haya. */
export async function redoBalance(b: BalanceHome): Promise<BalanceResult> {
  if (!geminiConfigured()) return { ok: false, why: "skip", error: "Falta la clave de Gemini en Vercel (GEMINI_API_KEY)." };
  return record(b);
}
