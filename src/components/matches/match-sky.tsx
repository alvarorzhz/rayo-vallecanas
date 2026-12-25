import type { SkyScene } from "@/lib/partidos/match-sky";

/**
 * 5.35.0 · La portada del partido, con el tiempo que va a hacer: llueve sobre el césped, la niebla se come los focos,
 * la helada blanquea la hierba, el viento mueve los banderines… Solo dibujo (aria-hidden): el dato está en su recuadro.
 * Todo se mueve con transform/opacity y se queda quieto con «reducir movimiento» (globals.css, .wx-*).
 */

/** Sitios fijos (nada de Math.random: el servidor y el móvil tienen que dibujar lo mismo). */
const STARS = [[8, 9], [17, 20], [27, 6], [36, 15], [47, 5], [58, 12], [66, 21], [73, 7], [91, 24], [12, 31], [95, 9], [41, 27]];
const DROPS = [[14, 12, 0], [34, 5, 0.7], [57, 14, 0.35], [78, 7, 1.05], [90, 16, 0.2], [24, 20, 0.9]];
const ICE = [[9, 10], [22, 17], [38, 7], [55, 15], [71, 9], [86, 18]];

/** Un banderín de córner, clavado en el césped. */
function CornerFlag({ side }: { side: "l" | "r" }) {
  return (
    <svg className={`wx-flag wx-flag-${side}`} viewBox="0 0 44 74" width="34" height="58">
      <line x1="6" y1="4" x2="6" y2="74" stroke="#f4f4f4" strokeWidth="3" strokeLinecap="round" />
      <path className="wx-cloth" d="M7.5 6 C 18 1, 26 12, 40 7 L 40 27 C 27 32, 18 21, 7.5 26 Z" fill="#d20d17" stroke="#d5af32" strokeWidth="1.5" />
    </svg>
  );
}

export function MatchSky({ s }: { s: SkyScene }) {
  const wet = s.kind === "rain" || s.kind === "storm";
  const cls = [
    "wx absolute inset-0 overflow-hidden", `wx-k-${s.kind}`, s.night ? "wx-night" : "wx-day",
    wet && "wx-wet", s.heavy && "wx-heavy", s.frost && "wx-frost", s.windy && "wx-windy", s.hot && "wx-hot",
  ].filter(Boolean).join(" ");
  return (
    <div aria-hidden className={cls}>
      <span className="wx-air" />
      {s.kind === "clear" && !s.night && <span className="wx-sun" />}
      {s.kind === "clear" && s.night && (
        <>
          <span className="wx-moon" />
          {STARS.map(([x, y], i) => <span key={i} className="wx-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 5) * 0.8}s` }} />)}
        </>
      )}
      {(s.kind === "cloud" || wet || s.kind === "snow") && <span className="wx-clouds" />}
      <span className="wx-grass">
        {s.kind === "clear" && !s.night && <span className="wx-shadows" />}
        {wet && DROPS.map(([x, y, d], i) => <span key={i} className="wx-ripple" style={{ left: `${x}%`, bottom: `${y}%`, animationDelay: `${d}s` }} />)}
        {s.frost && ICE.map(([x, y], i) => <span key={i} className="wx-ice" style={{ left: `${x}%`, bottom: `${y}%`, animationDelay: `${(i % 4) * 0.7}s` }} />)}
      </span>
      <CornerFlag side="l" />
      <CornerFlag side="r" />
      {wet && <span className="wx-fall"><span className="wx-rain wx-rain-far" /><span className="wx-rain wx-rain-near" /></span>}
      {s.kind === "snow" && <span className="wx-fall"><span className="wx-flakes wx-flakes-far" /><span className="wx-flakes wx-flakes-near" /></span>}
      {s.kind === "fog" && <><span className="wx-bank wx-bank-a" /><span className="wx-bank wx-bank-b" /></>}
      {s.windy && <span className="wx-gusts"><i /><i /><i /></span>}
      {s.kind === "storm" && <span className="wx-flash" />}
    </div>
  );
}
