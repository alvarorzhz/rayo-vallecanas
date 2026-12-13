"use server";
import { getSession } from "@/lib/sistema/session";
import { sendPush } from "@/lib/push/push";

export type EnsayoState = { ok?: string; error?: string } | undefined;

/**
 * 4.61.0 · Modo ensayo: manda un aviso SOLO a los móviles de quien ensaya (el superadministrador de verdad).
 * Con la etiqueta «prueba» no se apunta en el registro de avisos de Gestión.
 */
export async function rehearsePush(_: EnsayoState, f: FormData): Promise<EnsayoState> {
  const s = await getSession();
  if (s.realRole !== "superadmin") return { error: "Solo un superadministrador puede ensayar" };
  const title = String(f.get("title") ?? "").trim().slice(0, 120);
  const body = String(f.get("body") ?? "").trim().slice(0, 400);
  const raw = String(f.get("url") ?? "/").trim();
  const url = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  if (!title || !body) return { error: "Escribe el título y el texto del aviso" };
  const devices = await sendPush([s.user.id], { title, body, url, tag: "prueba" });
  if (!devices) return { error: "No te ha llegado a ningún móvil: activa los avisos en Mi perfil desde el móvil donde quieras verlo" };
  return { ok: devices === 1 ? "Aviso enviado a tu móvil. A nadie más." : `Aviso enviado a tus ${devices} dispositivos. A nadie más.` };
}
