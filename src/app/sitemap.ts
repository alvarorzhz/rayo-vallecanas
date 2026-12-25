import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/comun/site";
import { loadPublicList } from "@/lib/noticias/news-public";

// 4.52.0 · Se rehace como mucho cada hora; al publicar una noticia se renueva al momento (revalidatePath)
export const revalidate = 3600;

/** Mapa del sitio para Google: la web del club (con calendario, clasificación y «Juega con nosotros»), la portada de La Voz y cada noticia pública (solo las publicadas en abierto). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let items: Awaited<ReturnType<typeof loadPublicList>> = [];
  try {
    items = await loadPublicList(60);
  } catch {
    /* sin base de datos: solo la portada */
  }
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/club/partidos`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/club/clasificacion`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/club/juega`, changeFrequency: "yearly", priority: 0.8 },
    { url: `${SITE_URL}/noticias`, lastModified: items[0]?.updated_at ?? undefined, changeFrequency: "weekly", priority: 0.9 },
    ...items.map((a) => ({
      url: `${SITE_URL}/noticias/${a.id}`,
      lastModified: a.updated_at ?? a.published_at ?? undefined,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
