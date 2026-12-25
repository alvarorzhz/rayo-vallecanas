import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { must } from "@/lib/comun/db-result";
import { kickoffDate, todayMadrid, type Match } from "./matches";
import { addDays } from "./matchday";
import { SALAMANCA, type MatchWeather, type OpenMeteo } from "./weather";
import { matchAt, pickPlayed, previaWeatherLine, weatherStats, type PlayedWeather } from "./weather-history";

type DB = Awaited<ReturnType<typeof createClient>>;
type Pending = Pick<Match, "id" | "match_date"> & { kickoff: string };

/** La API de previsión guarda los últimos tres meses; lo anterior (desde 2022) está en la histórica. */
const RECENT_DAYS = 80;
const OLDEST = "2022-01-01";
/** Días que se piden de una vez, y peticiones como mucho en cada pasada (lo que falte, en la siguiente). */
const SPAN_DAYS = 60;
const MAX_CALLS = 4;

async function fetchPast(from: string, to: string, recent: boolean): Promise<OpenMeteo> {
  const q = new URLSearchParams({
    latitude: String(SALAMANCA.lat), longitude: String(SALAMANCA.lon),
    hourly: "temperature_2m,precipitation,weather_code,wind_speed_10m,is_day",
    timezone: "Europe/Madrid", start_date: from, end_date: to,
  });
  const res = await fetch(`https://${recent ? "api" : "historical-forecast-api"}.open-meteo.com/v1/forecast?${q}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Open-Meteo ha respondido ${res.status}`);
  return (await res.json()) as OpenMeteo;
}

/**
 * 5.35.0 · Guarda el tiempo que hizo en los partidos jugados que aún no lo tienen (o cuya hora se ha corregido).
 * La lanza la tarea «Liga al día y resultados». La primera vez rellena también los partidos anteriores.
 * Sin hora del partido no se guarda nada: no sabríamos qué tiempo hizo. Nunca lanza: devuelve cuántos ha guardado.
 */
export async function saveMatchWeather(): Promise<number> {
  try {
    const admin = createAdminClient();
    const [m, w] = await Promise.all([
      admin.from("matches").select("id, match_date, kickoff").eq("status", "played").not("kickoff", "is", null)
        .gte("match_date", OLDEST).order("match_date").returns<Pending[]>(),
      admin.from("match_weather").select("match_id, match_at").returns<Pick<PlayedWeather, "match_id" | "match_at">[]>(),
    ]);
    const saved = new Map((must(w, "leer el tiempo guardado").data ?? []).map((x) => [x.match_id, x.match_at.slice(0, 16)]));
    let todo = (must(m, "leer los partidos jugados").data ?? [])
      // Hasta dos horas después del pitido, lo que hay es previsión: se espera a que sea lo que hizo de verdad
      .filter((x) => saved.get(x.id) !== matchAt(x.match_date, x.kickoff) && kickoffDate(x).getTime() + 2 * 3600_000 < Date.now());
    const today = todayMadrid();
    const edge = addDays(today, -RECENT_DAYS);
    let done = 0;
    for (let call = 0; todo.length && call < MAX_CALLS; call++) {
      const first = todo[0].match_date;
      const recent = first >= edge;
      const limit = addDays(first, SPAN_DAYS);
      const batch = todo.filter((x) => x.match_date <= limit && (x.match_date >= edge) === recent);
      todo = todo.filter((x) => !batch.includes(x));
      // Un día más: un partido de última hora acaba pasada la medianoche
      // Si falla un tramo, los demás siguen (los partidos antiguos no pueden dejar sin tiempo al de ayer)
      const data = await fetchPast(first, addDays(batch.at(-1)!.match_date, 1), recent)
        .catch((e) => (console.error("Open-Meteo no ha dado el tiempo de los partidos:", e instanceof Error ? e.message : e), null));
      if (!data) continue;
      const rows = batch.flatMap((x) => {
        const p = pickPlayed(data, x.match_date, x.kickoff);
        return p ? [{ match_id: x.id, ...p, saved_at: new Date().toISOString() }] : [];
      });
      if (!rows.length) continue;
      must(await admin.from("match_weather").upsert(rows), "guardar el tiempo de los partidos");
      done += rows.length;
    }
    return done;
  } catch (e) {
    console.error("No se ha podido guardar el tiempo de los partidos:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/** El tiempo guardado de los partidos (o de uno). Si falla, vacío: es un adorno. */
export async function fetchPlayedWeather(supabase: DB, matchId?: string): Promise<PlayedWeather[]> {
  const q = supabase.from("match_weather").select("match_id, match_at, temp, rain_mm, wind, code, night");
  const { data } = await (matchId ? q.eq("match_id", matchId) : q).returns<PlayedWeather[]>();
  return data ?? [];
}

/** La previa: cómo se nos ha dado hasta ahora el tiempo que va a hacer (solo partidos oficiales). */
export async function fetchPreviaWeatherLine(supabase: DB, w: MatchWeather): Promise<string | null> {
  const [weather, { data }] = await Promise.all([
    fetchPlayedWeather(supabase),
    supabase.from("matches").select("id, status, goals_for, goals_against").eq("status", "played").neq("competition", "friendly")
      .returns<Pick<Match, "id" | "status" | "goals_for" | "goals_against">[]>(),
  ]);
  return previaWeatherLine(w, weatherStats(data ?? [], weather));
}
