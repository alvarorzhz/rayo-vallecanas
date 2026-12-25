import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/comun/site";
import { INDEXNOW_KEY } from "@/lib/noticias/indexnow";

/**
 * 4.52.0 · Google solo lee la web del club y las noticias públicas (y lo que necesita para pintarlas). La app entera queda cerrada.
 * 5.17.0 · «/$» es solo la portada, que a quien no ha entrado le enseña la web del club. 5.24.1 · «/?» es la portada con añadidos
 * (?utm_source=…): se deja leer para que Google vea que su dirección buena es «/». /club, para que vea que manda a «/».
 * No se listan las rutas privadas una a una para no dar pistas: se cierra todo y se abre lo público.
 * La rifa se deja leer para que Google vea su «no indexar» y no la saque en el buscador aunque alguien la enlace.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/$", "/?", "/club", "/noticias", "/rifa/", "/privacidad", "/google647fdfc69151380f.html", `/${INDEXNOW_KEY}.txt`, "/_next/static/", "/_next/image", "/portada/", "/escudo.png", "/icons/", "/favicon.ico", "/apple-touch-icon.png"],
        disallow: ["/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
