/**
 * 4.52.0 · Lo que se le cuenta a Google de la parte pública: quién es el club y de qué va cada noticia (schema.org).
 * Solo datos que ya se ven en la página pública: apodos, nunca nombres y apellidos; nada de la app privada.
 */
import { NEWS_NAME, teaser, type Article } from "@/lib/noticias/news";
import { CLUB } from "@/lib/comun/club";
import { SITE_URL } from "@/lib/comun/site";

export const NEWS_DESCRIPTION =
  "La Voz del Rayo, el periódico del Rayo Vallecañas, equipo de fútbol 7 de Salamanca: crónicas de cada partido, previas, entrevistas a los jugadores y comunicados del club.";

const CLUB_ID = `${SITE_URL}/club#club`;
const LOGO = `${SITE_URL}/escudo.png`;

/** Campo del Rayo Vallecañas (ficha de Google Maps que ya tiene el club). */
export const HOME_GROUND = {
  "@type": "SportsActivityLocation",
  name: "Campo del Rayo Vallecañas",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Ronda Acacias, 45",
    postalCode: "37005",
    addressLocality: "Villares de la Reina",
    addressRegion: "Salamanca",
    addressCountry: "ES",
  },
  hasMap: "https://maps.google.com/?cid=11156020576019890045",
};

/** El club, para que al buscar su nombre Google sepa qué equipo es. 5.16.0 · Su página es la web del club (/club). */
export const CLUB_LD = {
  "@context": "https://schema.org",
  "@type": "SportsTeam",
  "@id": CLUB_ID,
  name: "Rayo Vallecañas",
  // 5.17.0 · Como lo escribe quien no tiene la ñ a mano o añade la modalidad
  alternateName: ["Rayo Vallecanas", "Rayo Vallecañas F7", "Rayo Vallecañas Salamanca"],
  description: "Equipo aficionado de fútbol 7 de Salamanca.",
  sport: "Fútbol 7",
  url: `${SITE_URL}/club`,
  sameAs: [CLUB.instagram],
  logo: LOGO,
  image: LOGO,
  // 4.52.1 · El campo donde juega, enlazado con su ficha de Google Maps (la que ya existe: no se crea otra)
  location: HOME_GROUND,
};

/**
 * 5.17.0 · El sitio entero: de aquí saca Google el nombre que pone encima de cada resultado.
 * 5.21.2 · Con la dirección como último nombre alternativo, que es lo que pide Google para cuando duda del nombre: si no,
 * al colgar de vercel.app ponía «Vercel».
 */
export const SITE_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Rayo Vallecañas",
  alternateName: ["Rayo Vallecanas", "Rayo Vallecañas F7", new URL(SITE_URL).host],
  url: `${SITE_URL}/`,
  inLanguage: "es-ES",
  publisher: { "@id": CLUB_ID },
};

/** La web de La Voz del Rayo. */
export const NEWS_SITE_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: `${NEWS_NAME} · Rayo Vallecañas`,
  url: `${SITE_URL}/noticias`,
  inLanguage: "es-ES",
  publisher: { "@id": CLUB_ID },
};

type CardForLd = Pick<Article, "id" | "title" | "summary" | "body" | "byline" | "published_at" | "updated_at">;

/** Una noticia: titular, entradilla, fechas, imagen y quién la firma. */
export function articleLd(a: CardForLd) {
  const url = `${SITE_URL}/noticias/${a.id}`;
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    // Google corta el titular a 110 caracteres
    headline: a.title.length > 110 ? a.title.slice(0, 109) + "…" : a.title,
    description: teaser(a, 200),
    image: [`${url}/opengraph-image`],
    datePublished: a.published_at ?? undefined,
    dateModified: a.updated_at ?? a.published_at ?? undefined,
    inLanguage: "es-ES",
    author: { "@type": "Organization", name: a.byline || NEWS_NAME, url: `${SITE_URL}/noticias` },
    publisher: {
      "@type": "Organization",
      name: "Rayo Vallecañas",
      logo: { "@type": "ImageObject", url: LOGO },
    },
    isPartOf: { "@type": "WebSite", name: `${NEWS_NAME} · Rayo Vallecañas`, url: `${SITE_URL}/noticias` },
  };
}
