/**
 * 4.52.0 · Dirección pública de la web (la de producción). Sirve para las direcciones únicas (canonical),
 * el mapa del sitio y el robots.txt. Sale de NEXT_PUBLIC_SITE_URL; si falta, la de producción.
 */
export const SITE_URL = (() => {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    if (raw) return new URL(raw).origin;
  } catch {
    /* dirección mal escrita: se usa la de producción */
  }
  return "https://rayo-vallecanas.vercel.app";
})();

/**
 * Rutas que Google puede leer e indexar. Todo lo demás (la app, el login, las api, la rifa) va con «no indexar».
 * La rifa se puede leer (para que Google vea su «no indexar") pero no se indexa: ver robots.ts y next.config.ts.
 */
export const INDEXABLE_PREFIXES = ["/club", "/noticias"] as const;

/** Código de verificación de Google Search Console (variable GOOGLE_SITE_VERIFICATION). Solo letras, cifras, - y _. */
export function googleVerification(): string | undefined {
  const v = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return v && /^[A-Za-z0-9_-]{10,100}$/.test(v) ? v : undefined;
}

/** 4.52.0 · JSON para <script type="application/ld+json">, sin «<», «>» ni «&» que puedan cerrar la etiqueta. */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
