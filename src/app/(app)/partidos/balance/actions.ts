"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchBalanceHome, redoBalance } from "@/lib/temporada/balance-server";

export type RedoState = { ok?: string; error?: string } | undefined;

/** 5.12.0 · Don Rayo vuelve a hacer balance con otras palabras (las notas no cambian). Solo superadministradores. */
export async function redoBalanceAction(): Promise<RedoState> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { error: "Solo un superadministrador puede pedir otra versión." };
  const b = await fetchBalanceHome(await createClient());
  if (!b) return { error: "Ahora no toca hacer balance." };
  const r = await redoBalance(b);
  if (!r.ok) return { error: r.error ?? "No se ha podido grabar. Se queda la que había." };
  revalidatePath("/partidos/balance");
  return { ok: "Grabado. Dale a escuchar." };
}
