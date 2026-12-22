import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/comun/site";

/**
 * 4.52.0 · Google solo lee las noticias públicas (y lo que necesita para pintarlas). La app entera queda cerrada.
 * No se listan las rutas privadas una a una para no dar pistas: se cierra todo y se abre lo público.
 * La rifa y la web del club (/club) se dejan leer para que Google vea su «no indexar» y no las saque en el buscador aunque alguien las enlace.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/noticias", "/rifa/", "/club", "/privacidad", "/_next/static/", "/_next/image", "/escudo.png", "/icons/", "/favicon.ico", "/apple-touch-icon.png"],
        disallow: ["/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
