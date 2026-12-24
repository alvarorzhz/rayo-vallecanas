"use client";
import { useEffect, useState } from "react";
import { Crest } from "@/components/matches/crest";
import { Ball } from "@/components/home/season-loading";
import { Jersey } from "@/components/squad/jersey";
import type { SceneMatch, Shirt, Star } from "@/lib/temporada/relevo";

/** 5.31.0 · Las piezas que comparten las escenas: focos, silbato, portería, túnel, campo y panel final. */

export type PartProps<T> = { d: T; step: number; done: boolean; main: React.RefObject<HTMLButtonElement | null>; onLeave: () => void; onClose: () => void };

const LAMPS = 8;
/** La fila de focos de arriba: encendidos, apagados o encendiéndose uno a uno. */
export function Lamps({ mode }: { mode: "on" | "off" | "power" }) {
  return (
    <div aria-hidden className={`rl-lamps rl-lamps-${mode} absolute inset-x-0 top-0 z-20 flex justify-center gap-[2.5vw] pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:gap-5`}>
      {Array.from({ length: LAMPS }, (_, i) => <span key={i} className="rl-lamp" style={{ ["--i" as string]: i }}><i /></span>)}
    </div>
  );
}

/** Una camiseta colgada en el vestuario, a la luz de una bombilla. */
export function ShirtBeat({ shirt, children }: { shirt: Shirt | null; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center px-6 text-center">
      <span aria-hidden className="rl-bulb absolute left-1/2 top-0" />
      <div className="relative">
        <div className="rl-shirt mx-auto w-fit">
          <span aria-hidden className="rl-hook" />
          {shirt ? <Jersey number={shirt.number} goalkeeper={shirt.gk} size={210} />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src="/escudo.png" alt="" className="w-40" />}
        </div>
        <p className="rl-up sport mt-8 text-4xl font-black leading-[0.9] sm:text-5xl" style={{ animationDelay: "0.9s" }}>{children}</p>
      </div>
    </div>
  );
}

/** Título del panel final. */
export const Title = ({ children }: { children: React.ReactNode }) =>
  <h2 id="relevo-title" className="rl-up sport text-5xl font-black leading-[0.86] sm:text-7xl">{children}</h2>;

/** De 0 a `to` en `ms`, por el reloj. */
export function useCount(to: number, ms: number, wait = 0): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const start = performance.now() + wait;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.max(0, Math.min(to, Math.ceil(((now - start) / ms) * to)));
      setN(k);
      if (k < to) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, wait]);
  return n;
}

/** El árbitro pita el final. */
export function Whistle({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center px-6 text-center">
      <div>
        <div className="rl-whistle relative mx-auto mb-8 grid h-28 w-28 place-items-center" aria-hidden>
          {[0, 1, 2].map((i) => <span key={i} className="rl-wave" style={{ animationDelay: `${[0.15, 0.6, 1.05][i]}s`, animationDuration: i === 2 ? "1.2s" : "0.6s" }} />)}
          <WhistleArt />
        </div>
        <p className="rl-slam sport text-5xl min-[360px]:text-6xl font-black leading-[0.86] sm:text-8xl">{children}</p>
      </div>
    </div>
  );
}

function WhistleArt() {
  return (
    <svg viewBox="0 0 64 48" className="relative w-24">
      <path d="M24 10h36v11H45.6A18 18 0 1 1 24 10Z" fill="#d5af32" />
      <path d="M52 10h8v11h-8z" fill="#8f7116" />
      <circle cx="26" cy="28" r="8.5" fill="#080808" />
      <circle cx="28.5" cy="30" r="4" fill="#d20d17" className="rl-pea" />
      <path d="M8 22a4 4 0 1 1 1-6" fill="none" stroke="#fff" strokeWidth="2.4" />
    </svg>
  );
}

/** Balones que se dibujan como mucho; el contador llega siempre a los goles de verdad. */
const MAX_BALLS = 60;
export const ballStep = (gf: number) => Math.max(75, Math.min(260, 4200 / Math.max(1, gf)));
/** Lo que tarda en entrar todo. */
export const rainTime = (gf: number) => 900 + gf * ballStep(gf) + 900;

// Pseudoaleatorio estable
const rnd = (i: number, salt: number) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const PER_ROW = 13;

/** Todos los goles de la liga, uno detrás de otro, a la misma portería. */
export function GoalRain({ d, where }: { d: { gf: number; reel: string[] }; where: string }) {
  const every = ballStep(d.gf);
  const [n, setN] = useState(0);
  useEffect(() => {
    // Por el reloj y no contando vueltas: si el móvil va justo, el número no se queda atrás
    const start = performance.now() + 900;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.max(0, Math.min(d.gf, Math.floor((now - start) / every) + 1));
      setN(k);
      if (k < d.gf) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [d.gf, every]);
  const balls = Math.min(d.gf, MAX_BALLS);
  const who = n ? d.reel[n - 1] : "";
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 pb-10 pt-16">
      <p className="sport text-center text-[7.5rem] font-black leading-[0.8] tabular-nums sm:text-[10rem]">{n}</p>
      <p className="sport text-2xl font-black">{n === 1 ? "gol" : "goles"} {where}</p>
      <p className="sport mt-3 h-9 text-3xl font-black leading-none text-dorado">{who}</p>
      <div aria-hidden className="rl-goal relative mt-4 w-[min(92vw,30rem)]">
        <svg viewBox="0 0 300 138" className="rl-net absolute inset-0 h-full w-full overflow-visible" style={{ animationDuration: `${Math.max(every, 160)}ms`, animationIterationCount: Math.ceil((d.gf * every) / Math.max(every, 160)) }}>
          <defs>
            <pattern id="rl-mesh" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H11M0 0V11" stroke="#fff" strokeOpacity="0.4" strokeWidth="0.9" /></pattern>
          </defs>
          <path d="M8 8H292L272 128H28Z" fill="url(#rl-mesh)" />
          <path d="M8 8 28 128H272L292 8" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" />
        </svg>
        {Array.from({ length: balls }, (_, i) => {
          const at = 900 + (i * d.gf * every) / balls;
          const row = Math.floor(i / PER_ROW);
          return (
            <span key={i} className="rl-ball" style={{
              animationDelay: `${at - 420}ms`,
              ["--from" as string]: `${(rnd(i, 1) - 0.5) * 120}cqw`,
              ["--hx" as string]: `${10 + rnd(i, 2) * 74}cqw`, ["--hy" as string]: `${5 + rnd(i, 3) * 20}cqw`,
              ["--px" as string]: `${11 + ((i % PER_ROW) + (row % 2 ? 0.5 : 0)) * 5.7}cqw`, ["--py" as string]: `${36.6 - row * 4.6}cqw`,
              zIndex: 10 - row,
            }}><Ball className="h-full w-full" /></span>
          );
        })}
        <svg viewBox="0 0 300 138" className="absolute inset-0 z-20 h-full w-full overflow-visible"><path d="M8 134V8H292V134" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" /></svg>
      </div>
      <div aria-hidden className="rl-turf w-screen" />
    </div>
  );
}

/** Del vestuario al campo: el túnel en 3D, con la luz del fondo cada vez más cerca. */
export function Tunnel() {
  return (
    <div aria-hidden className="rl-tunnel absolute inset-0">
      <div className="rl-walk">
        <span className="rl-exit" />
        <span className="rl-plane rl-floor" /><span className="rl-plane rl-ceil" />
        <span className="rl-plane rl-wall-l" /><span className="rl-plane rl-wall-r" />
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className="rl-frame" style={{ ["--i" as string]: i }} />)}
      </div>
      <span className="rl-glare absolute inset-0" />
    </div>
  );
}

/** El campo de fútbol 7 desde la boca del túnel: las líneas se pintan solas. */
export function Pitch({ dim }: { dim: boolean }) {
  return (
    <div aria-hidden className={`rl-pitch absolute inset-x-0 bottom-0 ${dim ? "rl-pitch-dim" : ""}`}>
      <svg viewBox="0 0 300 420" preserveAspectRatio="none">
        <defs><pattern id="rl-grass" width="300" height="60" patternUnits="userSpaceOnUse"><rect width="300" height="60" fill="#2b8537" /><rect width="300" height="30" fill="#34963f" /></pattern></defs>
        <rect width="300" height="420" fill="url(#rl-grass)" />
        <g fill="none" stroke="#fff" strokeWidth="3" className="rl-chalk">
          <path pathLength="1" d="M20 14H280V406H20Z" />
          <path pathLength="1" d="M20 210H280" />
          <circle pathLength="1" cx="150" cy="210" r="42" />
          <path pathLength="1" d="M80 14V84H220V14" />
          <path pathLength="1" d="M80 406V336H220V406" />
        </g>
      </svg>
    </div>
  );
}

/** El partido que viene, con los dos escudos. */
export function MatchBox({ m, label, i = 2 }: { m: SceneMatch; label: string; i?: number }) {
  return (
      <div className="rl-up mt-5 overflow-hidden rounded-2xl bg-black/65 ring-1 ring-white/15" style={delay(i)}>
        <p className="bg-dorado px-4 py-1.5 text-center text-sm font-bold text-negro">{label}</p>
        <div className="flex items-center justify-center gap-6 px-4 pt-4">
          {(m.home ? [null, m.rival] : [m.rival, null]).map((r, i) => (
            <div key={i} className="grid min-w-0 flex-1 justify-items-center gap-2 text-center">
              <Crest us={!r} rival={r} size={62} />
              <span className="sport line-clamp-2 text-lg font-black leading-[0.95]">{r?.name ?? "Rayo Vallecañas"}</span>
            </div>
          ))}
        </div>
        <p className="px-4 pb-4 pt-3 text-center text-sm text-white/85"><span className="block font-bold first-letter:uppercase">{m.when}</span>{m.venue}</p>
      </div>
  );
}

/** Los primeros en cada cosa. */
export function Stars({ list, i = 3 }: { list: Star[]; i?: number }) {
  return (
    <dl className="rl-up mt-4 divide-y divide-white/10" style={delay(i)}>
      {list.map((s) => (
        <div key={s.label} className="flex items-baseline gap-3 py-2">
          <dt className="w-20 shrink-0 min-[360px]:w-28 text-xs text-white/70">{s.label}</dt>
          <dd className="sport min-w-0 flex-1 text-xl font-black leading-tight">{s.name}</dd>
          <dd className="shrink-0 text-sm font-bold text-dorado">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ganados, empatados, perdidos y goles, con un hueco dorado delante. */
export function Balance({ d, lead }: { d: { W: number; D: number; L: number; gf: number; ga: number }; lead?: React.ReactNode }) {
  return (
    <div className="rl-up mt-5 flex items-stretch overflow-hidden rounded-2xl bg-black/55 ring-1 ring-white/15" style={delay(2)}>
      {lead}
      <dl className="grid min-w-0 flex-1 grid-cols-3 gap-y-2 px-1 py-3 min-[360px]:px-3 text-center">
        {([[d.W, "ganados"], [d.D, "empatados"], [d.L, "perdidos"]] as const).map(([v, l]) => (
          <div key={l} className="flex flex-col-reverse"><dt className="whitespace-nowrap text-[11px] text-white/70 min-[360px]:text-xs">{l}</dt><dd className="sport text-3xl font-black leading-none tabular-nums">{v}</dd></div>
        ))}
        <div className="col-span-3 border-t border-white/10 pt-2 text-sm"><dt className="sr-only">Goles</dt><dd><b>{d.gf}</b> goles a favor y <b>{d.ga}</b> en contra</dd></div>
      </dl>
    </div>
  );
}

export const delay = (i: number) => ({ animationDelay: `${i * 110}ms` });

export function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rl-panel absolute inset-0 z-30 overflow-y-auto overscroll-contain" onClick={(e) => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+4rem)]">{children}</div>
    </div>
  );
}
