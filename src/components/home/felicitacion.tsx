"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { SantaHat } from "@/components/easter-eggs";
import { ShareImageButton } from "@/components/matches/share-image";
import { FutCard } from "@/components/squad/player-card";
import type { RosterEntry } from "@/lib/plantilla/squad";

const COPOS = [[6, 12], [18, 70], [31, 24], [44, 86], [57, 8], [66, 52], [78, 20], [88, 74], [95, 38]];

/** 5.9.0 · Inicio, 24 y 25 de diciembre: la felicitación de cada uno con su cromo, para mandarla por WhatsApp. */
export function Felicitacion({ entry, year, frases, inicial }: { entry: RosterEntry; year: number; frases: string[]; inicial: number }) {
  const [n, setN] = useState(inicial);
  return (
    <section id="felicitacion" aria-label="Tu felicitación de Navidad" className="relative mb-6 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg ring-1 ring-dorado/50">
      {COPOS.map(([x, y]) => <span key={x} aria-hidden className="absolute text-xs text-white/30" style={{ left: `${x}%`, top: `${y}%` }}>❄</span>)}
      <div className="relative flex items-center gap-5">
        <div className="relative h-[167px] w-[120px] shrink-0">
          {/* A su tamaño normal y reducido: más pequeño, las estadísticas no caben en el cromo */}
          <div className="w-40 origin-top-left scale-75"><FutCard entry={entry} /></div>
          <SantaHat size={50} left="66%" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="sport text-xs font-black tracking-[0.2em] text-dorado">NAVIDAD {year}</p>
          <h2 className="sport text-2xl font-black leading-tight">Tu felicitación</h2>
          <p aria-live="polite" className="mt-1 min-h-[3.75rem] text-sm text-white/85">«{frases[n]}»</p>
          <button type="button" onClick={() => setN((n + 1) % frases.length)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-dorado">
            <RefreshCw size={15} /> Otra frase
          </button>
        </div>
      </div>
      {/* Con key: cada frase es otra imagen y no vale la que hubiera preparada */}
      <div className="relative mt-3">
        <ShareImageButton key={n} url={`/api/felicitacion/${n}`} name={`feliz-navidad-${year}`} title="Tu felicitación de Navidad" label="Ver y compartir" className="btn-primary w-full [&_svg]:text-white!" />
      </div>
    </section>
  );
}
