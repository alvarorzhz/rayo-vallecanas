import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { NEWS_NAME } from "@/lib/noticias/news";
import { fetchZoneDesk, zoneTitle } from "@/lib/noticias/mixed-zone-server";
import { fetchPlayerOptions } from "@/lib/noticias/news-queries";
import { fetchMatch } from "@/lib/partidos/match-queries";
import { shirtName } from "@/lib/plantilla/squad";
import { PageHeader } from "@/components/ui";
import { ZoneDesk } from "@/components/news/zone-desk";
import { askZone, dropZone, reviewZone } from "../../../zona-actions";

export const metadata: Metadata = { title: `Zona mixta · ${NEWS_NAME}` };

/** 5.42.0 · La redacción lleva la zona mixta de un partido: quién ha contestado, quitar, sacar a la web y preguntar a más. */
export default async function ZoneDeskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s.can("news", "create") && !s.can("news", "update")) redirect("/?error=permiso");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [m, rows, players] = await Promise.all([fetchMatch(supabase, id), fetchZoneDesk(supabase, id), fetchPlayerOptions(supabase)]);
  if (!m) notFound();
  const { data: article } = await supabase.from("news_articles").select("id, status").eq("match_id", id).eq("kind", "cronica").order("created_at", { ascending: false }).limit(1).maybeSingle<{ id: string; status: string }>();
  const asked = new Set(rows.map((r) => r.player.id));
  const score = m.goals_for == null ? null : m.is_home ? `Rayo ${m.goals_for}-${m.goals_against} ${m.rival.name}` : `${m.rival.name} ${m.goals_against}-${m.goals_for} Rayo`;
  return (
    <>
      <PageHeader title={zoneTitle(m)} subtitle={score ?? m.rival.name} back={{ href: "/la-voz", label: NEWS_NAME }} />
      <ZoneDesk rows={rows.map((r) => ({ id: r.id, name: shirtName(r.player), photo: r.player.photo_url, question: r.question, answer: r.answer, status: r.status, hidden: r.hidden, web: r.web, open: new Date(r.closes_at) > new Date() }))}
        matchId={id} canWeb={s.profile.role === "superadmin"} players={players.filter((p) => p.hasUser && !asked.has(p.id)).map((p) => ({ id: p.id, label: p.label }))}
        article={article ? { href: article.status === "published" ? `/la-voz/${article.id}#zona-mixta` : `/la-voz/${article.id}/editar`, published: article.status === "published" } : null}
        ask={askZone.bind(null, id)} drop={dropZone} review={reviewZone} />
    </>
  );
}
