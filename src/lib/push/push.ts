import "server-only";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { logDbError } from "@/lib/comun/db-result";

/**
 * Notificaciones push (Web Push con claves VAPID).
 * Las claves se generan solas la primera vez y se guardan en app_secrets, una tabla que solo
 * puede leer el servidor con la clave de servicio: no hay que configurar nada en Vercel.
 */
let keys: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (keys) return keys;
  const admin = createAdminClient();
  const { data } = await admin.from("app_secrets").select("name, value").in("name", ["vapid_public", "vapid_private"]);
  const get = (n: string) => data?.find((r) => r.name === n)?.value;
  if (get("vapid_public") && get("vapid_private")) {
    keys = { publicKey: get("vapid_public")!, privateKey: get("vapid_private")! };
    return keys;
  }
  const fresh = webpush.generateVAPIDKeys();
  // Si dos peticiones las crean a la vez, gana la primera y se relee
  const saved = await admin.from("app_secrets").upsert(
    [{ name: "vapid_public", value: fresh.publicKey }, { name: "vapid_private", value: fresh.privateKey }],
    { onConflict: "name", ignoreDuplicates: true },
  );
  logDbError(saved, "avisos (claves VAPID)");
  keys = null;
  const { data: again } = await admin.from("app_secrets").select("name, value").in("name", ["vapid_public", "vapid_private"]);
  keys = {
    publicKey: again!.find((r) => r.name === "vapid_public")!.value,
    privateKey: again!.find((r) => r.name === "vapid_private")!.value,
  };
  return keys;
}

type PushAction = { action: string; title: string };
export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** 5.5.0 · Si sustituye a otro con la misma etiqueta, que vuelva a sonar. */
  renotify?: boolean;
  /** Botones del aviso (Chrome/Edge en Android, Windows y Mac; Safari y el iPhone no los enseñan). */
  actions?: PushAction[];
  /** Respuesta directa desde el aviso: el service worker la manda a endpoint (por defecto, /api/convocatoria/responder). */
  reply?: { token: string; endpoint?: string };
};
/** Datos extra de cada destinatario (p. ej. su token para contestar desde el aviso). */
export type PerUser = (userId: string) => Partial<PushPayload>;
/**
 * 5.5.0 · Cómo se entrega. ttl: segundos que se guarda para un móvil apagado o sin cobertura (un día si no se dice).
 * topic: de los guardados con el mismo tema solo llega el último (hasta 32 letras, números, «-» o «_»).
 * urgent: que llegue al momento aunque el móvil esté en reposo.
 */
export type PushDelivery = { ttl?: number; topic?: string; urgent?: boolean };

/** Envía un aviso a todos los dispositivos de esos usuarios. Nunca lanza error: un aviso no debe romper una venta. */
export async function sendPush(userIds: string[], payload: PushPayload, perUser?: PerUser, how: PushDelivery = {}) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return 0;
  try {
    const { publicKey, privateKey } = await vapidKeys();
    webpush.setVapidDetails("https://rayo-vallecanas.vercel.app", publicKey, privateKey);
    const admin = createAdminClient();
    const { data: subs } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", ids);
    let ok = 0;
    const reached = new Set<string>();
    // 4.69.0 · Primero se apunta el aviso, para que lleve su número y se pueda contar quién lo abre
    const pid = await startLog(payload, ids.length);
    await Promise.all(
      (subs ?? []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", url: "/", ...payload, ...perUser?.(s.user_id as string), ...(pid ? { pid } : {}) }),
            { TTL: how.ttl ?? 60 * 60 * 24, timeout: 10_000, ...(how.topic ? { topic: how.topic } : {}), ...(how.urgent ? { urgency: "high" as const } : {}) },
          );
          ok++;
          reached.add(s.user_id as string);
          logDbError(await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", s.id), "avisos (último uso)");
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // El dispositivo ya no acepta avisos (desinstalada o permiso retirado): se borra
          if (code === 404 || code === 410) logDbError(await admin.from("push_subscriptions").delete().eq("id", s.id), "avisos (quitar móvil dado de baja)");
          else console.error("[avisos] no enviado:", code ?? (e as Error).message);
        }
      }),
    );
    await finishLog(pid, ok, reached.size);
    return ok;
  } catch {
    return 0;
  }
}

/**
 * Apunta el aviso en el registro (Gestión → Avisos) antes de mandarlo y devuelve su número (o null), y de vez en
 * cuando borra los de hace más de 90 días. Nunca lanza error.
 */
async function startLog(p: PushPayload, people: number): Promise<number | null> {
  if (p.tag === "prueba") return null; // el aviso de prueba de Mi perfil no se apunta
  try {
    const admin = createAdminClient();
    const res = await admin.from("push_log").insert({ title: p.title.slice(0, 120), body: p.body.slice(0, 400), url: p.url ?? "/", tag: p.tag ?? null, people, devices: 0 }).select("id").single();
    logDbError(res, "avisos (registro)");
    if (Math.random() < 0.1) logDbError(await admin.from("push_log").delete().lt("created_at", new Date(Date.now() - 90 * 86_400_000).toISOString()), "avisos (limpieza del registro)");
    return (res.data?.id as number | undefined) ?? null;
  } catch {
    return null; // el registro es informativo: el aviso sale igual
  }
}

/** A cuántos dispositivos y a cuántas personas llegó, cuando ya ha salido. */
async function finishLog(pid: number | null, devices: number, reached: number) {
  if (!pid) return;
  try {
    logDbError(await createAdminClient().from("push_log").update({ devices, reached }).eq("id", pid), "avisos (registro, dispositivos)");
  } catch {}
}

/** Usuarios que gestionan sorteos (para avisos de ventas), según sus permisos efectivos. */
export async function lotteryManagers(exclude?: string) {
  const admin = createAdminClient();
  const [{ data: profiles }, { data: ids }] = await Promise.all([
    admin.from("profiles").select("id, notify_sales").eq("active", true),
    admin.rpc("users_with_perm", { p_module: "lottery_admin", p_action: "update" }),
  ]);
  const allowed = new Set((ids ?? []) as string[]);
  return (profiles ?? []).filter((p) => p.notify_sales && p.id !== exclude && allowed.has(p.id)).map((p) => p.id);
}
