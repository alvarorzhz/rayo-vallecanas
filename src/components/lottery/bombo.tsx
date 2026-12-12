"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Sparkles, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { Confetti } from "@/components/matches/matchday-fx";
import { locutorOn, locutorSupported, setLocutor, subscribeLocutor, unlockLocutor } from "@/components/matches/locutor";
import { bomboSpeaker, loadBomboVoice, prefetchBomboVoice, type BomboSpeaker } from "@/components/lottery/bombo-voice";
import { padNumber } from "@/lib/lottery/winner";
import { bomboCalls, bomboSequence } from "@/lib/lottery/bombo-voice";

/**
 * Momentos del bombo (ms). 4.64.0 · Son lo MÍNIMO que dura cada paso: si la voz tarda más, el bombo la espera
 * (antes iba con reloj fijo y la última cifra se cortaba con el anuncio del número).
 */
const T_DROP = 2600;   // gira y luego cae la bola
const T_BALL = 1100;   // la bola cae y se abre
const T_ORD = 500;     // «Tercera cifra…» mientras la cifra gira
const T_DIGIT = 800;   // la cifra se queda fija
const T_BREATH = 250;  // respiro entre cifra y cifra

/** Marca de «acabo de sortear»: la pone el botón y la lee el recuadro del ganador al cargar. */
export const bomboFlag = (campaignId: string) => `rv-bombo:${campaignId}`;

// Pseudoaleatorio estable (mismo dibujo en servidor y cliente)
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type Props = {
  number: number;
  total: number;
  /** El comprador: solo para quien gestiona sorteos (el resto ve «¡Ya tenemos ganador!»). */
  buyer: string | null;
  seller: string | null;
  campaign: string;
  /** Si el número estaba vendido (por defecto, si hay comprador). */
  sold?: boolean;
};

/**
 * El bombo de la rifa: gira con las bolas dentro, se para, cae la bola y las cifras del número
 * salen una a una (4.51.0), con el locutor cantándolas si el sonido está puesto. 4.64.0 · Canta Don Rayo
 * (voz grabada) y cada paso espera a que acabe la frase anterior.
 * Se salta tocando la pantalla.
 */
function BomboShow({ number, total, buyer, seller, campaign, sold = !!buyer, onClose }: Props & { onClose: () => void }) {
  const digits = padNumber(number, total).split("");
  const [phase, setPhase] = useState<"spin" | "drop" | "open" | "done">("spin");
  const [locked, setLocked] = useState(0);        // cifras ya fijas
  const [roll, setRoll] = useState("0");          // la cifra que está girando
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mainBtn = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sound = useSyncExternalStore(subscribeLocutor, locutorOn, () => false);

  const run = useRef(0);
  const speaker = useRef<BomboSpeaker | null>(null);

  const clear = () => { timers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers.current = []; };

  /** Fin: el número entero en grande y el locutor lo canta (cuando haya acabado lo anterior). */
  const finish = useCallback((who: BomboSpeaker | null) => {
    clear();
    setLocked(digits.length);
    setPhase("done");
    const me = run.current;
    void (async () => {
      // Saltado antes de caer la bola: si el audio de Don Rayo ya está (o llega enseguida), canta él
      const s = who ?? bomboSpeaker(await Promise.race([loadBomboVoice(), new Promise<null>((r) => setTimeout(() => r(null), 300))]));
      if (run.current !== me) return;
      speaker.current = s;
      await s.say(bomboSequence(number, total, sold).end, bomboCalls(number, total, sold).end, { cheer: sold });
    })();
  }, [number, total, sold, digits.length]);

  useEffect(() => {
    const counter = run;
    const me = ++counter.current;
    const live = () => counter.current === me;
    const wait = (ms: number) => new Promise<void>((r) => { timers.current.push(setTimeout(r, ms)); });
    const ready = loadBomboVoice();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void ready.then((v) => { if (live()) finish(bomboSpeaker(v)); });
      return () => { counter.current++; clear(); speaker.current?.stop(); };
    }
    const seq = bomboSequence(number, total, sold);
    const calls = bomboCalls(number, total, sold);
    void (async () => {
      await wait(T_DROP);
      if (!live()) return;
      // Si el audio de Don Rayo ha llegado mientras giraba, canta él; si no, la voz del móvil
      const v = await Promise.race([ready, wait(300).then(() => null)]);
      if (!live()) return;
      const s = bomboSpeaker(v);
      speaker.current = s;
      setPhase("drop");
      await Promise.all([s.say(seq.start, calls.start), wait(T_BALL)]);
      if (!live()) return;
      setPhase("open");
      timers.current.push(setInterval(() => setRoll(String(Math.floor(Math.random() * 10))), 70));
      for (let i = 0; i < seq.digits.length; i++) {
        await Promise.all([s.say([seq.digits[i].ord], [calls.digits[i].ord]), wait(T_ORD)]);
        if (!live()) return;
        setLocked(i + 1);
        await Promise.all([s.say([seq.digits[i].digit], [calls.digits[i].digit]), wait(T_DIGIT)]);
        if (!live()) return;
        await wait(T_BREATH);
        if (!live()) return;
      }
      if (!seq.digits.length) await wait(T_ORD + T_DIGIT);
      if (live()) finish(s);
    })();
    return () => { counter.current++; clear(); speaker.current?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, total, sold]);

  useEffect(() => { (phase === "done" ? mainBtn.current : stage.current)?.focus({ preventScroll: true }); }, [phase]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const skip = useCallback(() => {
    if (phase === "done") return;
    run.current++;
    const s = speaker.current;
    s?.stop();
    finish(s);
  }, [phase, finish]);
  const toggleSound = () => {
    unlockLocutor();
    setLocutor(!sound);
  };
  const spinning = phase === "spin";
  const ballOut = phase !== "spin";
  const shown = digits.map((d, i) => (i < locked ? d : i === locked ? roll : "·"));

  // En el body: dentro de la página quedaría por debajo de la barra (cada sección tiene su propio apilado)
  return createPortal(
    <div ref={stage} tabIndex={-1} id="rv-bombo" role="dialog" aria-modal="true" aria-labelledby="bombo-title"
      className="fc-stage fixed inset-0 z-[70] flex flex-col overflow-hidden text-white outline-none" onClick={skip}>
      <div aria-hidden className="fc-bg absolute inset-0" />
      <span aria-hidden className="md-light md-light-l" />
      <span aria-hidden className="md-light md-light-r" />

      {locutorSupported() && (
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleSound(); }} aria-label={sound ? "Silenciar al locutor" : "Poner la voz del locutor"} aria-pressed={sound}
          className="absolute left-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-30 flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-2 text-xs font-bold text-white/75 ring-1 ring-white/15 hover:text-white">
          {sound ? <Volume2 size={16} /> : <VolumeX size={16} />} {sound ? "Locutor" : "Sin voz"}
        </button>
      )}
      <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Cerrar el sorteo"
        className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-30 rounded-full bg-black/40 p-2 text-white/75 ring-1 ring-white/15 hover:text-white">
        <X size={20} />
      </button>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <p className="fc-kicker text-xs font-bold uppercase tracking-[0.4em] text-dorado">Sorteo en directo</p>
        <p className="sport mt-1 max-w-sm truncate text-center text-2xl font-black">{campaign}</p>

        {/* El bombo con su soporte */}
        <div className="relative mt-6 h-[19rem] w-64">
          <div className={`bb-cage absolute left-1/2 top-0 h-56 w-56 -translate-x-1/2 rounded-full transition-opacity duration-700 ${spinning ? "bb-spin" : "bb-stop"} ${phase === "open" || phase === "done" ? "opacity-40" : ""}`}>
            {/* Varillas */}
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} aria-hidden className="absolute left-1/2 top-0 h-full w-[2px] bg-dorado/45" style={{ transform: `translateX(-50%) rotate(${i * 22.5}deg)` }} />
            ))}
            {/* Bolas dentro */}
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} aria-hidden
                className={`bb-ball absolute grid h-8 w-8 place-items-center rounded-full text-[11px] font-black text-negro ${spinning ? "bb-jump" : ""}`}
                style={{
                  left: `${22 + rnd(i, 1) * 52}%`, top: `${30 + rnd(i, 2) * 45}%`,
                  animationDelay: `${-rnd(i, 3) * 0.8}s`, animationDuration: `${0.45 + rnd(i, 4) * 0.4}s`,
                  ["--dx" as string]: `${(rnd(i, 5) - 0.5) * 70}px`, ["--dy" as string]: `${-30 - rnd(i, 6) * 55}px`,
                }}>
                {1 + Math.floor(rnd(i, 7) * total)}
              </span>
            ))}
            <span aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.35),transparent_45%)]" />
          </div>
          {/* Eje y patas */}
          <span aria-hidden className="absolute left-1/2 top-[6.6rem] h-5 w-5 -translate-x-1/2 rounded-full bg-dorado ring-4 ring-negro" />
          <span aria-hidden className="absolute bottom-0 left-6 h-24 w-3 origin-bottom rotate-[18deg] rounded bg-gradient-to-b from-dorado to-[#8a6a12]" />
          <span aria-hidden className="absolute bottom-0 right-6 h-24 w-3 origin-bottom -rotate-[18deg] rounded bg-gradient-to-b from-dorado to-[#8a6a12]" />
          {/* Rampa de salida */}
          <span aria-hidden className="absolute left-1/2 top-[13.6rem] h-3 w-24 -translate-x-[10%] rotate-[14deg] rounded-full bg-white/15" />

          {/* La bola ganadora */}
          {ballOut && (
            <div className={`bb-winner absolute left-1/2 top-[11rem] z-10 -translate-x-1/2 ${phase === "drop" ? "bb-fall" : "bb-big"}`}>
              <div className="relative grid h-32 w-32 place-items-center overflow-hidden rounded-full bg-white text-negro ring-4 ring-dorado">
                <span aria-hidden className="absolute inset-x-0 top-1/2 h-9 -translate-y-1/2 bg-rojo" />
                <span aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.9),transparent_40%)]" />
                <span className={`sport relative flex rounded-full bg-white px-2 font-mono font-black tabular-nums ${digits.length > 3 ? "text-3xl" : "text-4xl"} ${phase === "done" ? "bb-pop" : ""}`} aria-hidden>
                  {phase === "drop" ? "?" : shown.map((d, i) => (
                    <span key={i} className={i < locked ? (phase === "done" ? "" : "bb-digit") : "text-negro/35"}>{d}</span>
                  ))}
                </span>
              </div>
              {phase === "done" && <span aria-hidden className="fc-ring absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full" />}
            </div>
          )}
        </div>

        {phase === "done" ? (
          <div className="mt-2 w-full max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
            <p className="fc-up text-xs font-bold uppercase tracking-[0.35em] text-dorado">Número ganador</p>
            <h2 id="bombo-title" className="fc-up sport mt-1 text-6xl font-black leading-none" style={{ animationDelay: "100ms" }}>{padNumber(number, total)}</h2>
            <p className="fc-up mt-2 text-lg font-bold" style={{ animationDelay: "200ms" }}>
              {buyer ? <>Le ha tocado a <span className="text-dorado">{buyer}</span></> : sold ? "¡Ya tenemos ganador!" : "Ese número no se vendió"}
            </p>
            {sold && seller && <p className="fc-up text-sm text-white/70" style={{ animationDelay: "260ms" }}>Lo vendió {seller}</p>}
            <button ref={mainBtn} type="button" onClick={onClose} className="fc-up btn-primary mt-5 w-full" style={{ animationDelay: "380ms" }}>
              <Trophy size={16} /> {sold ? "¡Enhorabuena!" : "Cerrar"}
            </button>
          </div>
        ) : (
          <p className="absolute bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] text-xs font-semibold text-white/60">Toca para saltar</p>
        )}
      </div>

      {phase === "done" && <div aria-hidden className="egg-flash pointer-events-none absolute inset-0 z-20" />}
      {phase === "done" && sold && <Confetti pieces={70} />}
    </div>,
    document.body,
  );
}

/**
 * Recuadro del ganador: botón «Ver el bombo» para repetirlo (o grabarlo y enseñarlo)
 * y, justo después de sortear al azar, el bombo arranca solo.
 */
export function BomboReplay({ campaignId, className = "btn-dark", label = "Ver el bombo", ...props }: Props & { campaignId: string; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  // 4.64.0 · Pregunta ya por la voz de Don Rayo (y la descarga): así está lista cuando caiga la bola
  useEffect(() => { void prefetchBomboVoice(); }, []);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(bomboFlag(campaignId))) {
        sessionStorage.removeItem(bomboFlag(campaignId));
        setOpen(true);
      }
    } catch {}
  }, [campaignId]);
  return (
    <>
      {/* El toque que abre el bombo es el que deja hablar al locutor (en iPhone hace falta) */}
      <button type="button" onClick={() => { unlockLocutor(); setOpen(true); }} className={className}><Sparkles size={16} /> {label}</button>
      {open && <BomboShow {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
