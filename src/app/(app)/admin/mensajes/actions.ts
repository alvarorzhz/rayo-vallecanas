"use server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";

export type InboxState = { error?: string } | undefined;

/** 5.40.0 · Marcar un mensaje de la web como contestado (o quitarle la marca), o borrarlo. El botón pulsado dice cuál. */
export async function handleWebMessage(_: InboxState, f: FormData): Promise<InboxState> {
  const s = await getSession();
  if (!s.can("users", "update")) return { error: "No tienes permiso para gestionar los mensajes de la web" };
  const id = String(f.get("id") ?? "");
  const what = String(f.get("what") ?? "");
  const supabase = await createClient();
  if (what === "borrar") {
    const { data, error } = await supabase.from("web_messages").delete().eq("id", id).select("id");
    if (error) return { error: "No se ha podido borrar. Prueba otra vez." };
    if (!data.length) return { error: "Ese mensaje ya no está." };
  } else {
    const { error } = await supabase.rpc("answer_web_message", { p_id: id, p_done: what === "contestado" });
    if (error) return { error: "No se ha podido guardar. Prueba otra vez." };
  }
  revalidatePath("/admin", "layout");
}
