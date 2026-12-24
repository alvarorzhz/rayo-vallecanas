"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Sparkles, X } from "lucide-react";
import { CalmLink as Link } from "@/components/calm-link";
import { Confetti } from "@/components/matches/matchday-fx";
import { Crest } from "@/components/matches/crest";
import { Jersey } from "@/components/squad/jersey";
import { Ball } from "@/components/home/season-loading";
import { reducedMotion } from "@/components/fx/play";
import type { CierreData, EstrenoData, TurnData } from "@/lib/temporada/relevo";
import "./relevo.css";

/**
 * 5.30.0 · El relevo entre ligas, a pantalla completa. El Apertura se cierra con todos sus goles entrando uno a uno en
 * la portería (con el nombre de quien lo metió) y, al salir, los focos del campo se apagan. La Clausura empieza justo
 * ahí, a oscuras: tu camiseta en el vestuario, el túnel y el campo, con los focos encendiéndose. Un toque salta al final;
 * con «reducir movimiento» se ve el final directamente.
 */
export function TurnShow({ data, onClose }: { data: TurnData; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const times = data.kind === "cierre" ? cierreTimes(data) : ESTRENO_TIMES;
  const last = times.length;
  const done = step === last;

  useEffect(() => {
    if (reducedMotion()) { setStep(last); return; }
    let t = 0;
    times.forEach((ms, i) => { t += ms; timers.current.push(setTimeout(() => setStep(i + 1), t)); });
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => { if (!done) { clear(); setStep(last); } };
  const leave = useCallback(() => {
    // El Apertura se despide apagando los focos
    if (data.kind === "estreno" || reducedMotion()) return onClose();
    setLeaving(true);
    timers.current.push(setTimeout(onClose, 1500));
  }, [data.kind, onClose]);

  useEffect(() => { (done ? main.current : stage.current)?.focus({ preventScroll: true }); }, [done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div ref={stage} tabIndex={-1} id="rv-relevo" role="dialog" aria-modal="true" aria-labelledby="relevo-title" data-paso={done ? "final" : step}
      className={`rl-stage fixed inset-0 z-[70] overflow-hidden bg-[#080808] text-white outline-none ${leaving ? "rl-leaving" : ""}`} onClick={skip}>
      {data.kind === "cierre"
        ? <Cierre d={data} step={step} done={done} main={main} onLeave={leave} onClose={onClose} />
        : <Estreno d={data} step={step} done={done} main={main} onLeave={leave} onClose={onClose} />}
      <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Cerrar"
        className="absolute right-3 top-[calc(env(safe-area-inset-top)+2.75rem)] z-40 grid h-11 w-11 place-items-center rounded-full bg-black/50 text-white/80 ring-1 ring-white/15 hover:text-white">
        <X size={20} />
      </button>
      {!done && <p className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-30 text-center text-xs font-semibold text-white/80 drop-shadow-[0_1px_2px_#000]">Toca para saltar</p>}
      {leaving && <div aria-hidden className="rl-dark absolute inset-0 z-50 bg-black" />}
    </div>,
    document.body,
  );
}

type PartProps<T> = { d: T; step: number; done: boolean; main: React.RefObject<HTMLButtonElement | null>; onLeave: () => void; onClose: () => void };

const LAMPS = 8;
/** La fila de focos de arriba: encendidos, apagados o encendiéndose uno a uno. */
function Lamps({ mode }: { mode: "on" | "off" | "power" }) {
  return (
    <div aria-hidden className={`rl-lamps rl-lamps-${mode} absolute inset-x-0 top-0 z-20 flex justify-center gap-[2.5vw] pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:gap-5`}>
      {Array.from({ length: LAMPS }, (_, i) => <span key={i} className="rl-lamp" style={{ ["--i" as string]: i }}><i /></span>)}
    </div>
  );
}

// ───────────────────────── Se acabó el Apertura ─────────────────────────

/** Balones que se dibujan como mucho; el contador llega siempre a los goles de verdad. */
const MAX_BALLS = 60;
const ballStep = (gf: number) => Math.max(75, Math.min(260, 4200 / Math.max(1, gf)));
const T_WHISTLE = 2300;
const T_CLIMB = 2500;
/** Escalar la tabla solo luce si se acaba en la mitad de arriba; si no, el puesto sale en el resumen y ya está. */
const climbs = (d: CierreData) => !!d.pos && d.pos.pos <= d.pos.total / 2;
const cierreTimes = (d: CierreData) => [T_WHISTLE, ...(d.gf ? [900 + d.gf * ballStep(d.gf) + 900] : []), ...(climbs(d) ? [T_CLIMB] : [])];

function Cierre({ d, step, done, main, onLeave }: PartProps<CierreData>) {
  const goalStep = d.gf ? 1 : -1;
  const posStep = climbs(d) ? (d.gf ? 2 : 1) : -1;
  return (
    <>
      <div aria-hidden className="rl-night absolute inset-0" />
      <Lamps mode="on" />
      {step === 0 && !done && (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <div>
            <div className="rl-whistle relative mx-auto mb-8 grid h-28 w-28 place-items-center" aria-hidden>
              {[0, 1, 2].map((i) => <span key={i} className="rl-wave" style={{ animationDelay: `${[0.15, 0.6, 1.05][i]}s`, animationDuration: i === 2 ? "1.2s" : "0.6s" }} />)}
              <WhistleArt />
            </div>
            <p className="rl-slam sport text-5xl min-[360px]:text-6xl font-black leading-[0.86] sm:text-8xl">Se acabó<br />el {d.league}</p>
          </div>
        </div>
      )}
      {step === goalStep && !done && <GoalRain d={d} />}
      {step === posStep && !done && d.pos && <Climb pos={d.pos.pos} total={d.pos.total} />}
      {done && (
        <Panel>
          {d.up && <Confetti pieces={70} />}
          <h2 id="relevo-title" className="rl-up sport text-5xl font-black leading-[0.86] sm:text-7xl">{d.up ? <>¡Hemos<br />subido!</> : <>Se acabó<br />el {d.league}</>}</h2>
          {d.division && <p className="rl-up mt-2 text-sm text-white/70" style={delay(1)}>{d.up ? `Fin del ${d.league} en ${d.division}` : d.division}</p>}
          <div className="rl-up mt-5 flex items-stretch overflow-hidden rounded-2xl bg-black/55 ring-1 ring-white/15" style={delay(2)}>
            {d.pos && (
              <div className="grid shrink-0 place-content-center bg-dorado px-4 min-[360px]:px-5 py-3 text-center text-negro">
                <span className="sport text-6xl font-black leading-[0.85]">{d.pos.pos}º</span>
                <span className="text-xs font-bold">de {d.pos.total}</span>
              </div>
            )}
            <dl className="grid min-w-0 flex-1 grid-cols-3 gap-y-2 px-1 py-3 min-[360px]:px-3 text-center">
              {([[d.W, "ganados"], [d.D, "empatados"], [d.L, "perdidos"]] as const).map(([v, l]) => (
                <div key={l} className="flex flex-col-reverse"><dt className="whitespace-nowrap text-[11px] text-white/70 min-[360px]:text-xs">{l}</dt><dd className="sport text-3xl font-black leading-none tabular-nums">{v}</dd></div>
              ))}
              <div className="col-span-3 border-t border-white/10 pt-2 text-sm"><dt className="sr-only">Goles</dt><dd><b>{d.gf}</b> goles a favor y <b>{d.ga}</b> en contra</dd></div>
            </dl>
          </div>
          {d.stars.length > 0 && (
            <dl className="rl-up mt-4 divide-y divide-white/10" style={delay(3)}>
              {d.stars.map((s) => (
                <div key={s.label} className="flex items-baseline gap-3 py-2">
                  <dt className="w-20 shrink-0 min-[360px]:w-28 text-xs text-white/70">{s.label}</dt>
                  <dd className="sport min-w-0 flex-1 text-xl font-black leading-tight">{s.name}</dd>
                  <dd className="shrink-0 text-sm font-bold text-dorado">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {d.mine && <p className="rl-up mt-3 rounded-xl bg-rojo px-4 py-3 text-sm leading-snug" style={delay(4)}><b>Lo tuyo, {d.mine.name}:</b> {d.mine.text}.</p>}
          <div className="rl-up mt-5 flex gap-2" style={delay(5)}>
            <Link href={d.href} onClick={onLeave} className="btn flex-1 bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"><Sparkles size={16} /> Ver resumen</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">Apagar los focos</button>
          </div>
        </Panel>
      )}
    </>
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

// Pseudoaleatorio estable
const rnd = (i: number, salt: number) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const PER_ROW = 13;

/** Todos los goles de la liga, uno detrás de otro, a la misma portería. */
function GoalRain({ d }: { d: CierreData }) {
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
      <p className="sport text-2xl font-black">{n === 1 ? "gol" : "goles"} en el {d.league}</p>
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

/** Del último puesto al nuestro, escalando la tabla. */
function Climb({ pos, total }: { pos: number; total: number }) {
  const rows = Array.from({ length: total }, (_, i) => i + 1);
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div aria-hidden className="rl-table" style={{ ["--up" as string]: total - pos, ["--total" as string]: total }}>
        <div className="rl-rows">{rows.map((r) => <span key={r} className={r === pos ? "rl-ours" : ""}>{r}</span>)}</div>
        <div className="rl-us">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" /><b className="sport">Rayo</b></div>
      </div>
      <p className="rl-pos sport absolute text-center font-black"><span className="block text-[11rem] leading-[0.8] text-dorado sm:text-[15rem]">{pos}º</span><span className="mt-3 block text-3xl">de {total}</span></p>
    </div>
  );
}

// ───────────────────────── Empieza la Clausura ─────────────────────────

const ESTRENO_TIMES = [2700, 2700, 3400];

function Estreno({ d, step, done, main, onLeave }: PartProps<EstrenoData>) {
  const title = /clausura/i.test(d.league) ? "la Clausura" : "la liga nueva";
  const pitch = step >= 2;
  return (
    <>
      {step === 0 && !done && (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <span aria-hidden className="rl-bulb absolute left-1/2 top-0" />
          <div className="relative">
            <div className="rl-shirt mx-auto w-fit">
              <span aria-hidden className="rl-hook" />
              {d.shirt ? <Jersey number={d.shirt.number} goalkeeper={d.shirt.gk} size={210} />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src="/escudo.png" alt="" className="w-40" />}
            </div>
            <p className="rl-up sport mt-8 text-4xl font-black leading-[0.9] sm:text-5xl" style={{ animationDelay: "0.9s" }}>{d.shirt ? <>{d.shirt.name},<br />te toca salir</> : <>El Rayo<br />vuelve a salir</>}</p>
          </div>
        </div>
      )}
      {step === 1 && !done && <Tunnel />}
      {pitch && (
        <>
          <div aria-hidden className="rl-dusk absolute inset-0" />
          <Pitch dim={done} />
          <Lamps mode={done && step === 3 ? "on" : "power"} />
        </>
      )}
      {step === 2 && !done && (
        <div className="absolute inset-0 flex flex-col items-center justify-start px-4 pt-[14vh] text-center">
          <p className="rl-slam sport text-5xl min-[360px]:text-6xl font-black leading-[0.86] sm:text-8xl">Empieza<br />{title}</p>
          {d.division && <p className="rl-up sport mt-4 text-2xl font-black text-dorado" style={{ animationDelay: "0.7s" }}>{d.division}</p>}
          <ul aria-hidden className="mt-[7vh] flex max-w-md flex-wrap items-end justify-center gap-x-3 gap-y-2">
            {d.rivals.slice(0, 18).map((r, i) => <li key={i} className="rl-drop" style={{ animationDelay: `${0.8 + i * 0.09}s` }}><Crest rival={r} size={46} /></li>)}
          </ul>
        </div>
      )}
      {done && (
        <Panel>
          <h2 id="relevo-title" className="rl-up sport text-5xl font-black leading-[0.86] sm:text-7xl">Empieza<br />{title}</h2>
          {d.division && <p className="rl-up mt-2 text-sm text-white/80" style={delay(1)}>{d.higher ? `Estrenamos categoría: ${d.division}` : d.division}</p>}
          {d.match && (
            <div className="rl-up mt-5 overflow-hidden rounded-2xl bg-black/65 ring-1 ring-white/15" style={delay(2)}>
              <p className="bg-dorado px-4 py-1.5 text-center text-sm font-bold text-negro">{d.match.first ? "Primer partido" : "Próximo partido"}</p>
              <div className="flex items-center justify-center gap-6 px-4 pt-4">
                {(d.match.home ? [null, d.match.rival] : [d.match.rival, null]).map((r, i) => (
                  <div key={i} className="grid min-w-0 flex-1 justify-items-center gap-2 text-center">
                    <Crest us={!r} rival={r} size={62} />
                    <span className="sport line-clamp-2 text-lg font-black leading-[0.95]">{r?.name ?? "Rayo Vallecañas"}</span>
                  </div>
                ))}
              </div>
              <p className="px-4 pb-4 pt-3 text-center text-sm text-white/85"><span className="block font-bold first-letter:uppercase">{d.match.when}</span>{d.match.venue}</p>
            </div>
          )}
          <div className="rl-up mt-4" style={delay(3)}>
            <p className="text-sm text-white/85">{d.games} {d.games === 1 ? "partido" : "partidos"} por delante.{(!d.match || d.match.first) && " Todos empezamos con cero puntos."}</p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Rivales">
              {d.rivals.slice(0, 18).map((r) => <li key={r.name} title={r.name}><Crest rival={r} size={30} /><span className="sr-only">{r.name}</span></li>)}
            </ul>
          </div>
          <div className="rl-up mt-5 flex gap-2" style={delay(4)}>
            <Link href="/partidos" onClick={onLeave} className="btn flex-1 bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"><CalendarDays size={16} /> Ver partidos</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">¡A por ella!</button>
          </div>
        </Panel>
      )}
    </>
  );
}

/** Del vestuario al campo: el túnel en 3D, con la luz del fondo cada vez más cerca. */
function Tunnel() {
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
function Pitch({ dim }: { dim: boolean }) {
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

const delay = (i: number) => ({ animationDelay: `${i * 110}ms` });

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rl-panel absolute inset-0 z-30 overflow-y-auto overscroll-contain" onClick={(e) => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+4rem)]">{children}</div>
    </div>
  );
}
