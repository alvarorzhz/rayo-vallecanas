import { redirect } from "next/navigation";
import { AtSign } from "lucide-react";
import { JuegaForm } from "@/components/web/juega-form";
import { JsonLd } from "@/components/seo/json-ld";
import { CLUB } from "@/lib/comun/club";
import { breadcrumbLd } from "@/lib/partidos/club-web";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { webKind } from "@/lib/web/web-messages";
import { ClubShell } from "../club-shell";
import { clubMetadata } from "../club-data";
import "../club.css";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const metadata = clubMetadata("/club/juega", "Juega con nosotros",
  "¿Buscas equipo de fútbol 7 en Salamanca, un amistoso o un equipo al que patrocinar? Escribe al Rayo Vallecañas y te contestamos.");

/** 5.40.0 · «Juega con nosotros»: escribir al club para probar, pedir un amistoso o patrocinar. Llega a Gestión → Mensajes de la web. */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ para?: string }> }) {
  if ((await getPublicStatus()).public_closed) redirect("/mantenimiento");
  const { para } = await searchParams;
  return (
    <ClubShell path="/club/juega">
      <JsonLd data={[breadcrumbLd("Juega con nosotros", "/club/juega")]} />
      <main className="web-form">
        <div>
          <h1 className="sport web-form-tit">Juega con nosotros</h1>
          <p className="mt-3 max-w-[34em] text-[17px] leading-relaxed text-white/90">Escríbenos sin compromiso. Lo lee la gente que lleva el equipo y te contesta una persona.</p>
          <a href={CLUB.instagram} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-2 py-1 font-bold text-dorado underline underline-offset-4"><AtSign size={17} aria-hidden /> También por Instagram</a>
        </div>
        <JuegaForm initial={webKind(para)} />
      </main>
    </ClubShell>
  );
}
