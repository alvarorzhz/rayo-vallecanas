import { GalaLink } from "@/components/gala/gala-link";
import { AWARDS, closesText, justOpened, whenText } from "@/lib/temporada/rayos-oro";
import { untilLabel } from "@/lib/temporada/capsule";
import { Countdown } from "@/components/matches/countdown";
import type { GalaHome } from "@/lib/temporada/rayos-oro-server";

const Enter = () => <span className="mt-4 inline-block rounded-full bg-dorado px-6 py-2.5 text-base font-black text-negro">🎬 Ver la gala →</span>;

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
    <GalaLink opensAt={e.opens_at} open={stage === "open"}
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
    </GalaLink>
  );
}

/** 5.11.0 · El día de la gala: a lo grande, arriba del todo de Inicio. Antes de la hora, con cuenta atrás; después, con la entrada. */
export function RayosHero({ h }: { h: GalaHome }) {
  const { edition: e, stage } = h;
  const open = stage === "open";
  return (
    <GalaLink opensAt={e.opens_at} open={open} testId="gala-portada"
      className="ro-card group relative mb-6 block overflow-hidden rounded-3xl px-5 py-7 text-center text-white shadow-xl ring-2 ring-dorado/70 sm:py-9">
      <span aria-hidden className="md-light md-light-l" />
      <span aria-hidden className="md-light md-light-r" />
      <span className="relative block">
        <span aria-hidden className="ro-cup block text-6xl leading-none">🏆</span>
        <span className="mt-3 block text-xs font-bold uppercase tracking-[0.25em] text-dorado">{open ? "¡Se abre el telón!" : "Hoy, gala de fin de año"}</span>
        <span className="ro-gold sport mt-1 block text-5xl font-black uppercase italic leading-[0.9] sm:text-6xl">Rayos de Oro {e.year}</span>
        <span className="mx-auto mt-3 block max-w-sm text-sm text-white/85">
          {open ? "Don Rayo tiene los sobres: entra y mira si te llevas algo." : `Votación cerrada. Don Rayo abre los sobres ${closesText(e.opens_at)}.`}
        </span>
        {open
          ? <Enter />
          : <span className="mt-4 block"><Countdown to={e.opens_at} label="Cuenta atrás para la gala" done={<Enter />} /></span>}
        <span className="mt-3 block text-sm font-semibold text-white/85">🔊 Con sonido: quita el silencio del móvil y sube el volumen.</span>
      </span>
    </GalaLink>
  );
}
