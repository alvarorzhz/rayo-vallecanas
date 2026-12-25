"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/sistema/session";
import { sendPush, vapidKeys } from "@/lib/push/push";
import { logDbError } from "@/lib/comun/db-result";

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function getPushKey() {
  await getSession();
  return (await vapidKeys()).publicKey;
}

export async function savePushSubscription(sub: Sub, userAgent: string) {
  const s = await getSession();
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return { error: "Suscripción no válida" };
  const supabase = await createClient();
  // Se llama cada vez que se abre la app: si el dispositivo ya está apuntado tal cual, no se toca
  // (antes se borraba y se volvía a crear, y así no se sabía qué móviles seguían recibiendo avisos)
  const { data: mine } = await supabase.from("push_subscriptions").select("id, p256dh, auth").eq("endpoint", sub.endpoint).maybeSingle();
  if (mine && mine.p256dh === sub.keys.p256dh && mine.auth === sub.keys.auth) return { ok: true };
  // Si el mismo dispositivo estaba asociado a otro usuario (sesión anterior), se reasigna.
  // Esa fila no se ve con los permisos de quien entra, así que se borra con la clave de servicio.
  if (!mine) await createAdminClient().from("push_subscriptions").delete().eq("endpoint", sub.endpoint).neq("user_id", s.user.id);
  const { error } = await supabase.from("push_subscriptions").upsert(
    { user_id: s.user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent.slice(0, 300) },
    { onConflict: "endpoint" },
  );
  if (error) return { error: error.message };
  return { ok: true };
}

/** 5.37.0 · ¿Recibe ya los avisos en algún dispositivo? */
export async function hasPush(): Promise<boolean> {
  const s = await getSession();
  const supabase = await createClient();
  const res = await supabase.from("push_subscriptions").select("id").eq("user_id", s.user.id).limit(1);
  logDbError(res, "mirar si tiene avisos");
  // Si no se puede saber, como si los tuviera: mejor no insistir
  return !!res.error || !!res.data?.length;
}

export async function removePushSubscription(endpoint: string) {
  await getSession();
  const supabase = await createClient();
  // Si no se borra no pasa nada grave: el navegador ya se da de baja y el primer aviso que falle lo limpia
  logDbError(await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint), "desactivar avisos");
  return { ok: true };
}

export async function sendTestPush() {
  const s = await getSession();
  const n = await sendPush([s.user.id], { title: "¡Avisos activados! ⚡", body: "Así te llegarán los avisos del Rayo Vallecañas.", url: "/perfil", tag: "prueba" });
  return n > 0 ? { ok: "Aviso de prueba enviado" } : { error: "No se pudo enviar. Activa los avisos en este dispositivo primero." };
}

export async function setNotifySales(on: boolean): Promise<{ error?: string; ok?: string }> {
  const s = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ notify_sales: on }).eq("id", s.user.id).select("id");
  if (error || !data?.length) return { error: "No se ha guardado. Comprueba la conexión y prueba otra vez." };
  revalidatePath("/perfil");
  return { ok: on ? "Te avisaremos de cada venta" : "Ya no te avisaremos de cada venta" };
}
