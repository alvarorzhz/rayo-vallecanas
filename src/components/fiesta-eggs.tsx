"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { fiestaDe, fiestaForzada, madridParts, type Adorno, type DiaFiesta } from "@/lib/fiestas/fiestas";
import { hash } from "@/lib/fiestas/absurdo-texto";

/*
 * 4.34.0 · Piezas de los días señalados (sorpresa: no sale en Novedades).
 * - Adornos nuevos del escudo (corona de Reyes, monigote de Inocentes, calabaza, hornazo…).
 * - Día de los Inocentes: monigote pegado al escudo, cromos con media 12 y el Rayo líder en la clasificación.
 *   Al tocar el monigote o la tabla: «¡Inocente!» y vuelve todo a la normalidad.
 * - La rana de la Universidad de Salamanca: cada día escondida en un rincón distinto de la app.
 */

export const FIESTA_KEY = "rv-fiesta";
const INOCENTE_EVENT = "rv-inocente";
const RANA_KEY = "rv-ranas";
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** El día señalado de hoy (o el forzado con ?fiesta=…, que se guarda en la pestaña y en una cookie para el servidor). */
export function useFiesta(): DiaFiesta | null {
  const [f, setF] = useState<DiaFiesta | null>(null);
  useEffect(() => {
    let forced: string | null = null;
    try {
      const q = new URLSearchParams(location.search).get("fiesta");
      if (q === "off") {
        sessionStorage.removeItem(FIESTA_KEY);
        document.cookie = `${FIESTA_KEY}=; path=/; max-age=0`;
      } else if (q) {
        sessionStorage.setItem(FIESTA_KEY, q);
        document.cookie = `${FIESTA_KEY}=${encodeURIComponent(q)}; path=/; samesite=lax`;
      }
      forced = sessionStorage.getItem(FIESTA_KEY);
    } catch {}
    const now = new Date();
    setF(fiestaForzada(forced, now) ?? fiestaDe(now));
  }, []);
  return f;
}

const inocenteKey = (year: number) => `rv-inocente-${year}`;

/** ¿Siguen activas las bromas del Día de los Inocentes? Hasta que se descubre el pastel. */
export function useInocentes(): boolean {
  const fiesta = useFiesta();
  const [seen, setSeen] = useState(false);
  const on = !!fiesta?.adornos.includes("monigote");
  useEffect(() => {
    if (!on || !fiesta) return;
    try {
      const store = sessionStorage.getItem(FIESTA_KEY) ? sessionStorage : localStorage;
      if (store.getItem(inocenteKey(fiesta.year))) setSeen(true);
    } catch {}
    const off = () => setSeen(true);
    window.addEventListener(INOCENTE_EVENT, off);
    return () => window.removeEventListener(INOCENTE_EVENT, off);
  }, [on, fiesta]);
  return on && !seen;
}

/** Descubre las bromas: se apagan en todos los sitios y no vuelven ese día. */
export function revealInocentes(year: number) {
  try {
    const store = sessionStorage.getItem(FIESTA_KEY) ? sessionStorage : localStorage;
    store.setItem(inocenteKey(year), "1");
  } catch {}
  window.dispatchEvent(new Event(INOCENTE_EVENT));
}

const EMOJI: Partial<Record<Adorno, string>> = {
  corona: "👑", corazon: "❤️", calabaza: "🎃", hornazo: "🥧", flores: "🌸", gafas: "🕶️", hojas: "🍂", bufanda: "🧣",
};

/** Adornos 4.34.0 encima del escudo (el gorro, la purpurina y el gorro de dormir siguen en easter-eggs.tsx). */
export function CrestAdornos({ adornos, width, year }: { adornos: Adorno[]; width: number; year: number }) {
  const inocentes = useInocentes();
  const big = width > 40;
  return (
    <>
      {adornos.map((a) => {
        if (a === "monigote") return inocentes ? <Monigote key={a} size={width * 0.55} year={year} /> : null;
        if (a === "farolillos") return <Farolillos key={a} width={width} />;
        if (a === "antifaz") return <Antifaz key={a} width={width} />;
        if (a === "cotillon") return <PartyHat key={a} size={width * 0.62} />;
        const e = EMOJI[a];
        if (!e) return null;
        // Las gafas van en la cara del escudo; el resto, arriba a la derecha como el gorro
        const style: React.CSSProperties = a === "gafas"
          ? { left: "50%", top: "34%", transform: "translateX(-50%)", fontSize: width * 0.5 }
          : a === "bufanda"
            ? { left: "50%", bottom: -width * 0.12, transform: "translateX(-50%)", fontSize: width * 0.55 }
            : { right: -width * 0.22, top: -width * (big ? 0.28 : 0.32), transform: "rotate(14deg)", fontSize: width * 0.5 };
        return <span key={a} aria-hidden className="pointer-events-none absolute select-none leading-none drop-shadow" style={style}>{e}</span>;
      })}
    </>
  );
}

/** 5.44.0 · Carnaval: antifaz dorado sobre el escudo. */
function Antifaz({ width }: { width: number }) {
  return (
    <svg aria-hidden viewBox="0 0 60 34" width={width * 0.92} height={width * 0.52} className="pointer-events-none absolute drop-shadow"
      style={{ left: "50%", top: "20%", transform: "translateX(-50%) rotate(-6deg)" }}>
      <path d="M2 8 Q16 2 30 10 Q44 2 58 8 Q59 29 43 29 Q35 29 30 21 Q25 29 17 29 Q1 29 2 8 Z" fill="#D5AF32" stroke="#080808" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 15 Q17 10 25 18 Q21 23 16 23 Q9 22 9 15 Z M51 15 Q43 10 35 18 Q39 23 44 23 Q51 22 51 15 Z" fill="#080808" />
      <path d="M30 10 L26 2 L30 4.5 L34 2 Z" fill="#D20D17" stroke="#080808" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

function PartyHat({ size }: { size: number }) {
  return (
    <svg aria-hidden viewBox="0 0 30 36" width={size} height={size * 1.2} className="pointer-events-none absolute"
      style={{ left: "46%", top: -size * 0.95, transform: "rotate(16deg)" }}>
      <path d="M15 3 L27 33 L3 33 Z" fill="#D5AF32" stroke="#080808" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M9 18 L21 18 M6 26 L24 26" stroke="#D20D17" strokeWidth="3" />
      <circle cx="15" cy="3.5" r="3" fill="#D20D17" />
    </svg>
  );
}

function Farolillos({ width }: { width: number }) {
  const cols = ["#D20D17", "#D5AF32", "#ffffff", "#D20D17"];
  return (
    <svg aria-hidden viewBox="0 0 60 16" width={width * 1.5} height={width * 0.4} className="pointer-events-none absolute"
      style={{ left: "50%", top: -width * 0.3, transform: "translateX(-50%)" }}>
      <path d="M2 3 Q30 12 58 3" fill="none" stroke="#080808" strokeWidth="0.8" />
      {[10, 23, 37, 50].map((x, i) => (
        <g key={x} className="egg-twinkle" style={{ animationDelay: `${i * 0.4}s`, opacity: 1 }}>
          <ellipse cx={x} cy={i === 0 || i === 3 ? 9 : 11} rx="4" ry="4.5" fill={cols[i]} stroke="#080808" strokeWidth="0.6" />
        </g>
      ))}
    </svg>
  );
}

/** El monigote de papel pegado al escudo. Tocarlo descubre todas las bromas. */
function Monigote({ size, year }: { size: number; year: number }) {
  return (
    <button type="button" aria-label="¿Qué es esto que llevas pegado?"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        revealInocentes(year);
      }}
      className="absolute z-10 cursor-pointer" style={{ left: -size * 0.45, bottom: -size * 0.15, width: size, height: size * 1.25, transform: "rotate(-14deg)" }}>
      <svg aria-hidden viewBox="0 0 24 30" width="100%" height="100%" className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
        {/* Monigote de papel recortado, con su trocito de celo */}
        <path d="M12 1.5 a4.2 4.2 0 0 1 2.4 7.6 L20.5 10.5 a1.6 1.6 0 0 1 -0.6 3.1 L15 12.8 L15.6 18.5 L19.4 26.5 a1.7 1.7 0 0 1 -3 1.5 L12 21.5 L7.6 28 a1.7 1.7 0 0 1 -3 -1.5 L8.4 18.5 L9 12.8 L4.1 13.6 a1.6 1.6 0 0 1 -0.6 -3.1 L9.6 9.1 A4.2 4.2 0 0 1 12 1.5 Z"
          fill="#fffdf4" stroke="#D20D17" strokeWidth="0.9" strokeLinejoin="round" />
        <circle cx="10.6" cy="5.2" r="0.6" fill="#080808" /><circle cx="13.4" cy="5.2" r="0.6" fill="#080808" />
        <path d="M10.4 7 Q12 8.2 13.6 7" stroke="#080808" strokeWidth="0.6" fill="none" />
        <rect x="8.5" y="11" width="7" height="2.6" rx="0.4" fill="#D5AF32" opacity="0.75" transform="rotate(-8 12 12.3)" />
      </svg>
    </button>
  );
}

/** Aviso al descubrir la broma. */
export function InocenteToast() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(true);
    window.addEventListener(INOCENTE_EVENT, on);
    return () => window.removeEventListener(INOCENTE_EVENT, on);
  }, []);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), 9000);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[calc(var(--arriba)+4.5rem)] z-50 mx-auto max-w-sm lg:top-[calc(var(--arriba)+1.5rem)]">
      <div className="relative animate-pop rounded-2xl border-l-4 border-dorado bg-negro p-4 pr-10 text-white shadow-2xl ring-1 ring-dorado/50">
        <button onClick={() => setShow(false)} aria-label="Cerrar" className="absolute right-2 top-2 rounded-lg p-1 text-white/70 hover:text-white"><X size={18} /></button>
        <div className="flex items-start gap-3">
          <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">🎭</span>
          <div>
            <p className="sport text-xl font-black leading-tight text-dorado">¡Inocente, inocente!</p>
            <p className="mt-1 text-sm text-white/85">Hoy es 28 de diciembre: ni el fichaje bomba, ni el liderato, ni la media 12 de los cromos eran de verdad. Y llevabas un monigote pegado en el escudo.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Clase en la página mientras duran las bromas (los cromos enseñan su «media 12» con ella). */
export function InocentesClass() {
  const on = useInocentes();
  useEffect(() => {
    document.documentElement.classList.toggle("rv-inocentes", on);
    return () => document.documentElement.classList.remove("rv-inocentes");
  }, [on]);
  return null;
}

/** La clasificación del 28 de diciembre: el Rayo líder destacado. Al tocarla, la de verdad. */
export function InocentesSwap({ fake, children }: { fake: React.ReactNode; children: React.ReactNode }) {
  const on = useInocentes();
  const fiesta = useFiesta();
  if (!on || !fiesta) return <>{children}</>;
  return (
    <div role="button" tabIndex={0} aria-label="Clasificación" className="cursor-pointer"
      onClick={() => revealInocentes(fiesta.year)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && revealInocentes(fiesta.year)}>
      {fake}
    </div>
  );
}

/*
 * La rana de la Universidad de Salamanca: como en la fachada, hay que buscarla. Cada día está en una
 * pantalla y un rincón distintos. Quien la encuentra, suerte para el próximo partido. ?rana=1 la pone aquí.
 */
const RANA_PATHS = ["/", "/partidos", "/plantilla", "/perfil", "/novedades"];
const RANA_SPOTS: React.CSSProperties[] = [
  { left: 6, bottom: "calc(env(safe-area-inset-bottom) + 5.6rem)" },
  { right: 4, top: "38%" },
  { left: 2, top: "55%" },
  { right: 10, bottom: "calc(env(safe-area-inset-bottom) + 6.2rem)" },
  { left: "46%", bottom: "calc(env(safe-area-inset-bottom) + 5.3rem)" },
];
const SUERTE = [
  "Hoy no fallas ni un penalti.",
  "Este finde, al menos un caño.",
  "El próximo rebote cae a tus pies.",
  "El árbitro te mirará con buenos ojos (bueno, con ojos).",
  "Aprobado en fútbol 7, como los que encontraban la rana en la Universidad.",
];

export function RanaEgg() {
  const path = usePathname();
  const [today, setToday] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const [found, setFound] = useState<{ n: number; text: string } | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const { year, month, day } = madridParts(new Date());
    const d = `${year}-${month}-${day}`;
    setToday(d);
    try {
      const q = new URLSearchParams(location.search).get("rana");
      if (q) setForce(q !== "off");
      const v = JSON.parse(localStorage.getItem(RANA_KEY) ?? "{}") as { last?: string };
      if (v.last === d && !q) setGone(true);
    } catch {}
  }, []);

  useEffect(() => {
    if (!found) return;
    const t = setTimeout(() => setFound(null), 8000);
    return () => clearTimeout(t);
  }, [found]);

  if (!today) return null;
  const h = hash(`rana-${today}`);
  const where = RANA_PATHS[h % RANA_PATHS.length];
  const spot = RANA_SPOTS[(h >> 4) % RANA_SPOTS.length];
  const here = force || path === where;

  function catchIt() {
    let n = 1;
    try {
      const v = JSON.parse(localStorage.getItem(RANA_KEY) ?? "{}") as { n?: number; last?: string };
      n = (v.n ?? 0) + (v.last === today ? 0 : 1);
      localStorage.setItem(RANA_KEY, JSON.stringify({ n, last: today }));
    } catch {}
    try {
      navigator.vibrate?.(30);
    } catch {}
    setGone(true);
    setFound({ n, text: SUERTE[h % SUERTE.length] });
  }

  return (
    <>
      {here && !gone && (
        <button type="button" onClick={catchIt} aria-label="Una rana"
          className={`fixed z-30 select-none text-[17px] leading-none opacity-60 transition hover:opacity-100 ${reduced() ? "" : "egg-rana"}`} style={spot}>
          🐸
        </button>
      )}
      {found && (
        <div role="status" className="fixed inset-x-3 top-[calc(var(--arriba)+4.5rem)] z-50 mx-auto max-w-sm lg:top-[calc(var(--arriba)+1.5rem)]">
          <div className="relative animate-pop rounded-2xl border-l-4 border-green-500 bg-negro p-4 pr-10 text-white shadow-2xl ring-1 ring-dorado/50">
            <button onClick={() => setFound(null)} aria-label="Cerrar" className="absolute right-2 top-2 rounded-lg p-1 text-white/70 hover:text-white"><X size={18} /></button>
            <div className="flex items-start gap-3">
              <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">🐸</span>
              <div>
                <p className="sport text-xl font-black leading-tight text-dorado">¡Has encontrado la rana!</p>
                <p className="mt-1 text-sm text-white/85">Como en la fachada de la Universidad, trae suerte. {found.text}</p>
                <p className="mt-2 text-xs font-bold text-white/60">Ranas encontradas: {found.n}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
