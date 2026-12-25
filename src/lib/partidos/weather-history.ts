/**
 * 5.35.0 · El tiempo queda en la historia: qué tiempo hizo en cada partido y cómo se nos da con cada uno
 * («Con lluvia no hemos perdido nunca»). Funciones puras, sin internet ni base de datos.
 */
import { COLD, HOT, WINDY, skyOf, weatherLabel, type MatchWeather, type OpenMeteo } from "./weather.ts";
import { record, type Match } from "./matches.ts";

/** Una fila de match_weather. */
export type PlayedWeather = { match_id: string; match_at: string; temp: number; rain_mm: number; wind: number; code: number; night: boolean };

/** "2026-12-13" + "18:30:00" → "2026-12-13T18:30" */
export const matchAt = (date: string, kickoff: string) => `${date}T${kickoff.slice(0, 5)}`;

/**
 * El tiempo que hizo durante el partido. Open-Meteo da en cada hora la lluvia caída en la hora de antes:
 * para un partido de las 18:30 cuentan las cifras de las 19:00 (18-19) y las 20:00 (19-20).
 */
export function pickPlayed(data: OpenMeteo, date: string, kickoff: string): Omit<PlayedWeather, "match_id"> | null {
  const h = data.hourly;
  if (!h) return null;
  const start = h.time.indexOf(`${date}T${kickoff.slice(0, 2)}:00`);
  if (start < 0) return null;
  const late = Number(kickoff.slice(3, 5)) >= 30 ? 1 : 0;
  const i = start + late;
  const temp = h.temperature_2m[i], code = h.weather_code[i], wind = h.wind_speed_10m[i];
  // Si aún no están las horas del partido, otro día se vuelve a pedir
  const mm = [h.precipitation?.[start + 1], h.precipitation?.[start + 2]];
  if (temp == null || code == null || wind == null || mm.some((x) => x == null)) return null;
  return {
    match_at: matchAt(date, kickoff),
    temp: Math.round(temp),
    rain_mm: Math.round((mm[0]! + mm[1]!) * 10) / 10,
    wind: Math.round(wind),
    code,
    night: h.is_day?.[i] === 0,
  };
}

/** Desde cuánta agua decimos que se jugó con lluvia (cuatro gotas no cuentan). */
const WET_MM = 0.3;
const snowy = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const rainy = (code: number) => code >= 51 && !snowy(code);

/** Cielo del partido ya jugado: manda el agua que cayó, no solo el código de la hora del pitido. */
export function playedSky(w: Pick<PlayedWeather, "code" | "rain_mm" | "night">): { icon: string; text: string } {
  if (snowy(w.code) || w.code >= 95) return weatherLabel(w.code);
  if (w.rain_mm >= WET_MM) return rainy(w.code) ? weatherLabel(w.code) : weatherLabel(61);
  const dry = rainy(w.code) ? weatherLabel(3) : weatherLabel(w.code);
  return w.night && w.code <= 2 ? { ...dry, icon: "🌙" } : dry;
}

/** Lo que hizo, con la forma de la previsión: para el cielo de la portada del post partido. */
export function playedAsWeather(w: PlayedWeather): MatchWeather {
  const wet = w.rain_mm >= WET_MM;
  return { hour: w.match_at.slice(0, 16), temp: w.temp, min: null, max: null, rain: wet ? 100 : 0, wind: w.wind, code: wet && w.code < 51 ? 61 : w.code, night: w.night };
}

export type WeatherKind = "nieve" | "lluvia" | "niebla" | "viento" | "calor" | "frio" | "despejado" | "nublado";
/** De lo más raro a lo más normal: es el orden en que se elige de qué hablar. */
export const WEATHER_KINDS: Record<WeatherKind, { icon: string; name: string; con: string }> = {
  nieve: { icon: "🌨️", name: "Nieve", con: "Con nieve" },
  lluvia: { icon: "🌧️", name: "Lluvia", con: "Con lluvia" },
  niebla: { icon: "🌫️", name: "Niebla", con: "Con niebla" },
  viento: { icon: "💨", name: "Viento", con: "Con viento" },
  calor: { icon: "🥵", name: "Calor", con: "Con calor" },
  frio: { icon: "🥶", name: "Frío", con: "Con frío" },
  despejado: { icon: "☀️", name: "Despejado", con: "Con el cielo despejado" },
  nublado: { icon: "☁️", name: "Nublado", con: "Con el cielo nublado" },
};
const ORDER = Object.keys(WEATHER_KINDS) as WeatherKind[];

function kinds(o: { snow: boolean; wet: boolean; code: number; temp: number; wind: number }): WeatherKind[] {
  const has = new Set<WeatherKind>();
  if (o.snow) has.add("nieve");
  if (o.wet) has.add("lluvia");
  if (!o.snow && !o.wet) has.add(o.code === 45 || o.code === 48 ? "niebla" : o.code <= 2 ? "despejado" : "nublado");
  if (o.wind >= WINDY) has.add("viento");
  if (o.temp <= COLD) has.add("frio");
  if (o.temp >= HOT) has.add("calor");
  return ORDER.filter((k) => has.has(k));
}

/** Un partido puede contar en varios (lluvia y frío a la vez). */
export const playedKinds = (w: Pick<PlayedWeather, "code" | "rain_mm" | "temp" | "wind">) =>
  kinds({ snow: snowy(w.code), wet: !snowy(w.code) && w.rain_mm >= WET_MM, code: w.code, temp: w.temp, wind: w.wind });

/** Los mismos grupos, con la previsión del próximo partido. */
export function forecastKinds(w: MatchWeather): WeatherKind[] {
  const snow = snowy(w.code);
  const dry = skyOf(w).text !== weatherLabel(w.code).text;
  return kinds({ snow, wet: !snow && ((rainy(w.code) && !dry) || w.rain >= 60), code: w.code, temp: w.temp, wind: w.wind ?? 0 });
}

type Played = Pick<Match, "id" | "status" | "goals_for" | "goals_against">;
export type WeatherStat = { kind: WeatherKind; r: ReturnType<typeof record> };

/** Balance con cada tiempo, del que más partidos tiene al que menos. */
export function weatherStats(matches: Played[], weather: PlayedWeather[]): WeatherStat[] {
  const by = new Map(weather.map((w) => [w.match_id, playedKinds(w)]));
  return ORDER.map((kind) => ({ kind, r: record(matches.filter((m) => by.get(m.id)?.includes(kind))) }))
    .filter((s) => s.r.played > 0)
    .sort((a, b) => b.r.played - a.r.played);
}

const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;

/** «Con lluvia no hemos perdido nunca: 2 ganados y 1 empatado». Con un solo partido no se dice nada. */
export function weatherLine({ kind, r }: WeatherStat): string | null {
  if (r.played < 2) return null;
  const { con } = WEATHER_KINDS[kind];
  if (r.W === r.played) return `${con} lo hemos ganado todo: ${r.W} de ${r.played}`;
  if (r.L === r.played) return `${con} aún no hemos puntuado: ${n(r.L, "derrota", "derrotas")}`;
  const parts = [r.W && n(r.W, "ganado", "ganados"), r.D && n(r.D, "empatado", "empatados"), r.L && n(r.L, "perdido", "perdidos")].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}` : parts[0];
  if (r.L === 0) return `${con} no hemos perdido nunca: ${list}`;
  if (r.W === 0) return `${con} aún no hemos ganado: ${list}`;
  return `${con} llevamos ${list}`;
}

/** Para la previa: cómo se nos da el tiempo que va a hacer (el rasgo más llamativo con al menos dos partidos). */
export function previaWeatherLine(w: MatchWeather, stats: WeatherStat[]): string | null {
  for (const k of forecastKinds(w)) {
    const s = stats.find((x) => x.kind === k);
    const line = s && weatherLine(s);
    if (line) return line;
  }
  return null;
}

/** El titular de Estadísticas: lo más redondo (invictos, todo ganado o sin ganar); si no hay nada así, el tiempo con mejor media de puntos. */
export function weatherHeadline(stats: WeatherStat[]): string | null {
  const ok = stats.filter((s) => s.r.played >= 2);
  // Con un solo grupo no hay nada que comparar
  if (ok.length < 1 || stats.length < 2) return null;
  const score = (s: WeatherStat) => (s.r.L === 0 ? 2 : 0) + s.r.points / (s.r.played * 3) + s.r.played / 100;
  return weatherLine([...ok].sort((a, b) => score(b) - score(a))[0]);
}
