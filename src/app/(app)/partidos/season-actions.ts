"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { refreshHeader } from "@/lib/sistema/header-cache";
import { seasonOf } from "@/lib/comun/season";
import { nextSeason } from "@/lib/temporada/off-season";

export type SeasonEndState = { ok?: string; error?: string } | undefined;

/**
 * 4.57.0 · Dar la temporada por terminada (o deshacerlo). Solo superadministrador: va en los mandos
 * de la app (app_settings.season_closed) y la política de esa tabla solo le deja a él.
 */
export async function setSeasonClosed(close: boolean): Promise<SeasonEndState> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { error: "Solo un superadministrador puede dar la temporada por terminada" };
  const season = seasonOf();
  const supabase = await createClient();
  const { error, count } = await supabase.from("app_settings").update({ season_closed: close ? season : null }, { count: "exact" }).eq("id", true);
  if (error || !count) return { error: error?.message.includes("season_closed") ? "Falta ejecutar el SQL de la versión 4.57.0" : "No se pudo guardar" };
  revalidatePath("/", "layout");
  return { ok: close ? `Temporada ${season} terminada: Inicio ya enseña «Cargando la temporada ${nextSeason(season)}».` : `Temporada ${season} abierta otra vez.` };
}

/**
 * 4.57.0 · Dar por terminada la liga actual (el Apertura…) a mano, por si futormes no lo deja claro
 * (p. ej. un partido aplazado que no se juega). Normalmente se marca sola. También se puede deshacer.
 */
export async function setLeagueFinished(finished: boolean): Promise<SeasonEndState> {
  const s = await getSession();
  if (!s.can("matches", "update")) return { error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { data: cfg } = await supabase.from("league_sync").select("competition").eq("id", 1).maybeSingle<{ competition: string }>();
  if (!cfg) return { error: "Guarda primero la competición" };
  const { error, count } = await supabase.from("league_competitions").update({ finished }, { count: "exact" }).eq("competition", cfg.competition);
  if (error || !count) return { error: "No se pudo guardar" };
  refreshHeader(); // 5.20.0 · la situación de la liga que mira Inicio
  revalidatePath("/", "layout");
  return { ok: finished ? "Liga terminada. La app busca cada día la siguiente y os avisará cuando salga." : "Liga abierta otra vez." };
}
