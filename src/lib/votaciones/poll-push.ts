import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { appSecret } from "@/lib/comun/app-secret";
import { readToken, signToken } from "@/lib/push/signed-token";
import { tokenRevoked } from "@/lib/push/token-guard";
import type { PerUser } from "@/lib/push/push";
import type { PollAudience } from "@/lib/votaciones/polls";

/** Personas activas a las que va dirigida una votación (según su rol base). */
export async function pollAudienceUsers(audience: PollAudience): Promise<string[]> {
  const admin = createAdminClient();
  let q = admin.from("profiles").select("id").eq("active", true);
  if (audience === "player") q = q.eq("role", "player");
  if (audience === "admin") q = q.neq("role", "player");
  const { data } = await q;
  return (data ?? []).map((p) => p.id as string);
}

// ------------------------------------------------------------------ Votar desde el aviso
/**
 * Como en las convocatorias: cada aviso lleva un token firmado (votación + usuario + cierre)
 * para que el service worker apunte el voto sin abrir la app. Clave propia en app_secrets.
 */
const SECRET = "poll_reply_secret";

export async function verifyPollToken(token: string): Promise<{ pollId: string; userId: string; issuedAt: number } | null> {
  const t = readToken(await appSecret(SECRET), "poll", token);
  if (!t || (await tokenRevoked(t.userId, t.issuedAt))) return null;
  return { pollId: t.subjectId, userId: t.userId, issuedAt: t.issuedAt };
}

/**
 * Botones «Sí / No» con el token de cada destinatario. Si algo falla, el aviso sale sin botones.
 * 4.43.0 · Con varias opciones: si son dos, un botón por opción; con más no caben (Android
 * enseña dos como mucho) y el aviso abre la votación en la app.
 */
export async function pollButtons(pollId: string, closesAt: string, options?: string[] | null): Promise<PerUser | undefined> {
  if (options && options.length !== 2) return undefined;
  try {
    const key = await appSecret(SECRET);
    // Caduca al cerrarse la votación
    const exp = new Date(closesAt);
    return (userId) => ({
      actions: options
        ? options.map((o, i) => ({ action: `o${i}`, title: o.length > 24 ? `${o.slice(0, 23)}…` : o }))
        : [{ action: "yes", title: "✅ Sí" }, { action: "no", title: "❌ No" }],
      reply: { token: signToken(key, "poll", pollId, userId, exp), endpoint: "/api/votacion/responder" },
    });
  } catch {
    return undefined;
  }
}
