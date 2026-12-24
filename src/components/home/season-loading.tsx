/**
 * 4.57.0 · «Cargando la siguiente temporada» (o «la Clausura»): engranajes que giran y balones que
 * ruedan por la barra de carga. Solo SVG y CSS (clases .sl-* en globals.css), sin JavaScript;
 * con «reducir movimiento» se queda quieto.
 */

/** Contorno de un engranaje centrado en (0,0): dientes trapezoidales y agujero central. */
function gearPath(teeth: number, outer: number, inner: number, hole: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const at = (ang: number, r: number) => `${(Math.cos(ang) * r).toFixed(2)} ${(Math.sin(ang) * r).toFixed(2)}`;
    pts.push(at(a - step * 0.30, inner), at(a - step * 0.17, outer), at(a + step * 0.17, outer), at(a + step * 0.30, inner));
  }
  const ring = `M${pts.join(" L")} Z`;
  const holePath = `M${hole} 0 A${hole} ${hole} 0 1 0 ${-hole} 0 A${hole} ${hole} 0 1 0 ${hole} 0 Z`;
  return `${ring} ${holePath}`;
}

export function Ball({ className }: { className?: string }) {
  return (
    <svg viewBox="-10 -10 20 20" className={className} aria-hidden>
      <circle r="9.2" fill="#fff" stroke="#0b0b0b" strokeWidth="1" />
      <path d="M0 -3.6 L3.4 -1.1 L2.1 2.9 L-2.1 2.9 L-3.4 -1.1 Z" fill="#0b0b0b" />
      <path d="M0 -3.6 L0 -8.8 M3.4 -1.1 L8.3 -2.7 M2.1 2.9 L5.2 7.1 M-2.1 2.9 L-5.2 7.1 M-3.4 -1.1 L-8.3 -2.7" stroke="#0b0b0b" strokeWidth="1" />
    </svg>
  );
}

const STEPS = ["Engrasando los engranajes", "Inflando los balones", "Pintando las líneas del campo", "Lavando las equipaciones", "Preparando los cromos"];

export function SeasonLoading({ greeting, title, kind }: { greeting: string; title: string; kind: "season" | "league" }) {
  const big = gearPath(12, 46, 38, 13);
  const small = gearPath(8, 30, 23, 9);
  return (
    <section aria-label={`Cargando ${title}`} className="franja-datos relative mb-6 overflow-hidden rounded-3xl bg-negro p-6 text-white shadow-xl sm:p-8" data-testid="season-loading">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.10),transparent_55%)]" />
      <div className="relative flex items-center gap-4 sm:gap-6">
        {/* Los engranajes: el grande en dorado, el pequeño en rojo, engranados y girando al revés */}
        <svg viewBox="0 0 150 120" className="h-24 w-28 shrink-0 sm:h-28 sm:w-32" aria-hidden>
          <g transform="translate(52 62)">
            <g className="sl-gear"><path d={big} fill="#d4af37" fillRule="evenodd" /><circle r="4" fill="#0b0b0b" /></g>
          </g>
          <g transform="translate(115 34)">
            <g className="sl-gear-rev"><path d={small} fill="#d0101b" fillRule="evenodd" transform="rotate(22.5)" /><circle r="3" fill="#0b0b0b" /></g>
          </g>
          <g transform="translate(128 77)">
            <g className="sl-gear sl-small"><path d={gearPath(7, 20, 15, 6)} fill="#ffffff" fillOpacity="0.85" fillRule="evenodd" /></g>
          </g>
        </svg>
        <div className="min-w-0">
          <p className="sport text-sm font-bold tracking-[0.15em] text-dorado">{greeting}</p>
          <h1 className="sport text-3xl leading-[0.9] font-black sm:text-5xl">Cargando<br />{title}<span className="sl-dots" aria-hidden><span>.</span><span>.</span><span>.</span></span></h1>
          {/* Frases que van pasando, una detrás de otra (solo CSS) */}
          <p className="sl-steps relative mt-2 h-5 overflow-hidden text-sm text-white/70" aria-hidden>
            {STEPS.map((t, i) => <span key={t} style={{ animationDelay: `${i * 3}s` }}>{t}…</span>)}
          </p>
        </div>
      </div>
      {/* La barra de carga: el césped se llena y los balones ruedan por encima */}
      <div className="relative mt-6" aria-hidden>
        <div className="relative h-3 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
          <div className="sl-bar absolute inset-y-0 left-0 rounded-full bg-[repeating-linear-gradient(90deg,#2f8f3a_0_14px,#3aa646_14px_28px)]" />
        </div>
        <Ball className="sl-ball absolute -top-[7px] h-[26px] w-[26px]" />
        <Ball className="sl-ball sl-ball-2 absolute -top-[7px] h-[26px] w-[26px]" />
      </div>
      <p className="relative mt-4 text-sm text-white/75">
        {kind === "season"
          ? "Estamos preparando la nueva temporada. En cuanto haya partido, aquí lo verás."
          : "Se acabó el Apertura. En cuanto salgan los partidos de la Clausura, aquí los verás."}
      </p>
    </section>
  );
}
