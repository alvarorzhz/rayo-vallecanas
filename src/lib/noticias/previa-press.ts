import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { askGemini, geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { buildPreviaPressPrompt, parsePress, pressCues, rateOf, readCues, speechScript, splitSentences, wavFile, type PressCues } from "@/lib/noticias/president";
import { fetchMatchSheet } from "@/lib/noticias/news-queries";
import { fetchDatoDonRayo } from "@/lib/partidos/match-queries";
import { getStandings } from "@/lib/liga/league-table";
import { rivalRow, stakes } from "@/lib/liga/standings";
import { todayMadrid } from "@/lib/partidos/matches";

/**
 * 4.37.0 · Don Rayo calienta el partido: la víspera y el día del partido, una rueda de prensa con voz en la
 * previa de Inicio. La escribe la IA (solo apodos y datos reales) y la pone en voz una sola vez por partido.
 *
 * Sin tablas nuevas ni cambios en la base de datos: lo que dice (texto y subtítulos) va como metadatos del propio
 * archivo de voz, en el almacén de Don Rayo (news-press/previa/<partido>/voz.wav). Para que dos no la creen a la
 * vez, el primero deja un «turno» de 3 horas: si falla (las voces gratis son pocas al día), se reintenta en el
 * turno siguiente.
 */

const BUCKET = "news-press";
const SLOT_MS = 3 * 3600_000;
const dir = (matchId: string) => `previa/${matchId}`;

export type PreviaPress = { text: string; audioUrl: string; cues: PressCues };

const voice = (matchId: string) => `${dir(matchId)}/voz.wav`;
/** Un WAV vacío (solo la cabecera): el almacén de Don Rayo solo admite audio. */
const EMPTY_WAV = () => new Blob([wavFile(new Uint8Array(0), 24000) as BlobPart], { type: "audio/wav" });

/** Lo que ha dicho Don Rayo para este partido, o null si aún no ha hablado. */
export async function readPreviaPress(matchId: string): Promise<PreviaPress | null> {
  if (!/^[0-9a-f-]{36}$/i.test(matchId)) return null;
  const store = createAdminClient().storage.from(BUCKET);
  const { data, error } = await store.info(voice(matchId));
  const meta = data?.metadata as { text?: unknown; cues?: unknown } | undefined;
  if (error || typeof meta?.text !== "string" || typeof meta.cues !== "string") return null;
  try {
    const cues = readCues(JSON.parse(meta.cues), splitSentences(meta.text).length);
    return cues ? { text: meta.text, audioUrl: store.getPublicUrl(voice(matchId)).data.publicUrl, cues } : null;
  } catch {
    return null;
  }
}

/** Crea la rueda de prensa de la previa si aún no la hay (o le falta la voz). Sin clave de Gemini no hace nada. */
export async function ensurePreviaPress(matchId: string): Promise<"ok" | "busy" | "skip" | "error"> {
  if (!geminiConfigured() || !/^[0-9a-f-]{36}$/i.test(matchId)) return "skip";
  if (await readPreviaPress(matchId)) return "ok";

  const admin = createAdminClient();
  const store = admin.storage.from(BUCKET);
  // El turno: si otro ya lo está haciendo (o falló hace poco), no se repite
  const slot = Math.floor(Date.now() / SLOT_MS);
  const { error: busy } = await store.upload(`${dir(matchId)}/turno-${slot}.wav`, EMPTY_WAV(), { contentType: "audio/wav", upsert: false });
  if (busy) return "busy";

  const db = admin as unknown as Parameters<typeof fetchMatchSheet>[0];
  const sheet = await fetchMatchSheet(db, matchId);
  if (!sheet || sheet.facts.played || sheet.m.status !== "scheduled") return "skip";

  const { m, facts } = sheet;
  // La última vez contra este rival y qué nos jugamos (lo mismo que enseña la previa)
  const [{ data: last }, st, absurdo] = await Promise.all([
    admin.from("matches").select("goals_for, goals_against").eq("rival_id", m.rival_id).eq("status", "played").neq("id", m.id)
      .not("goals_for", "is", null).order("match_date", { ascending: false }).limit(1).returns<{ goals_for: number; goals_against: number }[]>(),
    m.competition === "league" ? getStandings(db).catch(() => null) : Promise.resolve(null),
    // 4.38.0 · El dato del Departamento de Estadística Absurda (el mismo de la previa, si sale)
    fetchDatoDonRayo(db, m, "previa"),
  ]);
  const l = last?.[0];
  const lastVsRival = l ? `${l.goals_for > l.goals_against ? "ganamos" : l.goals_for < l.goals_against ? "perdimos" : "empatamos"} ${l.goals_for}-${l.goals_against}` : null;
  const stake = st ? stakes(st.table.rows, st.us, rivalRow(st.table.rows, m.rival), m.rival.name) : null;
  const when = m.match_date === todayMadrid() ? "hoy" : "mañana";
  const r = await askGemini(buildPreviaPressPrompt(facts, { lastVsRival, stake, when, absurdo }), { maxTokens: 1024 });
  const text = r.text ? parsePress(r.text) : null;
  if (!text) return "error";

  const v = await speakWithGemini(speechScript(text, "previa"));
  if (!v.pcm) return "error";
  const rate = rateOf(v.mime);
  const samples = new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2));
  const cues = pressCues(samples, rate, text);
  if (cues.duration < 3) return "error";
  const { error } = await store.upload(voice(matchId), new Blob([wavFile(v.pcm, rate) as BlobPart], { type: "audio/wav" }), {
    contentType: "audio/wav", cacheControl: "31536000", upsert: true,
    metadata: { text, cues: JSON.stringify(cues) },
  });
  return error ? "error" : "ok";
}
