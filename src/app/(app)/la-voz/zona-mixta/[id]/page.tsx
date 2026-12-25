import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { NEWS_NAME } from "@/lib/noticias/news";
import { fetchZoneQuestion, zoneTitle } from "@/lib/noticias/mixed-zone-server";
import { shirtName } from "@/lib/plantilla/squad";
import { MastheadTitle } from "@/components/news/masthead";
import { ZoneAnswer } from "@/components/news/zone-answer";
import { answerZone } from "../../zona-actions";

export const metadata: Metadata = { title: `Zona mixta · ${NEWS_NAME}` };

/** 5.42.0 · El jugador, delante del micrófono: una pregunta y una frase. Solo ve la suya (la base de datos lo filtra). */
export default async function ZonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  const z = await fetchZoneQuestion(await createClient(), id);
  if (!z) notFound();
  return (
    <div className="siempre-claro -mx-4 -mt-5 sm:mx-auto sm:mt-0 sm:max-w-lg sm:overflow-hidden sm:rounded-2xl">
      <div className="masthead sm"><MastheadTitle /></div>
      <ZoneAnswer key={`${z.status}-${z.answer}`} action={answerZone.bind(null, id)} name={shirtName(z.player)} photo={z.player.photo_url} label={zoneTitle(z.match)}
        question={z.question} answer={z.answer} status={z.status} mine={z.player.user_id === s.user.id} open={new Date(z.closes_at) > new Date()} />
    </div>
  );
}
