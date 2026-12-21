"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { isAward, MAX_REASON } from "@/lib/temporada/rayos-oro";

export type GalaResult = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f-]{36}$/i;
const PATH = "/votaciones/rayos-de-oro";

/** Los avisos de la base de datos ya van en palabras de la app; lo demás, un mensaje llano. */
const friendly = (e: { code?: string; message: string }) =>
  ["42501", "22023", "P0002"].includes(e.code ?? "") && !/permission|row-level/i.test(e.message) ? e.message : "No se ha podido guardar. Prueba otra vez.";

/** Guarda (o cambia) mi voto de un premio. En el golazo, además, qué gol. */
export async function voteGala(v: { year: number; award: string; player: string; match?: string | null; nth?: number | null; reason?: string | null }): Promise<GalaResult> {
  const s = await getSession();
  if (s.off("polls") || !s.can("squad") || !s.can("matches")) return { ok: false, error: "No tienes permiso para votar" };
  if (!Number.isInteger(v.year) || !isAward(v.award) || !UUID.test(v.player) || (v.match && !UUID.test(v.match)) || (v.nth != null && !Number.isInteger(v.nth))) return { ok: false, error: "Voto no válido" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("gala_vote", {
    p_year: v.year, p_award: v.award, p_player: v.player, p_match: v.match ?? null, p_nth: v.nth ?? null,
    p_reason: String(v.reason ?? "").trim().slice(0, MAX_REASON) || null,
  });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath("/");
  return { ok: true };
}

/** Quitar una frase de la gala (o volver a ponerla). Solo el superadministrador; la base de datos lo vuelve a comprobar. */
export async function hideReason(id: string, hidden: boolean): Promise<GalaResult> {
  const s = await getSession();
  if (s.realRole !== "superadmin" || s.viewingAs || !UUID.test(id)) return { ok: false, error: "No tienes permiso para hacer esto" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("gala_reason_hide", { p_id: id, p_hidden: hidden });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(PATH);
  return { ok: true };
}
