import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncLeague } from "@/lib/liga/league-sync";
import { saveSeasonTables } from "@/lib/liga/league-table";
import { refreshHeader } from "@/lib/sistema/header-cache";
import { awaitingResult, syncTurn, type WatchMatch } from "@/lib/liga/result-watch";
import { saveMatchWeather } from "@/lib/partidos/weather-server";
import { madridNow } from "@/lib/comun/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vigilancia del resultado (v3.19.0). La lanza Vercel Cron varias veces al día (vercel.json).
 * Si hay un partido de liga de hoy (ya acabado) o de ayer sin resultado, sincroniza con la web
 * de la liga. Si el resultado ya está, la sincronización lo guarda y avisa a todo el equipo.
 * 5.29.0 · La primera vuelta de la mañana (?vuelta=diaria) sincroniza todos los días, haya partido o no:
 * así los cambios de hora y de campo entran solos. Las demás, sin partido, no tocan la web de la liga.
 * 5.35.0 · En todas las vueltas guarda además el tiempo que hizo en los partidos jugados que aún no lo tengan.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("league_sync").select("competition").eq("id", 1).maybeSingle();
  if (!cfg) return NextResponse.json({ status: "sin-liga", weather: await saveMatchWeather() });

  // A la vez que la liga; nunca falla (si Open-Meteo no contesta, se reintenta en la siguiente vuelta)
  const weatherP = saveMatchWeather();
  const now = madridNow();
  const { data: matches } = await admin.from("matches").select("id, match_date, kickoff, status, competition, ext_id")
    .eq("status", "scheduled").eq("competition", "league").lte("match_date", now.slice(0, 10)).order("match_date", { ascending: false }).limit(5)
    .returns<WatchMatch[]>();
  const waiting = awaitingResult(matches ?? [], now);
  const daily = new URL(req.url).searchParams.get("vuelta") === "diaria";
  const { data: comp } = await admin.from("league_competitions").select("finished").eq("competition", cfg.competition).maybeSingle();
  const turn = syncTurn({ waiting: waiting.length, daily, finished: !!comp?.finished });
  // 5.32.0 · Terminada para nosotros, pero a otros equipos les puede quedar algún partido: su clasificación se sigue guardando
  if (turn === "liga-terminada") return NextResponse.json({ status: turn, now, tables: await saveSeasonTables(), weather: await weatherP });
  if (turn !== "sincronizar") return NextResponse.json({ status: turn, now, weather: await weatherP });

  try {
    const summary = await syncLeague();
    // 4.56.0 · Si ha llegado el resultado, la tira «Hoy jugamos» de la cabecera lo enseña ya
    if (summary.matchesNew || summary.matchesUpdated) refreshHeader();
    // La clasificación, con lo recién publicado
    revalidateTag("league-table", { expire: 0 });
    return NextResponse.json({ status: "sincronizado", now, waiting: waiting.length, matches: summary.matchesNew + summary.matchesUpdated, results: summary.results, sync: summary.status, tables: await saveSeasonTables(), weather: await weatherP });
  } catch (e) {
    await weatherP;
    // syncLeague ya ha avisado a los gestores del problema
    return NextResponse.json({ status: "error", now, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** 4.39.0 · Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("resultado", run);
