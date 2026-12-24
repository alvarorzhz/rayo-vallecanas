"use server";
import { createClient } from "@/lib/supabase/server";
import { logDbError } from "@/lib/comun/db-result";
import { seenField } from "@/lib/temporada/relevo";
import { isTema } from "@/lib/sistema/tema";

/*
 * 4.30.4 · Lo que antes mandaba el navegador directamente a Supabase pasa por el servidor.
 * Así el navegador nunca renueva la sesión por su cuenta (ver src/lib/supabase/client.ts).
 */

/** Uso de la app (Gestión → Uso). Nunca lanza error. */
export async function trackUsageAction(area: string, device?: string, installed?: boolean) {
  try {
    const supabase = await createClient();
    const res = await supabase.rpc("track_usage", {
      p_area: String(area).slice(0, 40),
      ...(device ? { p_device: device, p_installed: Boolean(installed) } : {}),
    });
    logDbError(res, "registro de uso");
  } catch {}
}

/** 4.68.0 · Apunta que la persona ha leído un artículo de La Voz (solo lo ve el superadministrador). Nunca lanza error. */
export async function markNewsReadAction(articleId: string) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(String(articleId))) return;
    const supabase = await createClient();
    const res = await supabase.rpc("mark_news_read", { p_article: articleId });
    logDbError(res, "lectura de La Voz");
  } catch {}
}

/** Apunta un fallo de la app (Gestión → Uso → Fallos). Nunca lanza error. */
export async function logAppErrorAction(e: { kind: string; path: string; message: string; digest?: string | null; version?: string | null; device?: string | null }) {
  try {
    const supabase = await createClient();
    const res = await supabase.rpc("log_app_error", {
      p_kind: e.kind, p_path: String(e.path).slice(0, 120), p_message: String(e.message).slice(0, 400),
      p_digest: e.digest ?? null, p_version: e.version ?? null, p_device: e.device ?? null,
    });
    logDbError(res, "registro de fallos");
  } catch {}
}

/** Guarda en la cuenta lo ya visto (tutorial y presentación de fichajes) y renueva la sesión para que se note ya. */
export async function saveSeenAction(mark: { tutorial?: number; fichajes?: string; novedades?: string; escenas?: string[] }) {
  const data: Record<string, number | string> = {};
  // 4.52.2 · La última versión cuyas novedades ya vio: así no le vuelven a salir en otro móvil u ordenador
  if (typeof mark.novedades === "string" && /^\d+\.\d+\.\d+$/.test(mark.novedades)) data.novedades = mark.novedades;
  if (typeof mark.tutorial === "number" && Number.isFinite(mark.tutorial)) data.tutorial = Math.trunc(mark.tutorial);
  if (typeof mark.fichajes === "string" && mark.fichajes.length <= 40) data.fichajes = mark.fichajes;
  // 5.31.0 · Animaciones de una sola vez (relevo de liga, bienvenida, fin de temporada, 50 y 100 partidos)
  if (Array.isArray(mark.escenas)) for (const key of mark.escenas.slice(0, 4)) { const f = seenField(key); if (f) data[f] = key; }
  if (!Object.keys(data).length) return;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ data });
    if (!error) await supabase.auth.refreshSession();
  } catch {}
}

/**
 * 4.52.2 · Qué novedades consta en la cuenta que ya vio, preguntado a Supabase Auth en el momento.
 * La sesión de cada pantalla lleva una copia que puede tener hasta una hora (el token), así que antes
 * de enseñar la ventana se mira aquí por si las cerró hace un rato en otro dispositivo. Solo se llama
 * cuando hay algo que anunciar. Nunca lanza error: si falla, devuelve null y manda lo del propio móvil.
 */
export async function freshSeenNovedadesAction(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    const v = (data.user?.user_metadata as { novedades?: unknown } | undefined)?.novedades;
    return typeof v === "string" ? v : null;
  } catch {
    return null;
  }
}

/**
 * 5.0.0 · Guarda en la cuenta el modo elegido (Automático, Claro u Oscuro) para todos sus dispositivos y renueva la
 * sesión para que la siguiente pantalla ya lo sepa. Devuelve si se guardó (el móvil ya lo ha aplicado igualmente).
 */
export async function saveTemaAction(tema: string, at: number): Promise<boolean> {
  if (!isTema(tema) || !Number.isFinite(at)) return false;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ data: { tema, tema_at: Math.round(at) } });
    if (error) {
      console.error("Tema:", error.message);
      return false;
    }
    await supabase.auth.refreshSession();
    return true;
  } catch {
    return false;
  }
}
