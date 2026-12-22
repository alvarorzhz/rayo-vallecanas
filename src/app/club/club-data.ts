import "server-only";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ClubSeason } from "@/lib/partidos/club-web";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createPublicClient } from "@/lib/supabase/public";

/** 5.18.0 · La temporada para la web del club, sin sesión. Con la app cerrada al público, a mantenimiento. */
export async function loadClubSeason(): Promise<ClubSeason> {
  if ((await getPublicStatus()).public_closed) redirect("/mantenimiento");
  const { data, error } = await createPublicClient().rpc("club_season_public");
  if (error) throw new Error(`Web del club: ${error.message}`);
  return data as ClubSeason;
}

/** Metadatos de una página de la web que sí sale en Google (además de aquí: next.config.ts, robots.ts y sitemap.ts). */
export function clubMetadata(url: string, title: string, description: string): Metadata {
  const full = `${title} · Rayo Vallecañas`;
  const images = [{ url: "/club/opengraph-image", width: 1200, height: 630, alt: "Rayo Vallecañas" }];
  return {
    title,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: { type: "website", url, title: full, description, siteName: "Rayo Vallecañas", locale: "es_ES", images },
    twitter: { card: "summary_large_image", title: full, description, images },
  };
}
