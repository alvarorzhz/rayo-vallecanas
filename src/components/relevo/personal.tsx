"use client";
import { CalmLink as Link } from "@/components/calm-link";
import { Confetti } from "@/components/matches/matchday-fx";
import { Crest } from "@/components/matches/crest";
import { Jersey } from "@/components/squad/jersey";
import { Ball } from "@/components/home/season-loading";
import type { DiaData, FichajeData, GolData, HitoData } from "@/lib/temporada/relevo";
import { delay, Lamps, MatchBox, Panel, Pitch, ShirtBeat, Title, Tunnel, useCount, type PartProps } from "./parts";

/** 5.31.0 · Las escenas de cada uno: su primer día, sus 50 o 100 partidos, su primer gol y la mañana de partido. */

const ghost = "btn flex-1 bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20";

// ───────────────────────── El primer día de un fichaje ─────────────────────────

export const FICHAJE_TIMES = [2900, 2700, 4000];
/** Parejas del pasillo: de la más lejana a la más cercana. */
const PAIRS = 6;

export function Fichaje({ d, step, done, main, onLeave }: PartProps<FichajeData>) {
  return (
    <>
      {step === 0 && !done && <ShirtBeat shirt={d.shirt}>{d.name},<br />esta es la tuya</ShirtBeat>}
      {step === 1 && !done && <Tunnel />}
      {step >= 2 && (
        <>
          <div aria-hidden className="rl-dusk absolute inset-0" />
          <Pitch dim={done} />
          <Lamps mode={done ? "on" : "power"} />
        </>
      )}
      {step === 2 && !done && (
        <>
          <p className="rl-slam sport absolute inset-x-0 top-[14vh] px-4 text-center text-5xl font-black leading-[0.86] min-[360px]:text-6xl sm:text-8xl">Bienvenido<br />al Rayo</p>
          <Corridor d={d} />
        </>
      )}
      {done && (
        <Panel>
          <Title>Bienvenido<br />al Rayo</Title>
          <div className="rl-up mt-5 flex items-center gap-4" style={delay(1)}>
            <Jersey number={d.shirt.number} goalkeeper={d.shirt.gk} size={92} />
            <div className="min-w-0">
              <p className="sport text-3xl font-black leading-none">{d.name}</p>
              <p className="mt-1 text-sm text-white/80">{d.position}{d.shirt.number != null && `, con el ${d.shirt.number}`}</p>
              {d.mates.length > 0 && <p className="mt-0.5 text-sm text-white/80">Ya sois {d.mates.length + 1} en la plantilla</p>}
            </div>
          </div>
          {d.match && <MatchBox m={d.match} label="El próximo partido" />}
          <div className="rl-up mt-5 flex gap-2" style={delay(3)}>
            <Link href={d.href} onClick={onLeave} className={ghost}>Ver mi ficha</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">¡Aúpa Rayo!</button>
          </div>
        </Panel>
      )}
    </>
  );
}

/** El equipo hace el pasillo: dos filas de camisetas que se acercan. */
function Corridor({ d }: { d: FichajeData }) {
  const pairs = Math.min(PAIRS, Math.ceil(d.mates.length / 2));
  return (
    <div aria-hidden className="rl-corridor absolute inset-x-0 bottom-0">
      {d.mates.slice(0, pairs * 2).map((m, i) => {
        const near = pairs > 1 ? Math.floor(i / 2) / (pairs - 1) : 1;
        const k = near * near; // la perspectiva aprieta a los del fondo
        return (
          <span key={i} style={{ left: `${50 + (i % 2 ? 1 : -1) * (9 + k * 29)}%`, bottom: `${80 - k * 66}%`, zIndex: Math.round(k * 10), ["--s" as string]: 0.3 + k * 0.95, animationDelay: `${0.7 + near * 0.9 + (i % 2) * 0.08}s` }}>
            <span className="rl-clap" style={{ animationDelay: `${i * 0.11}s` }}><Jersey number={m.number} goalkeeper={m.gk} size={92} /></span>
          </span>
        );
      })}
    </div>
  );
}

// ───────────────────────── 50 y 100 partidos ─────────────────────────

const T_COUNT = 3600;
export const HITO_TIMES = [2900, T_COUNT + 900];
const FLYING = 44;

export function Hito({ d, step, done, main, onLeave }: PartProps<HitoData>) {
  return (
    <>
      <div aria-hidden className="rl-gold absolute inset-0" />
      {step === 0 && !done && (d.first ? (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <div>
            <p className="rl-up sport text-4xl font-black leading-[0.9] sm:text-5xl">{d.name},<br />¿te acuerdas?</p>
            <div className="rl-up mt-8 flex items-center justify-center gap-5" style={{ animationDelay: "0.7s" }}>
              <Crest rival={d.first.rival} size={92} />
            </div>
            <p className="rl-up mt-5 text-white/85" style={{ animationDelay: "1s" }}>Tu primer partido fue contra<br /><b className="sport text-2xl font-black text-white">{d.first.rival.name}</b></p>
            <p className="rl-up mt-1 text-sm text-white/75 first-letter:uppercase" style={{ animationDelay: "1.2s" }}>{d.first.when}</p>
          </div>
        </div>
      ) : <ShirtBeat shirt={d.shirt}>{d.name},<br />mira hasta dónde</ShirtBeat>)}
      {step === 1 && !done && <Flight d={d} />}
      {done && (
        <Panel>
          <Confetti pieces={70} />
          <div className="rl-up flex items-end gap-4">
            <p className="sport text-[9rem] font-black leading-[0.72] text-dorado">{d.step}</p>
            <Jersey number={d.shirt.number} goalkeeper={d.shirt.gk} size={84} />
          </div>
          <div className="mt-5"><Title>partidos<br />con el Rayo</Title></div>
          <p className="rl-up mt-3 text-white/85" style={delay(1)}>{d.pioneer ? `${d.name}, nadie había llegado antes a ${d.step}.` : `Gracias por cada uno, ${d.name}.`}</p>
          {d.stats.length > 0 && (
            <dl className="rl-up mt-5 grid grid-cols-4 gap-1 rounded-2xl bg-black/55 px-2 py-4 text-center ring-1 ring-white/15" style={delay(2)}>
              {d.stats.map((s) => <div key={s.label} className="flex min-w-0 flex-col-reverse"><dt className="text-[11px] text-white/75 min-[360px]:text-xs">{s.label}</dt><dd className="sport text-4xl font-black leading-none tabular-nums">{s.value}</dd></div>)}
            </dl>
          )}
          {d.first && <p className="rl-up mt-4 text-sm text-white/80" style={delay(3)}>El primero, contra {d.first.rival.name}, acabó {d.first.score}.</p>}
          <div className="rl-up mt-5 flex gap-2" style={delay(4)}>
            <Link href={d.href} onClick={onLeave} className={ghost}>Ver mi ficha</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">¡A por más!</button>
          </div>
        </Panel>
      )}
    </>
  );
}

/** Todos los rivales pasan volando mientras el número sube. */
function Flight({ d }: { d: HitoData }) {
  const n = useCount(d.step, T_COUNT);
  const total = Math.min(FLYING, d.step);
  return (
    <div className="absolute inset-0">
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        {Array.from({ length: total }, (_, i) => {
          const a = i * 2.39996; // ángulo áureo: reparte sin repetir
          return (
            <span key={i} className="rl-fly" style={{ animationDelay: `${(i * (T_COUNT - 300)) / total}ms`, ["--x" as string]: `${Math.cos(a) * 75}vmax`, ["--y" as string]: `${Math.sin(a) * 75}vmax` }}>
              <Crest rival={d.rivals[i % d.rivals.length]} size={46} />
            </span>
          );
        })}
      </div>
      <p className="absolute inset-0 grid place-content-center text-center">
        <span className="sport block text-[11rem] font-black leading-[0.8] tabular-nums text-dorado drop-shadow-[0_6px_0_#080808] sm:text-[15rem]">{n}</span>
        <span className="sport mt-3 text-3xl font-black">{n === 1 ? "partido" : "partidos"}</span>
      </p>
    </div>
  );
}

// ───────────────────────── Tu primer gol ─────────────────────────

export const GOL_TIMES = [2700, 3000];

export function Gol({ d, step, done, main, onLeave }: PartProps<GolData>) {
  return (
    <>
      <div aria-hidden className="rl-night absolute inset-0" />
      {step === 0 && !done && <ShirtBeat shirt={d.shirt}>{d.name},<br />este no se olvida</ShirtBeat>}
      {(step === 1 || done) && <Lamps mode="on" />}
      {step === 1 && !done && (
        <div className="absolute inset-0">
          <div aria-hidden className="rl-strike absolute inset-0">
            <svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
              <defs><pattern id="rl-big-mesh" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H22M0 0V22" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.3" /></pattern></defs>
              <rect width="300" height="300" fill="url(#rl-big-mesh)" />
            </svg>
          </div>
          <span aria-hidden className="rl-shot"><Ball className="h-full w-full" /></span>
          <div className="absolute inset-x-0 top-[19vh] text-center">
            <p className="rl-goool sport text-7xl font-black leading-none min-[360px]:text-8xl">¡GOOOL!</p>
            <p className="rl-up sport mt-5 text-4xl font-black text-dorado drop-shadow-[0_3px_0_#080808]" style={{ animationDelay: "1.2s" }}>{d.name}</p>
          </div>
        </div>
      )}
      {done && (
        <Panel>
          <Confetti pieces={70} />
          <Title>Tu primer gol<br />con el Rayo</Title>
          <div className="rl-up mt-6 overflow-hidden rounded-2xl bg-black/55 ring-1 ring-white/15" style={delay(1)}>
            <div className="flex items-center justify-center gap-4 px-4 pt-5">
              <Crest us={d.home} rival={d.home ? null : d.rival} size={62} />
              <p className="sport text-6xl font-black leading-none tabular-nums">{d.score}</p>
              <Crest us={!d.home} rival={d.home ? d.rival : null} size={62} />
            </div>
            <p className="px-4 pb-4 pt-4 text-center text-sm text-white/85"><b className="block">Contra {d.rival.name}</b><span className="block first-letter:uppercase">{d.when}</span></p>
          </div>
          <div className="rl-up mt-5 flex items-center gap-4" style={delay(2)}>
            <Jersey number={d.shirt.number} goalkeeper={d.shirt.gk} size={72} />
            <p className="text-white/85">{d.assist ? <>El pase fue de <b>{d.assist}</b>.<br />Le debes una.</> : <>Que sea el primero<br />de muchos, {d.name}.</>}</p>
          </div>
          <div className="rl-up mt-6 flex gap-2" style={delay(3)}>
            <Link href={d.href} onClick={onLeave} className={ghost}>Ver el partido</Link>
            <button ref={main} type="button" onClick={onLeave} className="btn-primary flex-1">¡A por otro!</button>
          </div>
        </Panel>
      )}
    </>
  );
}

// ───────────────────────── Mañana de partido ─────────────────────────

/** Unos cinco segundos: sale cada semana y no puede cansar. */
export const DIA_TIMES = [5200];

export function Dia({ d, done, main, onClose }: PartProps<DiaData>) {
  return (
    <>
      <div aria-hidden className="rl-dusk absolute inset-0" />
      <Pitch dim={false} />
      <Lamps mode="power" />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-[10vh] text-center">
        <h2 id="relevo-title" className="rl-slam sport text-6xl font-black leading-[0.86] sm:text-8xl">Hoy<br />jugamos</h2>
        <div className="mt-[5vh] flex items-center justify-center gap-6">
          <span className="rl-from-l"><Jersey number={d.shirt.number} goalkeeper={d.shirt.gk} size={128} /></span>
          <span className="rl-from-r"><Crest rival={d.rival} size={104} /></span>
        </div>
        <div className="rl-up mt-[4vh] rounded-2xl bg-black/70 px-6 py-3" style={{ animationDelay: "1.9s" }}>
          <p className="sport text-3xl font-black leading-tight">{d.hour ? `A las ${d.hour}` : "Hora por confirmar"}</p>
          <p className="text-sm text-white/85">Contra {d.rival.name}{d.venue && <><br />{d.venue}</>}{d.locker && <><br />{d.locker}</>}</p>
        </div>
        {done && <button ref={main} type="button" onClick={onClose} className="btn-primary mt-5">¡Vamos!</button>}
      </div>
    </>
  );
}
