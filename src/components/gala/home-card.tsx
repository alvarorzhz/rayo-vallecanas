import { CalmLink as Link } from "@/components/calm-link";
import { AWARDS, justOpened, whenText } from "@/lib/temporada/rayos-oro";
import { untilLabel } from "@/lib/temporada/capsule";
import type { GalaHome } from "@/lib/temporada/rayos-oro-server";

/** 5.4.0 · Tarjeta de los Rayos de Oro (Inicio y Votaciones): lo que falta por votar, la espera o la gala. */
export function RayosCard({ h, className = "mb-6" }: { h: GalaHome; className?: string }) {
  const { edition: e, stage, mine, voters } = h;
  const total = AWARDS.length;
  const text = stage === "voting"
    ? mine === 0 ? `Vota los premios del vestuario. El ${whenText(e.opens_at)}, gala con Don Rayo.`
      : mine < total ? `Llevas ${mine} de ${total}. Se cierra el ${whenText(e.closes_at)}.`
      : `Ya has votado los ${total}. Gala: ${whenText(e.opens_at)}.`
    : stage === "counting" ? `Votación cerrada. Don Rayo tiene los sobres: se abren el ${whenText(e.opens_at)}.`
    : !justOpened(e) ? "Ya hay palmarés. Vuelve a ver la gala o comparte los premios."
    : "Se abre el telón. Don Rayo tiene los sobres: entra y mira si te llevas algo.";
  const cta = stage === "open" ? "Ver la gala" : stage === "counting" ? null : mine === 0 ? "Votar" : mine < total ? "Seguir votando" : "Ver mis votos";
  return (
    <Link href={stage === "open" ? "/votaciones/rayos-de-oro/gala" : "/votaciones/rayos-de-oro"}
      className={`ro-card group relative block overflow-hidden rounded-2xl p-4 text-white shadow-lg ring-1 ring-dorado/60 transition hover:shadow-xl ${className}`}>
      <span aria-hidden className="ro-cup absolute bottom-3 right-4 text-6xl">🏆</span>
      <span className="relative block pr-20">
        <span className="block text-xs font-bold uppercase tracking-[0.15em] text-dorado">{justOpened(e) ? "¡Empieza la gala!" : "Gala de fin de año"}</span>
        <span className="sport block text-3xl font-black leading-tight">Rayos de <span className="text-dorado">Oro</span> {e.year}</span>
        <span className="mt-0.5 block text-sm text-white/85">{text}</span>
      </span>
      {stage === "voting" && (
        <span aria-hidden className="relative mt-3 flex max-w-[70%] gap-1">{AWARDS.map((a, i) => <span key={a.key} className={`h-1.5 flex-1 rounded-full ${i < mine ? "bg-dorado" : "bg-white/20"}`} />)}</span>
      )}
      <span className="relative mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        {cta && <span className="rounded-full bg-dorado px-4 py-1.5 text-sm font-black text-negro">{cta} →</span>}
        {stage === "voting" && <span className="text-xs text-white/75">{untilLabel(e.closes_at)}{voters > 1 ? ` · ya han votado ${voters}` : ""}</span>}
      </span>
    </Link>
  );
}
