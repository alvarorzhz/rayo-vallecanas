"use client";
import { CalendarDays, Shirt as ShirtIcon, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { CalmLink as Link } from "@/components/calm-link";
import { Jersey } from "@/components/squad/jersey";
import type { Award, TemporadaData, VueltaData } from "@/lib/temporada/relevo";
import { Balance, delay, GoalRain, Lamps, MatchBox, Panel, Pitch, rainTime, Stars, Title, Whistle, type PartProps } from "./parts";

/** 5.31.0 · El principio y el final de la temporada. */

const ghost = "btn flex-1 bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20";

// ───────────────────────── Se acabó la temporada ─────────────────────────

const T_AWARD = 1700;
export const temporadaTimes = (d: TemporadaData) => [2300, ...(d.gf ? [rainTime(d.gf)] : []), ...d.awards.map(() => T_AWARD)];

export function Temporada({ d, step, done, main, onLeave }: PartProps<TemporadaData>) {
  const first = d.gf ? 2 : 1;
  const award = done ? undefined : d.awards[step - first];
  return (
    <>
      <div aria-hidden className="rl-night absolute inset-0" />
      <Lamps mode="on" />
      {step === 0 && !done && <Whistle>Se acabó<br />la temporada</Whistle>}
      {step === 1 && d.gf > 0 && !done && <GoalRain d={d} where="esta temporada" />}
      {award && <AwardBeat key={award.label} a={award} />}
      {done && (
        <Panel>
          <Title>Temporada<br />{d.season}</Title>
          {d.leagues.some((l) => l.pos) && (
            <p className="rl-up mt-2 text-sm text-white/80" style={delay(1)}>{d.leagues.filter((l) => l.pos).map((l) => `${l.pos}º en ${/^(apertura|clausura)$/i.test(l.name) ? (/^a/i.test(l.name) ? "el " : "la ") : ""}${l.name}`).join(", ")}</p>
          )}
          <Balance d={d} />
          {d.awards.length > 0 && <Stars list={d.awards} />}
          {d.mine && <p className="rl-up mt-3 rounded-xl bg-rojo px-4 py-3 text-sm leading-snug" style={delay(4)}><b>Tu año, {d.mine.name}:</b> {d.mine.text}.</p>}
          <div className="rl-up mt-5 flex gap-2" style={delay(5)}>
            <Link href={d.href} onClick={onLeave} className={ghost}><Sparkles size={16} /> Ver resumen</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">Apagar los focos</button>
          </div>
        </Panel>
      )}
    </>
  );
}

/** Un premio: la camiseta de quien lo gana sube al cajón dorado. */
function AwardBeat({ a }: { a: Award }) {
  return (
    <div className="absolute inset-0 grid place-items-center px-5 text-center">
      <div className="w-full max-w-sm">
        <p className="rl-up text-lg font-bold text-white/85">{a.label}</p>
        <div className="mt-6 flex h-36 items-end justify-center">
          {a.shirts.map((s, i) => <span key={i} className="rl-rise -mx-2" style={{ animationDelay: `${0.12 + i * 0.1}s` }}><Jersey number={s.number} goalkeeper={s.gk} size={a.shirts.length > 1 ? 112 : 150} /></span>)}
        </div>
        <div className="rl-podium relative bg-dorado px-4 pb-6 pt-5 text-negro">
          <p className="sport text-4xl font-black leading-[0.95]">{a.name}</p>
          <p className="mt-1 font-bold">{a.value}</p>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Vuelve el Rayo ─────────────────────────

const T_DOORS = 2800;
const T_SIGNING = 1100;
const walkStep = (n: number) => Math.max(260, Math.min(620, 7000 / Math.max(1, n)));
const slots = (d: VueltaData) => { const base = walkStep(d.squad.filter((p) => !p.signing).length); return d.squad.map((p) => (p.signing ? T_SIGNING : base)); };
export const vueltaTimes = (d: VueltaData) => [T_DOORS, slots(d).reduce((a, b) => a + b, 0) + 500];

export function Vuelta({ d, step, done, main, onLeave }: PartProps<VueltaData>) {
  return (
    <>
      <div aria-hidden className="rl-dusk absolute inset-0" />
      <Pitch dim={done} />
      <Lamps mode={step === 0 && !done ? "off" : done ? "on" : "power"} />
      {step === 0 && !done && (
        <div className="rl-doors absolute inset-0 z-20">
          <span aria-hidden className="rl-door rl-door-l" /><span aria-hidden className="rl-door rl-door-r" />
          <p className="rl-sign sport absolute inset-x-0 top-[24vh] text-center text-5xl font-black leading-[0.88] min-[360px]:text-6xl">Temporada<br />{d.season}</p>
        </div>
      )}
      {step === 1 && !done && <Parade d={d} />}
      {done && (
        <Panel>
          <Title>Vuelve<br />el Rayo</Title>
          <p className="rl-up mt-2 text-sm text-white/80" style={delay(1)}>{d.squad.length} en la plantilla {d.season}</p>
          <ul className="rl-up mt-4 flex flex-wrap gap-1.5" style={delay(1)}>
            {d.squad.map((p, i) => <li key={i} title={p.name} className={p.signing ? "rounded-lg bg-dorado/30 ring-1 ring-dorado" : ""}><Jersey number={p.number} goalkeeper={p.gk} size={40} /><span className="sr-only">{p.name}{p.signing && ", fichaje"}</span></li>)}
          </ul>
          {d.squad.some((p) => p.signing) && <p className="rl-up mt-2 text-xs text-white/80" style={delay(2)}>En dorado, los fichajes.</p>}
          {d.match && <MatchBox m={d.match} label="Próximo partido" i={3} />}
          <div className="rl-up mt-5 flex gap-2" style={delay(4)}>
            <Link href={d.match ? "/partidos" : "/plantilla"} onClick={onLeave} className={ghost}>{d.match ? <><CalendarDays size={16} /> Ver partidos</> : <><ShirtIcon size={16} /> Ver plantilla</>}</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">¡Vamos!</button>
          </div>
        </Panel>
      )}
    </>
  );
}

/** Salen uno a uno; los fichajes, al final y con más tiempo. */
function Parade({ d }: { d: VueltaData }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const at: number[] = [];
    slots(d).reduce((t, ms) => { at.push(t); return t + ms; }, 0);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.max(0, at.findLastIndex((t) => now - start >= t));
      setI(k);
      if (k < at.length - 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [d]);
  const p = d.squad[i];
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 pb-[6vh] text-center">
      <p className={`sport mb-4 rounded-md px-3 py-1 text-xl font-black ${p.signing ? "bg-dorado text-negro" : "invisible"}`}>Fichaje</p>
      <div key={i} className="rl-walkout">
        <div className="mx-auto w-fit drop-shadow-[0_14px_18px_rgba(0,0,0,0.55)]"><Jersey number={p.number} goalkeeper={p.gk} size={190} /></div>
        <p className="sport mt-3 text-5xl font-black leading-[0.9] drop-shadow-[0_4px_0_#080808]">{p.name}</p>
        {p.me && <p className="mx-auto mt-3 w-fit rounded-full bg-black/75 px-4 py-1 font-bold text-dorado">¡Ahí estás!</p>}
      </div>
    </div>
  );
}
