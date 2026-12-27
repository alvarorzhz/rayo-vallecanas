import { Cross, Flame, Plane } from "lucide-react";
import { Jersey } from "@/components/squad/jersey";
import { LegendCard } from "@/components/squad/legend-card";
import type { Disfraz } from "@/components/squad/disfraces";
import { Bolt } from "@/components/squad/secret-card";
import { LINE_TONE, POSITION_LABEL, STAT_LABEL, cardStats, lineOf, shirtName, type RosterEntry } from "@/lib/plantilla/squad";

/** Brazalete de capitán (C) o de segundo capitán (2C). */
export function Armband({ kind, className = "" }: { kind: "captain" | "vice" | null; className?: string }) {
  if (!kind) return null;
  return (
    <span title={kind === "captain" ? "Capitán" : "Segundo capitán"}
      className={`sport inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-rojo px-1 text-xs font-black text-white shadow ring-1 ring-black/20 ${className}`}>
      {kind === "captain" ? "C" : "2C"}
    </span>
  );
}

export function PositionChip({ code, long = false }: { code: string; long?: boolean }) {
  const tone = LINE_TONE[lineOf(code)];
  return (
    <span title={POSITION_LABEL[code]} className={`sport inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-black ${tone.chip}`}>
      {code}
      {long && <span className="ml-1.5 font-bold normal-case not-italic opacity-90 [font-family:var(--font-sans)]">{POSITION_LABEL[code]}</span>}
    </span>
  );
}

// Silueta del cromo: esquinas superiores recortadas y punta abajo
const SHAPE = "polygon(12% 0, 88% 0, 100% 7%, 100% 89%, 50% 100%, 0 89%, 0 7%)";

/**
 * Cromo de jugador al estilo de los juegos de fútbol: foto grande, dorsal y posición
 * en pequeño arriba a la izquierda, nombre y seis estadísticas de la temporada.
 * Dorado si está disponible; plateado si está lesionado o de baja.
 * «En forma» (rojo y negro, letras doradas): el MVP de la última jornada, si está disponible.
 */
/** Tarjeta roja pequeña de sancionado (4.38.4): el número son los partidos que le quedan. */
export function SuspendedCard({ left, lg = false }: { left: number; lg?: boolean }) {
  return (
    <span title={`Sancionado: ${left === 1 ? "le queda 1 partido" : `le quedan ${left} partidos`}`} aria-label="Sancionado"
      className={`sport flex items-center justify-center rounded-[3px] rojo-fijo bg-rojo font-black leading-none text-white shadow ring-1 ring-white/80 rotate-6 ${lg ? "h-8 w-6 text-sm" : "h-5 w-3.5 text-[11px]"}`}>
      {left}
    </span>
  );
}

/**
 * 5.3.0 · Cinta de los 10, 50 y 100 partidos: medalla dorada con la cifra y dos cintas.
 * Rojo a los 10, negro a los 50 y rojo y negro a los 100.
 */
export function RibbonMedal({ step, lg = false, className = "" }: { step: number; lg?: boolean; className?: string }) {
  const tails = step >= 100 ? ["#d20d17", "#080808"] : step >= 50 ? ["#080808", "#080808"] : ["#d20d17", "#d20d17"];
  const w = lg ? 40 : 24;
  return (
    <span title={`Club de los ${step}: ${step} partidos con el Rayo`} aria-label={`Club de los ${step}`}
      className={`siempre-claro relative inline-block shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] ${className}`} style={{ width: w, height: w * 1.25 }}>
      <svg viewBox="0 0 40 50" width={w} height={w * 1.25} aria-hidden className="absolute inset-0">
        <path d="M11 24 L5 48 L12 43 L17 49 L21 27 Z" fill={tails[0]} />
        <path d="M29 24 L35 48 L28 43 L23 49 L19 27 Z" fill={tails[1]} />
      </svg>
      {/* Medalla (sin degradados SVG con id: hay muchos cromos en la misma pantalla) */}
      <span className="absolute left-[7.5%] top-0 flex aspect-square w-[85%] items-center justify-center rounded-full bg-[linear-gradient(135deg,#fbeaa6_0%,#e3c255_45%,#a8821a_100%)] ring-[1.5px] ring-negro">
        <span className="absolute inset-[14%] rounded-full border border-dashed border-[#8a6a12]/70" />
        <span className={`sport relative font-black leading-none text-negro ${lg ? (step >= 100 ? "text-[13px]" : "text-base") : (step >= 100 ? "text-[8px]" : "text-[10px]")}`}>{step}</span>
      </span>
    </span>
  );
}

/** 5.13.0 · Bota de oro: bota dorada sobre medalla negra, para que se lea encima del cromo dorado. */
export function BootMedal({ lg = false, className = "" }: { lg?: boolean; className?: string }) {
  const w = lg ? 40 : 28;
  return (
    <span role="img" title="Bota de oro: máximo goleador de la temporada" aria-label="Bota de oro"
      className={`siempre-claro relative inline-block shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] ${className}`} style={{ width: w, height: w }}>
      <svg viewBox="0 0 44 44" width={w} height={w} aria-hidden>
        <circle cx="22" cy="22" r="21" fill="#080808" />
        <circle cx="22" cy="22" r="19.5" fill="none" stroke="#e3c255" strokeWidth="2" />
        {/* Bota de fútbol baja, con la puntera a la derecha y algo levantada */}
        <g transform="rotate(-14 22 22)">
          <path d="M7.5 16.5 Q9.5 14.6 11.8 16.4 Q14.5 18.4 17.4 15.4 L19.4 14 Q23.5 19.6 29.5 21 Q36.8 22.4 37 27.6 Q37 28.6 36 28.6 L9 28.6 Q7.6 28.6 7.5 27 Q6.4 21.5 7.5 16.5 Z" fill="#f0d061" />
          <path d="M7.4 25.8 H36.7 Q37.2 28.6 36 28.6 H9 Q7.5 28.6 7.4 25.8 Z" fill="#b8901f" />
          <path d="M18.6 19.2 L21.4 16.8 M21.4 21.4 L24 18.9 M24.6 23 L27 20.4" stroke="#080808" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M9.6 29.2 h3.2 l-.5 3 h-2.2 Z M14.6 29.2 h3.2 l-.5 3 h-2.2 Z M25.4 29.2 h3.2 l-.5 3 h-2.2 Z M30.6 29.2 h3.2 l-.5 3 h-2.2 Z" fill="#fbeaa6" />
        </g>
      </svg>
    </span>
  );
}

export function FutCard({ entry, size = "sm", form = false, suspended, ribbon, boot = false, black = false, disfraz }: { disfraz?: Disfraz; entry: RosterEntry; size?: "sm" | "lg"; form?: boolean; suspended?: number; ribbon?: number | null; boot?: boolean; black?: boolean }) {
  const { player: p } = entry;
  const line = lineOf(entry.position);
  const lg = size === "lg";
  // 5.14.0 · El Rayo Negro manda sobre la plata y sobre «En forma» (sus señales, lesión o MVP, se siguen viendo)
  const silver = entry.status !== "active" && !black;
  const inForm = form && entry.status === "active";
  // 5.44.0 · En Carnaval manda el disfraz (lib/fiestas/carnaval.ts); lesión, brazalete, sanción y «En forma» se siguen viendo
  const hot = disfraz ? disfraz.dark : black || inForm; // cara oscura con letras doradas
  const stats = cardStats(line);
  const face = black
    ? "bg-[radial-gradient(circle_at_58%_30%,#3a2f10_0%,#121008_48%,#050505_100%)]"
    : silver
    ? "bg-[linear-gradient(160deg,#f4f4f4_0%,#c9ccd1_42%,#9aa0a8_100%)]"
    : hot
      ? "bg-[linear-gradient(160deg,#5a0a10_0%,#1a0405_45%,#080808_70%,#3b0609_100%)]"
      : "bg-[linear-gradient(160deg,#fbeaa6_0%,#e3c255_38%,#b8901f_100%)]";
  const ink = hot ? "text-white" : "text-negro";
  const rule = hot ? "bg-dorado/50" : "bg-negro/25";
  return (
    // siempre-claro: el cromo lleva su propio color (oro, plata o «En forma»); de noche sus letras no pasan a claras
    <div className={`siempre-claro relative w-full ${entry.status === "left" ? "grayscale" : ""}`} style={{ aspectRatio: "0.72" }}>
      {/* Borde exterior oscuro y cara metálica */}
      <div className={`absolute inset-0 ${hot ? "bg-dorado" : "bg-negro"}`} style={{ clipPath: SHAPE, ...(disfraz && { background: disfraz.edge }) }} />
      <div className={`absolute inset-[3px] ${face} ${silver ? "" : "cromo-shine"}`} style={{ clipPath: SHAPE, ...(disfraz && { background: disfraz.face }) }}>
        {/* Brillo y franja del Rayo */}
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.55)_0_18%,transparent_18%_100%)] opacity-40" />
        {black && !disfraz && <Bolt className="rayo-negro absolute -top-[3%] left-[25%] h-[58%] text-dorado" />}
        {!disfraz && <span aria-hidden className={`absolute inset-0 ${black
          ? "bg-[linear-gradient(115deg,transparent_0_70%,rgba(213,175,50,0.9)_70%_78%,rgba(255,246,208,0.9)_78%_79%,transparent_79%)]"
          : "bg-[linear-gradient(115deg,transparent_0_70%,rgba(210,13,23,0.9)_70%_78%,rgba(8,8,8,0.85)_78%_80%,transparent_80%)]"} [mask-image:linear-gradient(to_bottom,black_0%,black_45%,transparent_58%)]`} />}
        <span aria-hidden className="absolute inset-x-[8%] top-[4%] h-[54%] rounded-[40%] bg-[radial-gradient(circle,rgba(255,255,255,0.45),transparent_65%)]" />

        {/* Dorsal y posición (en pequeño) */}
        <div className={`absolute z-10 flex flex-col items-center leading-none ${hot ? "text-dorado" : "text-negro"} ${lg ? "left-[9%] top-[9%]" : "left-[8%] top-[9%]"}`} style={disfraz?.dark ? { color: disfraz.accent } : undefined}>
          <span className={`sport font-black ${lg ? "text-3xl" : "text-[1.35rem] sm:text-2xl"}`}>{entry.number ?? "–"}</span>
          <span className={`sport font-black ${lg ? "mt-0.5 text-sm" : "mt-0.5 text-[11px] sm:text-xs"}`}>{entry.position}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" className={`${lg ? "mt-1.5 w-7" : "mt-1 w-[18px] sm:w-5"} drop-shadow`} />
          {/* Una sola distinción, la más importante: la Bota de oro va por delante de la cinta (las dos salen en la ficha) */}
          {boot ? <BootMedal lg={lg} className={lg ? "mt-2" : "mt-1"} /> : ribbon ? <RibbonMedal step={ribbon} lg={lg} className={lg ? "mt-2" : "mt-1"} /> : null}
        </div>
        <div className={`absolute z-10 flex flex-col items-end gap-1 ${lg ? "right-[9%]" : "right-[8%]"} ${disfraz && p.photo_url ? "top-[17%]" : "top-[9%]"}`}>
          {/* 4.34.0 · Día de los Inocentes: media 12 (solo se ve con html.rv-inocentes) */}
          <span aria-hidden className={`inocente-media sport flex-col items-center rounded-md bg-negro font-black leading-none text-dorado shadow ring-1 ring-dorado/60 ${lg ? "px-2 py-1 text-2xl" : "px-1 py-0.5 text-base"}`}>
            12<span className={lg ? "text-[11px]" : "text-[7px]"}>MED</span>
          </span>
          {inForm && (
            <span title="En forma: MVP de la última jornada"
              className={`sport anim-trophy flex items-center gap-0.5 rounded-md bg-dorado font-black uppercase text-negro shadow ring-1 ring-black/30 ${lg ? "px-1.5 py-0.5 text-xs" : "px-1 text-[10px] leading-4 sm:text-[11px]"}`}>
              <Flame size={lg ? 13 : 10} strokeWidth={3} />{disfraz ? <span className="sr-only">En forma</span> : " En forma"}
            </span>
          )}
          <Armband kind={entry.armband} className={lg ? "h-8 min-w-8 text-sm" : "h-5 min-w-5 text-[11px]"} />
          {!!suspended && <SuspendedCard left={suspended} lg={lg} />}
          {entry.status === "injured" && (
            <span title="Lesionado" className={`flex items-center justify-center rounded-full bg-white text-rojo shadow ${lg ? "h-8 w-8" : "h-5 w-5"}`}><Cross size={lg ? 18 : 12} strokeWidth={3} /></span>
          )}
          {entry.status === "away" && (
            <span title="Baja temporal" className={`flex items-center justify-center rounded-full bg-negro text-white shadow ${lg ? "h-8 w-8" : "h-5 w-5"}`}><Plane size={lg ? 16 : 11} /></span>
          )}
        </div>

        {/* Foto (o la camiseta con el dorsal si no hay foto) */}
        <div className={`absolute top-[5%] flex h-[53%] items-end justify-center ${p.photo_url ? "left-[24%] right-[7%]" : "inset-x-0"}`}>
          {p.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.photo_url} alt="" loading="lazy"
              className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" />
          ) : (
            <span className={`mb-[6%] ${hot ? "drop-shadow-[0_0_14px_rgba(213,175,50,0.7)]" : "drop-shadow-[0_8px_10px_rgba(0,0,0,0.35)]"}`}><Jersey number={entry.number} goalkeeper={line === "GK"} size={lg ? 120 : 74} /></span>
          )}
        </div>

        {/* Nombre */}
        <div className={`absolute inset-x-[6%] top-[57%] text-center ${ink}`}>
          <div className={`sport truncate font-black leading-none ${hot ? "text-dorado" : ""} ${lg ? "text-2xl" : "text-[0.95rem] sm:text-lg"}`} style={disfraz?.dark ? { color: disfraz.accent } : undefined}>{shirtName(p)}</div>
          <div className={`mx-auto mt-[3%] h-px w-[80%] ${rule}`} />
        </div>

        {/* Seis estadísticas en dos columnas */}
        <div className={`absolute inset-x-[14%] grid grid-cols-2 ${ink} ${lg ? "top-[67.5%] gap-x-4" : "top-[66%] gap-x-2"}`}>
          {[stats.slice(0, 3), stats.slice(3)].map((col, i) => (
            <div key={i} className={`${i === 0 ? `border-r ${hot ? "border-dorado/50" : "border-negro/25"} pr-[6%]` : "pl-[2%]"}`}>
              {col.map((k) => (
                <div key={k} className="flex items-baseline justify-center gap-1 leading-tight" title={STAT_LABEL[k].long}>
                  <span className={`sport font-black tabular-nums ${lg ? "text-lg/[1.2]" : "text-[0.8rem] sm:text-sm"}`}>{entry[k]}</span>
                  <span className={`font-bold opacity-70 ${lg ? "text-xs" : "text-[10px] sm:text-[11px]"}`}>{STAT_LABEL[k].short}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        {disfraz && <div className={`sport absolute inset-x-0 text-center font-black uppercase leading-none ${lg ? "top-[93.5%] text-[11px]" : "top-[92.5%] text-[9px]"}`} style={{ color: disfraz.accent }}>{disfraz.label}</div>}
      </div>
      {/* El gorro cuelga del marco y sobresale por arriba: la foto no se toca */}
      {disfraz && (
        <svg aria-hidden data-disfraz={disfraz.key} viewBox="0 -8 120 104" className="pointer-events-none absolute z-20 overflow-visible drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
          style={p.photo_url ? { width: "46%", left: "36%", top: "-13%", transform: "rotate(5deg)" } : { width: "42%", left: "29%", top: "1%", transform: "rotate(-3deg)" }}>
          {disfraz.hat}
        </svg>
      )}
    </div>
  );
}

/** Cromo enlazado a la ficha del jugador (con su cara Leyenda escondida). */
export function PlayerCard({ entry, href, index = 0, form = false, suspended, ribbon, boot = false, black = false, disfraz }: { disfraz?: Disfraz; entry: RosterEntry; href: string; index?: number; form?: boolean; suspended?: number; ribbon?: number | null; boot?: boolean; black?: boolean }) {
  const line = lineOf(entry.position);
  const legend = {
    name: shirtName(entry.player),
    number: entry.number,
    position: entry.position,
    photo: entry.player.photo_url,
    goalkeeper: line === "GK",
    stats: cardStats(line).map((k) => STAT_LABEL[k]),
  };
  return (
    <LegendCard href={href} legend={legend} style={{ animationDelay: `${Math.min(index, 16) * 55}ms`, ["--shine-delay" as string]: `${(index % 7) * 0.8}s` }}
      className="anim-deal group block drop-shadow-[0_10px_14px_rgba(0,0,0,0.28)] transition duration-200 hover:-translate-y-1 hover:drop-shadow-[0_16px_20px_rgba(210,13,23,0.35)] active:scale-[0.98]">
      <FutCard entry={entry} form={form} suspended={suspended} ribbon={ribbon} boot={boot} black={black} disfraz={disfraz} />
    </LegendCard>
  );
}
