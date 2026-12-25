import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { askGemini, geminiConfigured, speakWithGemini } from "@/lib/noticias/gemini";
import { buildBirthdayPrompt, parsePress, pressCues, rateOf, speechScript } from "@/lib/noticias/president";
import { saveVoice } from "@/lib/noticias/voice-store";
import { informeCumple } from "@/lib/fiestas/absurdo-cumple";
import { fetchCumpleGames } from "@/lib/fiestas/cumple-queries";
import { madridDay } from "@/lib/comun/dates";
import { fetchPlayerFacts } from "@/lib/noticias/news-queries";
import { logDbError } from "@/lib/comun/db-result";

/** Si otro lo está creando, se espera este rato antes de volver a intentarlo. */
const BUSY_MS = 30 * 60_000;
/** Si falló (sin voz o sin texto), no se reintenta hasta pasado este rato: las voces gratis son pocas al día. */
const RETRY_MS = 3 * 3600_000;

type DB = Parameters<typeof fetchPlayerFacts>[0];
type Row = { text: string | null; audio_url: string | null; tried_at: string };

/**
 * 4.35.0 · La felicitación de Don Rayo para quien cumple años: la escribe la IA (solo apodo y cifras de la
 * temporada) y la pone en voz una sola vez por jugador y año. La lanza la tarea de cada mañana y, por si
 * falló, Inicio por detrás. Sin clave de Gemini no hace nada (la tarjeta sale sin Don Rayo).
 */
export async function ensureBirthdayGreeting(playerId: string, year: number): Promise<"ok" | "busy" | "skip" | "error"> {
  if (!geminiConfigured()) return "skip";
  const admin = createAdminClient();
  const { data: row } = await admin.from("birthday_greetings").select("text, audio_url, tried_at").eq("player_id", playerId).eq("year", year).maybeSingle<Row>();
  if (row?.audio_url) return "ok";
  const age = row ? Date.now() - Date.parse(row.tried_at) : Infinity;
  if (row && age < (row.text ? RETRY_MS : BUSY_MS)) return "busy";

  // Se aparta (si dos lo intentan a la vez, solo sigue uno)
  const now = new Date().toISOString();
  if (row) {
    const { data } = await admin.from("birthday_greetings").update({ tried_at: now }).eq("player_id", playerId).eq("year", year).eq("tried_at", row.tried_at).select("player_id");
    if (!data?.length) return "busy";
  } else {
    const { error } = await admin.from("birthday_greetings").insert({ player_id: playerId, year, tried_at: now });
    if (error) return "busy";
  }

  let text = row?.text ?? null;
  if (!text) {
    const facts = await fetchPlayerFacts(admin as unknown as DB, playerId);
    if (!facts) return "error";
    const r = await askGemini(buildBirthdayPrompt(facts, { absurdo: await absurdo(admin as unknown as DB, playerId, facts, year) }), { maxTokens: 1024 });
    text = r.text ? parsePress(r.text) : null;
    if (!text) return "error";
    logDbError(await admin.from("birthday_greetings").update({ text }).eq("player_id", playerId).eq("year", year), "felicitación (texto)");
  }

  const v = await speakWithGemini(speechScript(text, "birthday"), { budgetMs: 100_000 });
  if (!v.pcm) return "error";
  const rate = rateOf(v.mime);
  const samples = new Int16Array(v.pcm.buffer, v.pcm.byteOffset, Math.floor(v.pcm.byteLength / 2));
  const cues = pressCues(samples, rate, text);
  if (cues.duration < 2) return "error";
  const saved = await saveVoice(`cumple/${playerId}/${year}-${Date.now()}`, v.pcm, rate);
  if (!saved) return "error";
  logDbError(await admin.from("birthday_greetings").update({ audio_url: saved.url, cues }).eq("player_id", playerId).eq("year", year), "felicitación (voz)");
  return "ok";
}

/** 5.36.0 · Un dato absurdo distinto de los de su tarjeta. Si falla, Don Rayo felicita sin él. */
async function absurdo(db: DB, playerId: string, p: { name: string; number: number | null }, year: number): Promise<string | null> {
  try {
    const { apps, team } = await fetchCumpleGames(db, [playerId]);
    // Se le felicita el mismo día: hoy es su cumple
    const [, month, day] = madridDay(new Date()).split("-").map(Number);
    return team && informeCumple({ playerId, name: p.name, month, day, year, number: p.number, apps: apps.get(playerId) ?? [], team }).donRayo;
  } catch {
    return null;
  }
}
