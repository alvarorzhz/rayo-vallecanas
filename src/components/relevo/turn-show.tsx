"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Sparkles, X } from "lucide-react";
import { CalmLink as Link } from "@/components/calm-link";
import { Confetti } from "@/components/matches/matchday-fx";
import { Crest } from "@/components/matches/crest";
import { reducedMotion } from "@/components/fx/play";
import type { CierreData, EstrenoData, TurnData } from "@/lib/temporada/relevo";
import { Balance, delay, GoalRain, Lamps, MatchBox, Panel, Pitch, rainTime, ShirtBeat, Stars, Tunnel, Whistle, type PartProps } from "./parts";
import { Dia, DIA_TIMES, Fichaje, FICHAJE_TIMES, Gol, GOL_TIMES, Hito, HITO_TIMES } from "./personal";
import { Temporada, temporadaTimes, Vuelta, vueltaTimes } from "./temporada";
import "./relevo.css";

function timesOf(d: TurnData): number[] {
  switch (d.kind) {
    case "cierre": return cierreTimes(d);
    case "estreno": return ESTRENO_TIMES;
    case "temporada": return temporadaTimes(d);
    case "vuelta": return vueltaTimes(d);
    case "fichaje": return FICHAJE_TIMES;
    case "hito": return HITO_TIMES;
    case "gol": return GOL_TIMES;
    case "dia": return DIA_TIMES;
  }
}

function Scene({ data, ...p }: { data: TurnData } & Omit<PartProps<TurnData>, "d">) {
  switch (data.kind) {
    case "cierre": return <Cierre d={data} {...p} />;
    case "estreno": return <Estreno d={data} {...p} />;
    case "temporada": return <Temporada d={data} {...p} />;
    case "vuelta": return <Vuelta d={data} {...p} />;
    case "fichaje": return <Fichaje d={data} {...p} />;
    case "hito": return <Hito d={data} {...p} />;
    case "gol": return <Gol d={data} {...p} />;
    case "dia": return <Dia d={data} {...p} />;
  }
}

/**
 * 5.30.0 · El relevo entre ligas, a pantalla completa. El Apertura se cierra con todos sus goles entrando uno a uno en
 * la portería (con el nombre de quien lo metió) y, al salir, los focos del campo se apagan. La Clausura empieza justo
 * ahí, a oscuras: tu camiseta en el vestuario, el túnel y el campo, con los focos encendiéndose. Un toque salta al final;
 * con «reducir movimiento» se ve el final directamente.
 * 5.31.0 · También el fin y el principio de temporada (temporada.tsx) y las escenas de cada uno (personal.tsx).
 */
export function TurnShow({ data, onClose }: { data: TurnData; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const goodbye = useRef<(() => void) | null>(null);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const times = timesOf(data);
  const last = times.length;
  const done = step === last;

  useEffect(() => {
    if (reducedMotion()) { setStep(last); return; }
    let t = 0;
    times.forEach((ms, i) => { t += ms; timers.current.push(setTimeout(() => setStep(i + 1), t)); });
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La mañana de partido se va sola (con «reducir movimiento» se queda hasta que se cierra)
  const fleeting = data.kind === "dia";
  useEffect(() => { if (fleeting && done && !reducedMotion()) onClose(); }, [fleeting, done, onClose]);

  const skip = () => {
    if (leaving) return onClose();
     if (!done) { clear(); setStep(last); }
  };
  const leave = useCallback(() => {
    // El Apertura y la temporada se despiden apagando los focos
    if ((data.kind !== "cierre" && data.kind !== "temporada") || reducedMotion()) return onClose();
    setLeaving(true);
    goodbye.current = onClose;
    timers.current.push(setTimeout(onClose, data.kind === "temporada" ? 3400 : 1500));
  }, [data.kind, onClose]);

  // 5.31.2 · «Ver resumen» cambia de pantalla antes de que se apaguen los focos: se da por vista igual, o volvía a salir
  useEffect(() => () => goodbye.current?.(), []);

  useEffect(() => { (done ? main.current : stage.current)?.focus({ preventScroll: true }); }, [done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div ref={stage} tabIndex={-1} id="rv-relevo" role="dialog" aria-modal="true" aria-labelledby="relevo-title" data-paso={done ? "final" : step}
      className={`rl-stage ${fleeting ? "rl-fleeting" : ""} fixed inset-0 z-[70] overflow-hidden bg-[#080808] text-white outline-none ${leaving ? "rl-leaving" : ""}`} onClick={skip}>
      <Scene data={data} step={step} done={done} main={main} onLeave={leave} onClose={onClose} />
      <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Cerrar"
        className="absolute right-3 top-[calc(env(safe-area-inset-top)+2.75rem)] z-40 grid h-11 w-11 place-items-center rounded-full bg-black/50 text-white/80 ring-1 ring-white/15 hover:text-white">
        <X size={20} />
      </button>
      {!done && <p className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-30 text-center text-xs font-semibold text-white/80 drop-shadow-[0_1px_2px_#000]">Toca para saltar</p>}
      {leaving && <div aria-hidden className="rl-dark absolute inset-0 z-50 bg-black" />}
      {leaving && data.kind === "temporada" && <p className="rl-bye sport absolute inset-0 z-50 grid place-items-center text-center text-5xl font-black leading-[0.9]"><span>Hasta<br />septiembre</span></p>}
    </div>,
    document.body,
  );
}

// ───────────────────────── Se acabó el Apertura ─────────────────────────

const T_WHISTLE = 2300;
const T_CLIMB = 2500;
/** Escalar la tabla solo luce si se acaba en la mitad de arriba; si no, el puesto sale en el resumen y ya está. */
const climbs = (d: CierreData) => !!d.pos && d.pos.pos <= d.pos.total / 2;
const cierreTimes = (d: CierreData) => [T_WHISTLE, ...(d.gf ? [rainTime(d.gf)] : []), ...(climbs(d) ? [T_CLIMB] : [])];

function Cierre({ d, step, done, main, onLeave }: PartProps<CierreData>) {
  const goalStep = d.gf ? 1 : -1;
  const posStep = climbs(d) ? (d.gf ? 2 : 1) : -1;
  return (
    <>
      <div aria-hidden className="rl-night absolute inset-0" />
      <Lamps mode="on" />
      {step === 0 && !done && (
        <Whistle>Se acabó<br />el {d.league}</Whistle>
      )}
      {step === goalStep && !done && <GoalRain d={d} where={`en el ${d.league}`} />}
      {step === posStep && !done && d.pos && <Climb pos={d.pos.pos} total={d.pos.total} />}
      {done && (
        <Panel>
          {d.up && <Confetti pieces={70} />}
          <h2 id="relevo-title" className="rl-up sport text-5xl font-black leading-[0.86] sm:text-7xl">{d.up ? <>¡Hemos<br />subido!</> : <>Se acabó<br />el {d.league}</>}</h2>
          {d.division && <p className="rl-up mt-2 text-sm text-white/70" style={delay(1)}>{d.up ? `Fin del ${d.league} en ${d.division}` : d.division}</p>}
          <Balance d={d} lead={d.pos && (
            <div className="grid shrink-0 place-content-center bg-dorado px-4 min-[360px]:px-5 py-3 text-center text-negro">
              <span className="sport text-6xl font-black leading-[0.85]">{d.pos.pos}º</span>
              <span className="text-xs font-bold">de {d.pos.total}</span>
            </div>
          )} />
          {d.stars.length > 0 && <Stars list={d.stars} />}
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
        <ShirtBeat shirt={d.shirt}>{d.shirt ? <>{d.shirt.name},<br />te toca salir</> : <>El Rayo<br />vuelve a salir</>}</ShirtBeat>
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
          {d.match && <MatchBox m={d.match} label={d.match.first ? "Primer partido" : "Próximo partido"} />}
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

