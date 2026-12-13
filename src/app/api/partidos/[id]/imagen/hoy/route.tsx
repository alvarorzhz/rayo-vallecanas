import { createClient } from "@/lib/supabase/server";
import { fetchMatch } from "@/lib/partidos/match-queries";
import { byKickoff, hhmm, longDay, outcomeOf, todayMadrid, type MatchRow, type Outcome } from "@/lib/partidos/matches";
import { addDays } from "@/lib/partidos/matchday";
import { fetchMatchWeather, skyOf } from "@/lib/partidos/weather";
import { gapLabel } from "@/lib/liga/standings";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { drawMatchdayPoster, type Sky } from "@/lib/imagenes/match-posters";
import { competitionLabel, mainSponsorLogos, posterDay, posterTeams, within } from "@/lib/imagenes/poster-sources";

export const runtime = "nodejs";

/** «¡HOY JUGAMOS!», «¡MAÑANA JUGAMOS!» o «¡EL SÁBADO JUGAMOS!», según cuándo se saque la imagen. */
function matchdayTitle(date: string, today = todayMadrid()) {
  if (date === today) return "¡HOY JUGAMOS!";
  if (date === addDays(today, 1)) return "¡MAÑANA JUGAMOS!";
  return `¡EL ${longDay(date).split(",")[0].toUpperCase()} JUGAMOS!`;
}

/** Código del tiempo → icono dibujado. */
function skyKind(code: number): Sky {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code <= 2) return "sun";
  return "cloud";
}

/**
 * Imagen «Hoy jugamos» para compartir antes del partido (v4.4.0): rival, hora, campo y cómo
 * llegamos (racha, clasificación y el tiempo). ?formato=historia para la de 1080 × 1920.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });

  const m = await fetchMatch(supabase, id);
  if (!m || m.status !== "scheduled") return new Response("No encontrado", { status: 404 });

  const today = todayMadrid();
  const soon = m.match_date >= today && m.match_date <= addDays(today, 10);
  const { crest } = await loadAssets();
  // Todo a la vez: lo que tarden el tiempo y la web de la liga no se suma
  const [{ home, away, ranks }, sponsors, season, weather] = await Promise.all([
    posterTeams(supabase, m, crest, format === "story" ? 260 : 200),
    mainSponsorLogos(supabase),
    supabase.from("matches").select("*, rival:rivals!inner(*)").eq("season", m.season).eq("status", "played").returns<MatchRow[]>().then((r) => r.data ?? []),
    soon ? within(fetchMatchWeather(m.match_date, m.kickoff), 3000) : null,
  ]);

  const form = [...season].filter((x) => x.match_date <= m.match_date).sort(byKickoff)
    .map((x) => outcomeOf(x)).filter((x): x is Outcome => !!x).slice(-5);
  const sky = weather ? skyOf(weather) : null;

  const data = {
    title: matchdayTitle(m.match_date, today),
    competition: competitionLabel(m),
    day: posterDay(m.match_date),
    kickoff: hhmm(m.kickoff),
    venue: m.venue,
    home,
    away,
    crest,
    sponsors,
    form,
    gap: ranks ? gapLabel(ranks.us, ranks.rival) : null,
    weather: weather && sky ? { temp: Math.round(weather.temp), text: sky.text, kind: skyKind(weather.code) } : null,
  };
  // 4.38.3 · Con los mismos datos no se vuelve a dibujar (ver lib/imagenes/image-cache.ts)
  return imageResponse(req, `hoy-${format}`, data, () => drawMatchdayPoster(data, format), "private, max-age=60");
}
