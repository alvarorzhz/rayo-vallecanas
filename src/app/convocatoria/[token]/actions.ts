"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyCallupLink } from "@/lib/convocatorias/callup-wa-server";
import type { CallupState } from "@/app/(app)/partidos/callup-actions";
import type { Reply } from "@/lib/convocatorias/callups";

/**
 * 4.60.0 · Contestar a la convocatoria desde el enlace del WhatsApp, sin sesión. Repite las comprobaciones de
 * callup_reply (convocatoria publicada, partido sin jugar, jugador convocado). Se puede cambiar la respuesta
 * mientras siga abierta, igual que en la app. Va con el cliente admin, así que en la auditoría sale sin usuario;
 * replied_by lleva su cuenta si la tiene.
 */
export async function replyFromLink(token: string, _: CallupState, f: FormData): Promise<CallupState> {
  const reply = String(f.get("reply") ?? "") as Reply;
  if (reply !== "yes" && reply !== "no" && reply !== "maybe") return { error: "Elige una respuesta" };
  const note = String(f.get("note") ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 140) || null;
  const who = await verifyCallupLink(token);
  if (!who) return { error: "Este enlace ya no vale. Contesta desde la app o pídele uno nuevo a un gestor." };

  const admin = createAdminClient();
  const { data: match } = await admin.from("matches").select("id, status, callup_published_at").eq("id", who.matchId).maybeSingle();
  if (!match?.callup_published_at || !["scheduled", "postponed"].includes(match.status as string)) return { error: "Esta convocatoria ya está cerrada" };
  const { data: rows, error } = await admin.from("match_callups")
    .update({ reply, reply_note: note, replied_at: new Date().toISOString(), replied_by: who.userId })
    .eq("match_id", who.matchId).eq("player_id", who.playerId)
    .select("id");
  if (error) return { error: "No se pudo guardar. Prueba otra vez." };
  if (!rows?.length) return { error: "Ya no estás en esta convocatoria" };

  revalidatePath(`/partidos/${who.matchId}`);
  revalidatePath("/");
  return { ok: reply === "yes" ? "¡Apuntado! Nos vemos en el campo." : reply === "no" ? "Anotado. ¡Otra vez será!" : "Anotado. Confírmalo cuando lo sepas." };
}
