import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Enlace personal del calendario de partidos (4.32.4): `cal1.<usuario>.<emitido en ms>.<firma>`.
 * No caduca (el calendario del móvil lo vuelve a leer siempre), pero deja de valer si a esa persona
 * le cierran las sesiones, cambia la contraseña o la desactivan (lo mira token-guard.ts) o pierde
 * el permiso de ver partidos.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sign = (key: string, body: string) => createHmac("sha256", key).update(body).digest("base64url");

export function signCalendarToken(key: string, userId: string, now = Date.now()): string {
  const body = `cal1.${userId}.${Math.floor(now)}`;
  return `${body}.${sign(key, body)}`;
}

export function readCalendarToken(key: string, token: string, now = Date.now()): { userId: string; issuedAt: number } | null {
  const parts = String(token).split(".");
  if (parts.length !== 4) return null;
  const [v, userId, iat, sig] = parts;
  if (v !== "cal1" || !UUID.test(userId) || !/^\d{1,15}$/.test(iat)) return null;
  const good = Buffer.from(sign(key, parts.slice(0, 3).join(".")));
  const given = Buffer.from(sig);
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  const issuedAt = Number(iat);
  if (issuedAt > now + 5 * 60_000) return null;
  return { userId, issuedAt };
}
