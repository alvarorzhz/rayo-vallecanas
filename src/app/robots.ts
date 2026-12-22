import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/comun/site";

/**
 * 4.52.0 · Google solo lee la web del club y las noticias públicas (y lo que necesita para pintarlas). La app entera queda cerrada.
 * No se listan las rutas privadas una a una para no dar pistas: se cierra todo y se abre lo público.
 * La rifa se deja leer para que Google vea su «no indexar» y no la saque en el buscador aunque alguien la enlace.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/club", "/noticias", "/rifa/", "/privacidad", "/google647fdfc69151380f.html", "/_next/static/", "/_next/image", "/escudo.png", "/icons/", "/favicon.ico", "/apple-touch-icon.png"],
        disallow: ["/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
