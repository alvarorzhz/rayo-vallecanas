/**
 * 5.17.0 · IndexNow: aviso a los buscadores que lo usan (Bing y los que comparten sus avisos) de que una página pública ha
 * cambiado, para que no tarden semanas en pasar. Google no lo usa: va por el mapa del sitio.
 * La clave no es secreta: tiene que poder leerse en /<clave>.txt (carpeta public) para demostrar que la web es nuestra.
 */
import { SITE_URL } from "../comun/site.ts";

export const INDEXNOW_KEY = "c6793c65a352934a7ac0787614d4db81";
const ENDPOINT = "https://api.indexnow.org/indexnow";

/** Lo que se manda. Solo páginas públicas nuestras: la web del club y La Voz abierta. */
export function indexNowBody(paths: string[], site = SITE_URL) {
  const open = [...new Set(paths)].filter((p) => p === "/" || /^\/club\/(partidos|clasificacion)$/.test(p) || p === "/noticias" || /^\/noticias\/[a-z0-9-]+$/.test(p));
  return { host: new URL(site).host, key: INDEXNOW_KEY, keyLocation: `${site}/${INDEXNOW_KEY}.txt`, urlList: open.map((p) => site + p) };
}

/** Avisa y se olvida: si falla, los buscadores ya pasarán solos. Solo desde producción. */
export async function pingSearchEngines(paths: string[]): Promise<void> {
  if (process.env.VERCEL_ENV !== "production") return;
  const body = indexNowBody(paths);
  if (!body.urlList.length) return;
  try {
    const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    if (!r.ok) console.warn(`IndexNow: ${r.status}`);
  } catch (e) {
    console.warn("IndexNow:", e instanceof Error ? e.message : e);
  }
}
