import "server-only";
import { revalidatePath } from "next/cache";
import { refreshHeader } from "@/lib/sistema/header-cache";

/** Pone al día todo lo que enseña noticias: La Voz, Inicio, las públicas y el mapa del sitio. */
export function refreshNews(id?: string) {
  refreshHeader(); // 4.56.0 · cabecera común (sello de La Voz, fichajes nuevos)
  revalidatePath("/la-voz", "layout");
  if (id) revalidatePath(`/la-voz/${id}`);
  revalidatePath("/");
  // 4.38.3 · Las noticias públicas se guardan hechas unos minutos: cualquier cambio las renueva al momento
  revalidatePath("/noticias", "layout");
  // 4.52.0 · y el mapa del sitio para Google (entra o sale la noticia)
  revalidatePath("/sitemap.xml");
}
