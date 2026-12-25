"use server";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { must } from "@/lib/comun/db-result";
import { madridDay } from "@/lib/comun/dates";
import { sendPush } from "@/lib/push/push";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseWebMessage, webMessagePush } from "@/lib/web/web-messages";

export type JuegaState = { error?: string; ok?: string } | undefined;

const SENT = { ok: "Mensaje enviado. Te contestamos en cuanto lo leamos." };

/** 5.40.0 · Lo que se manda desde «Juega con nosotros»: se guarda en la bandeja y se avisa a los gestores. Sin sesión. */
export async function sendWebMessage(_: JuegaState, f: FormData): Promise<JuegaState> {
  if ((await getPublicStatus()).public_closed) return { error: "La web está en mantenimiento. Prueba dentro de un rato." };
  // La casilla trampa no se ve: si viene rellena es un robot, y se le dice que sí para que no insista
  if (String(f.get("web") ?? "")) return SENT;
  const parsed = parseWebMessage((k) => f.get(k));
  if ("error" in parsed) return parsed;
  const m = parsed.ok;
  try {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
    // La IP no se guarda: solo una huella que cambia cada día, para el tope de envíos por conexión
    const ipHash = ip ? createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`${madridDay()} ${ip}`).digest("hex") : null;
    const admin = createAdminClient();
    const { data: verdict } = must(await admin.rpc("send_web_message", {
      p_kind: m.kind, p_name: m.name, p_contact: m.contact, p_position: m.position, p_org: m.org, p_proposal: m.proposal, p_message: m.message, p_ip_hash: ipHash,
    }), "guardar el mensaje de la web");
    if (verdict === "repeat") return { ok: "Ya teníamos tu mensaje. Te contestamos en cuanto lo leamos." };
    if (verdict !== "ok") return { error: "Han llegado muchos mensajes seguidos. Prueba dentro de una hora o escríbenos por Instagram." };
    // El mensaje ya está en la bandeja: si el aviso falla, no se pierde nada
    try {
      const { data: ids } = must(await admin.rpc("users_with_perm", { p_module: "users", p_action: "update" }), "a quién avisar");
      const { log, body } = webMessagePush(m);
      await sendPush((ids ?? []) as string[], log, () => ({ body }));
    } catch (e) {
      console.error("[web] aviso de mensaje nuevo:", e);
    }
    return SENT;
  } catch (e) {
    console.error("[web] juega con nosotros:", e);
    return { error: "No se ha podido enviar. Prueba otra vez o escríbenos por Instagram." };
  }
}
