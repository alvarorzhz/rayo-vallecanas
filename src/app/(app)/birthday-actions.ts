"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/sistema/session";
import { WISH_MAX } from "@/lib/fiestas/birthday-texts";

/** Felicitar (o quitar la felicitación) a quien cumple años hoy. */
export async function toggleWish(playerId: string, year: number): Promise<{ error?: string }> {
  const s = await getSession();
  if (!s.can("squad")) return { error: "No tienes permiso para hacer esto" };
  if (!/^[0-9a-f-]{36}$/i.test(playerId) || !Number.isInteger(year)) return { error: "No válido" };
  const supabase = await createClient();
  const { data: mine } = await supabase.from("birthday_wishes").select("player_id").eq("player_id", playerId).eq("year", year).eq("user_id", s.user.id).maybeSingle();
  const { error } = mine
    ? await supabase.from("birthday_wishes").delete().eq("player_id", playerId).eq("year", year).eq("user_id", s.user.id)
    : await supabase.from("birthday_wishes").insert({ player_id: playerId, year, user_id: s.user.id });
  if (error) return { error: /row-level security|42501/.test(error.message) ? "No tienes permiso para hacer esto" : error.message };
  revalidatePath("/");
  return {};
}

/** 4.35.0 · Felicitar con dedicatoria (o cambiarla). Sin texto, la felicitación se queda sin frase. */
export async function saveWishMessage(playerId: string, year: number, raw: string): Promise<{ error?: string; message?: string | null }> {
  const s = await getSession();
  if (!s.can("squad")) return { error: "No tienes permiso para hacer esto" };
  if (!/^[0-9a-f-]{36}$/i.test(playerId) || !Number.isInteger(year)) return { error: "No válido" };
  const message = raw.replace(/\s+/g, " ").trim() || null;
  if (message && message.length > WISH_MAX) return { error: `Como mucho ${WISH_MAX} letras` };
  const supabase = await createClient();
  const { data: mine } = await supabase.from("birthday_wishes").select("player_id").eq("player_id", playerId).eq("year", year).eq("user_id", s.user.id).maybeSingle();
  const { error } = mine
    ? await supabase.from("birthday_wishes").update({ message }).eq("player_id", playerId).eq("year", year).eq("user_id", s.user.id)
    : await supabase.from("birthday_wishes").insert({ player_id: playerId, year, user_id: s.user.id, message });
  if (error) return { error: /row-level security|42501/.test(error.message) ? "No tienes permiso para hacer esto" : error.message };
  revalidatePath("/");
  return { message };
}
