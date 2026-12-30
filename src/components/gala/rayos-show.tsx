"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { FutCard } from "@/components/squad/player-card";
import { Confetti } from "@/components/matches/matchday-fx";
import { ShareImageButton } from "@/components/matches/share-image";
import { MiniFace } from "@/components/news/mini-face";
import { Palmares } from "@/components/gala/palmares";
import { createMusic, preloadMusic, type Music } from "@/components/fx/music";
import { useSpeech } from "@/components/gala/use-speech";
import { PRESIDENT, splitSentences } from "@/lib/noticias/president";
import type { GalaAward, GalaShowData, Nominee } from "@/lib/temporada/rayos-oro-server";

type Step = { kind: "curtain" | "welcome" | "numbers" | "app" | "closing" | "palmares" } | { kind: "sealed" | "open"; award: number } | { kind: "mentions"; from: number };
/** Menciones de oro por pantalla: con más no caben en un móvil pequeño. */
const PER_PAGE = 3;
/** 5.10.0 · Volumen de la música de fondo (0 a 1): que acompañe, sin tapar. */
const MUSIC = 0.4;

/** Lo que dice Don Rayo, con su cara y, mientras habla, las barras de la voz. */
function DonSays({ children, title = PRESIDENT, talking = false, className = "" }: { children: React.ReactNode; title?: string; talking?: boolean; className?: string }) {
  return (
    <div className={`fc-up flex w-full items-start gap-3 rounded-2xl bg-black/55 p-3 text-left ring-1 ring-white/20 ${className}`}>
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#1a1816] ring-2 ring-dorado"><MiniFace /></span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-xs font-black text-dorado">{title}
          {talking && <span aria-hidden className="ro-wave">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ animationDelay: `${i * -0.17}s` }} />)}</span>}
        </p>
        <div className="mt-0.5 text-[15px] leading-snug text-white">{children}</div>
      </div>
    </div>
  );
}

/** Un discurso largo: mientras habla va saliendo la frase; en silencio, el texto entero. */
function SpeechBox({ text, line, talking, title }: { text: string; line: number; talking: boolean; title?: string }) {
  const sentences = splitSentences(text);
  const now = talking && line >= 0 ? sentences[line] : null;
  return (
    <DonSays title={title} talking={talking}>
      {now ? <p key={line} className="fc-up font-semibold">«{now}»</p> : <p className="max-h-[34vh] overflow-y-auto">«{text}»</p>}
    </DonSays>
  );
}

/** Mini cromo de la gala: dorsal, foto y nombre (en pequeño, las cifras del cromo de verdad no se leen). */
function MiniCard({ n, big = false }: { n: Pick<Nominee, "name" | "photo" | "number">; big?: boolean }) {
  return (
    <div className="siempre-claro relative flex w-full flex-col items-center justify-end gap-2 rounded-xl bg-[linear-gradient(160deg,#fbeaa6_0%,#e3c255_40%,#b8901f_100%)] px-1 pb-2.5 text-negro shadow-[0_8px_18px_rgba(0,0,0,0.55)] ring-2 ring-negro" style={{ aspectRatio: "0.74" }}>
      {n.number != null && <span className={`sport absolute left-2 top-1 font-black leading-none ${big ? "text-3xl" : "text-xl"}`}>{n.number}</span>}
      <Avatar name={n.name} url={n.photo} size={big ? 96 : 58} />
      <span className={`sport max-w-full truncate px-1 font-black leading-none ${big ? "text-2xl" : "text-lg"}`}>{n.name}</span>
    </div>
  );
}

function Envelope({ open }: { open: boolean }) {
  return (
    <div className={`gala-env relative h-28 w-44 ${open ? "" : "gala-float"}`}>
      <div aria-hidden className="absolute inset-0 rounded-md bg-[linear-gradient(160deg,#6b5310,#2a2005)]" />
      <div aria-hidden className={`gala-flap absolute inset-x-0 top-0 h-[4.2rem] origin-top ${open ? "gala-flap-open" : ""}`} style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
      <div aria-hidden className="absolute inset-0 z-20 rounded-md bg-[linear-gradient(160deg,#fbeaa6_0%,#e3c255_40%,#b8901f_100%)] shadow-2xl" style={{ clipPath: "polygon(0 0, 50% 55%, 100% 0, 100% 100%, 0 100%)" }}>
        <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_0_60%,rgba(210,13,23,0.85)_60%_70%,rgba(8,8,8,0.8)_70%_72%,transparent_72%)]" />
      </div>
      {!open && (
        <span aria-hidden className="absolute left-1/2 top-[50%] z-30 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-rojo shadow-lg ring-4 ring-rojo-oscuro">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" className="w-7" />
        </span>
      )}
    </div>
  );
}

/** Finalistas y sobre cerrado. */
function Sealed({ a, n, total }: { a: GalaAward; n: number; total: number }) {
  const many = a.nominees.length;
  return (
    <div className="ro-page gap-4 text-center">
      <div>
        <p className="fc-kicker text-xs font-bold uppercase tracking-[0.3em] text-dorado">{a.key === "rayo_oro" ? "El gran premio" : `Premio ${n} de ${total}`}</p>
        <p aria-hidden className="mt-1 text-4xl">{a.emoji}</p>
        <h2 id="ro-title" className="sport text-4xl font-black uppercase italic leading-none">{a.label}</h2>
        <p className="mt-1 text-sm text-white/75">{many === 1 ? "Solo hay un candidato… y aun así hay sobre" : "Los más votados son…"}</p>
      </div>
      <ul className="flex w-full flex-wrap items-start justify-center gap-2.5">
        {a.nominees.map((x, i) => (
          <li key={x.key} className={`fc-up ${many > 3 ? "w-[21%]" : "w-[29%] max-w-32"}`} style={{ animationDelay: `${0.25 + i * 0.2}s` }}>
            <MiniCard n={x} />
            {x.detail && <p className="mt-1 text-[11px] leading-tight text-white/80">{x.detail}</p>}
          </li>
        ))}
      </ul>
      <Envelope open={false} />
      <DonSays>«{a.before}»</DonSays>
    </div>
  );
}

/** Se abre el sobre y sale el ganador (o los ganadores). */
function Winner({ a }: { a: GalaAward }) {
  const [phase, setPhase] = useState<"sealed" | "open" | "out">("sealed");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPhase("out"); return; }
    const a = setTimeout(() => setPhase("open"), 250);
    const b = setTimeout(() => setPhase("out"), 1100);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const w = a.nominees.filter((x) => x.winner);
  const quote = w.find((x) => x.reason)?.reason;
  const names = [...new Set(w.map((x) => x.name))];
  const me = w.some((x) => x.me);
  if (phase !== "out") return <div className="ro-page"><h2 id="ro-title" className="sr-only">{a.label}</h2><div className="scale-125"><Envelope open={phase === "open"} /></div></div>;
  return (
    <div className="ro-page gap-3 text-center">
      <p className="fc-up text-xs font-bold uppercase tracking-[0.25em] text-dorado">{a.emoji} {a.label}{w.length > 1 ? " · compartido" : ""}</p>
      <div className="relative flex w-full flex-wrap justify-center gap-2.5">
        <span aria-hidden className="fc-rays absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-1/2" />
        {w.map((x) => (
          <div key={x.key} className={`gala-rise relative ${w.length === 1 ? "w-52" : w.length === 2 ? "w-[44%] max-w-40" : w.length <= 4 ? "w-[28%] max-w-28" : "w-[21%]"}`}>
            {w.length <= 2 && x.entry ? <FutCard entry={x.entry} size={w.length === 1 ? "lg" : "sm"} /> : <MiniCard n={x} big={w.length <= 2} />}
            {w.length > 1 && x.detail && <p className="mt-1 text-[11px] leading-tight text-white/80">{x.detail}</p>}
          </div>
        ))}
      </div>
      <div>
        <h2 id="ro-title" className={`fc-up sport font-black leading-none ${names.length > 2 ? "text-2xl" : "text-4xl"}`}>{names.join(names.length > 2 ? ", " : " y ")}</h2>
        {me && <p className="fc-up mt-1 text-sm font-bold text-dorado">{w.length > 1 ? "¡Y uno eres tú!" : "¡Eres tú!"}</p>}
        {w.length === 1 && w[0].detail && <p className="fc-up mt-1 text-sm text-white/80">{w[0].detail}</p>}
      </div>
      {quote && (
        <blockquote className="fc-up w-full rounded-xl bg-black/45 px-3 py-2 text-[15px] italic leading-snug text-[#f3e2a8]" style={{ animationDelay: "0.25s" }}>
          «{quote}»<footer className="mt-0.5 text-xs not-italic text-white/65">un compañero, anónimo</footer>
        </blockquote>
      )}
      {a.after && <DonSays>«{a.after}»</DonSays>}
      <Confetti pieces={a.key === "rayo_oro" ? 90 : 44} />
    </div>
  );
}

function Numbers({ g, app }: { g: GalaShowData; app: boolean }) {
  return (
    <div className="ro-page gap-4">
      <div className="text-center">
        <p className="fc-kicker text-xs font-bold uppercase tracking-[0.3em] text-dorado">Estos no se votan</p>
        <h2 id="ro-title" className="sport text-4xl font-black uppercase italic leading-none">Los premios<br />{app ? "de la app" : "de las cifras"}</h2>
        <p className="mt-1 text-sm text-white/75">{app ? "Quién no se pierde una y quién reparte las notas." : "Lo que dicen las actas de la temporada."}</p>
      </div>
      <ul className="w-full space-y-2">
        {g.numbers.filter((n) => n.app === app).map((n, i) => (
          <li key={n.label} className="cap-pick flex items-center gap-3 rounded-2xl bg-black/45 px-3 py-2.5 ring-1 ring-dorado/40" style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
            <span aria-hidden className="text-2xl">{n.emoji}</span>
            <span className="min-w-0 flex-1"><span className="block text-xs text-white/75">{n.label} · {n.value}</span><b className="sport block text-2xl leading-tight">{n.names}</b></span>
          </li>
        ))}
      </ul>
      <DonSays>{app && !g.numbers.some((n) => n.emoji === "🧐") ? "«Este vive dentro de la app. Habrá que cobrarle alquiler.»" : app ? "«Uno reparte sobresalientes como si fueran caramelos. El otro no aprueba ni a su padre.»" : "«Las matemáticas no engañan. Los que las apuntan, a veces.»"}</DonSays>
    </div>
  );
}

/** 5.8.0 · Las menciones de oro, de tres en tres: cada jugador sin premio, con su mérito y lo que le dice Don Rayo. */
function Mentions({ g, from }: { g: GalaShowData; from: number }) {
  return (
    <div className="ro-page gap-3">
      <div className="text-center">
        <p className="fc-kicker text-xs font-bold uppercase tracking-[0.3em] text-dorado">Hoy no se va nadie de vacío</p>
        <h2 id="ro-title" className="ro-gold sport text-4xl font-black uppercase italic leading-none">Menciones de oro</h2>
      </div>
      <ul className="w-full space-y-2.5">
        {g.mentions.slice(from, from + PER_PAGE).map((m, i) => (
          <li key={m.key} className={`cap-pick flex items-center gap-3 rounded-2xl bg-black/50 p-2.5 ${m.me ? "ring-2 ring-dorado" : "ring-1 ring-dorado/40"}`} style={{ animationDelay: `${0.2 + i * 0.35}s` }}>
            <span className="w-[5.4rem] shrink-0"><MiniCard n={m} /></span>
            <span className="min-w-0 flex-1 text-left">
              <b className="sport block text-xl leading-none text-dorado">{m.emoji} {m.label}</b>
              <span className="mt-1 block text-[13px] font-semibold leading-tight text-white/90">{m.fact}{m.me ? " · ¡Eres tú!" : ""}</span>
              <span className="mt-1 block text-sm italic leading-snug text-[#f3e2a8]">«{m.line}»</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 5.4.0 · La gala Rayos de Oro: telón, Don Rayo, un sobre por premio, los premios de las cifras, el Rayo de Oro,
 * las menciones, el discurso y el palmarés. En el modo ensayo (5.7.0) se abre encima, con su cartel y sin compartir. Se avanza tocando (o con las flechas); a la izquierda se vuelve atrás.
 */
export function RayosShow({ g, closeHref, onClose, rehearsal = false }: { g: GalaShowData; closeHref?: string; onClose?: () => void; rehearsal?: boolean }) {
  const router = useRouter();
  const steps = useMemo<Step[]>(() => {
    const out: Step[] = [{ kind: "curtain" }, { kind: "welcome" }];
    const counted: Step[] = [
      ...(g.numbers.some((n) => !n.app) ? [{ kind: "numbers" } as const] : []),
      ...(g.numbers.some((n) => n.app) ? [{ kind: "app" } as const] : []),
    ];
    g.awards.forEach((a, i) => {
      // Las cifras, justo antes del gordo
      if (a.key === "rayo_oro") out.push(...counted);
      out.push({ kind: "sealed", award: i }, { kind: "open", award: i });
    });
    if (!g.awards.some((a) => a.key === "rayo_oro")) out.push(...counted);
    // Después del gordo: antes, quien faltara en las menciones sería el Rayo de Oro
    for (let from = 0; from < g.mentions.length; from += PER_PAGE) out.push({ kind: "mentions", from });
    out.push({ kind: "closing" }, { kind: "palmares" });
    return out;
  }, [g]);
  const [idx, setIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const { play, stop, line, talking } = useSpeech(muted);
  const s = steps[idx];
  // 5.10.0 · Música suave de fondo. Se calla mientras habla Don Rayo y con el botón de sonido.
  const music = useRef<Music | null>(null);
  const quiet = muted || talking;
  useEffect(() => { music.current?.fade(quiet ? 0 : MUSIC, quiet ? 0.5 : 2); }, [quiet, idx]);
  useEffect(() => {
    preloadMusic("suave").catch(() => {}); // si no hay red, la gala sigue sin música
    return () => { music.current?.stop(1.2); music.current = null; };
  }, []);
  const last = idx === steps.length - 1;

  // La voz y la música arrancan aquí mismo, dentro del toque: el iPhone no deja sonar nada si no
  const goTo = useCallback((i: number) => {
    const to = Math.max(0, Math.min(steps.length - 1, i));
    if (to === idx) return;
    setIdx(to);
    if (!music.current) (music.current = createMusic("suave", { volume: MUSIC, duck: false })).start();
    if (steps[to].kind === "welcome") play(g.welcome);
    else if (steps[to].kind === "closing") play(g.closing);
    else stop();
  }, [steps, idx, play, stop, g]);
  const close = useCallback(() => { stop(); if (onClose) onClose(); else if (closeHref) router.push(closeHref); }, [router, closeHref, onClose, stop]);

  useEffect(() => { stage.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Con la imagen del palmarés abierta encima, las teclas son suyas
      if (document.querySelectorAll("[role=dialog][aria-modal=true]").length > 1) return;
      const onControl = (e.target as HTMLElement | null)?.closest("button, a");
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" || ((e.key === " " || e.key === "Enter") && !onControl)) { e.preventDefault(); goTo(idx + 1); }
      if (e.key === "ArrowLeft") goTo(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, goTo, idx]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const hint = s.kind === "curtain" ? "Toca para empezar" : s.kind === "sealed" ? "Toca para abrir el sobre" : s.kind === "closing" ? "Toca para ver el palmarés" : last ? "" : "Toca para seguir";
  const award = "award" in s ? g.awards[s.award] : null;
  const hold = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div ref={stage} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ro-title" id="rv-gala"
      className="fc-stage fixed inset-0 z-[70] flex select-none flex-col overflow-hidden text-white outline-none"
      onClick={(e) => goTo(idx + (e.clientX / window.innerWidth < 0.25 && idx > 1 ? -1 : 1))}>
      <div aria-hidden className="fc-bg absolute inset-0" />
      <span aria-hidden className="md-light md-light-l" />
      <span aria-hidden className="md-light md-light-r" />
      <span aria-hidden className="gala-carpet absolute inset-x-0 bottom-0 h-1/3" />
      <span aria-hidden className={`ro-curtain ro-curtain-l ${idx > 0 ? "ro-curtain-open" : ""}`} />
      <span aria-hidden className={`ro-curtain ro-curtain-r ${idx > 0 ? "ro-curtain-open" : ""}`} />
      <span aria-hidden className="ro-valance" />

      <div className="relative z-30 flex items-center gap-2 px-3 pt-[calc(var(--arriba)+0.7rem)]" onClick={hold}>
        <button type="button" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label="Anterior" className="ro-round disabled:invisible"><ChevronLeft size={20} /></button>
        <span className="flex flex-1 gap-1" aria-hidden>{steps.map((_, i) => <span key={i} className="cap-bar"><i style={{ width: i <= idx ? "100%" : "0%" }} /></span>)}</span>
        <button type="button" onClick={() => setMuted((m) => !m)} aria-pressed={muted} aria-label={muted ? "Poner el sonido" : "Quitar el sonido"} className="ro-round">{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
        <button type="button" onClick={close} aria-label="Cerrar la gala" className="ro-round"><X size={20} /></button>
      </div>

      {/* Cada paso entra de nuevo; el sobre cerrado sale en el mismo sitio y se abre solo */}
      <div key={idx} className="relative z-20 mx-auto w-full max-w-lg flex-1 overflow-y-auto overflow-x-hidden px-5" aria-live="polite">
        {(s.kind === "curtain" || s.kind === "welcome") && (
          <div className="ro-page gap-5 text-center">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/escudo.png" alt="" className="mx-auto w-20 drop-shadow-[0_0_18px_rgba(213,175,50,0.7)]" />
              <p className="mt-3 text-xs font-bold uppercase tracking-[0.3em] text-dorado">Gala de fin de año</p>
              <h2 id="ro-title" className="ro-gold sport mt-1 text-6xl font-black uppercase italic leading-[0.9]">Rayos<br />de Oro</h2>
              <p className="sport mt-1 text-2xl font-black tracking-[0.3em]">{g.year}</p>
            </div>
            {s.kind === "welcome"
              ? <SpeechBox text={g.welcome.text} line={line} talking={talking} title={`${PRESIDENT} · presentador`} />
              : (
                <div className="w-full max-w-xs rounded-2xl bg-black/70 px-4 py-3 ring-2 ring-dorado/70">
                  <p className="sport text-2xl font-black leading-tight text-dorado">🔊 Activa el sonido</p>
                  <p className="mt-1 text-sm font-semibold leading-snug">Habla {PRESIDENT} y hay música. Quita el silencio del móvil y sube el volumen.</p>
                </div>
              )}
          </div>
        )}
        {s.kind === "sealed" && <Sealed a={award!} n={s.award + 1} total={g.awards.length} />}
        {s.kind === "open" && <Winner a={award!} />}
        {(s.kind === "numbers" || s.kind === "app") && <Numbers g={g} app={s.kind === "app"} />}
        {s.kind === "mentions" && <Mentions g={g} from={s.from} />}
        {s.kind === "closing" && (
          <div className="ro-page gap-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/escudo.png" alt="" className="w-16 drop-shadow-[0_0_18px_rgba(213,175,50,0.7)]" />
            <h2 id="ro-title" className="ro-gold sport text-5xl font-black uppercase italic leading-[0.9]">Unas palabras<br />del presidente</h2>
            <SpeechBox text={g.closing.text} line={line} talking={talking} />
          </div>
        )}
        {s.kind === "palmares" && (
          <div className="ro-page gap-3">
            <div className="text-center">
              <p className="text-xs font-bold uppercase tracking-[0.3em] text-dorado">Palmarés</p>
              <h2 id="ro-title" className="ro-gold sport text-4xl font-black uppercase italic leading-none">Rayos de Oro {g.year}</h2>
            </div>
            <Palmares g={g} />
            <p className="sport text-center text-2xl font-black">¡Feliz {g.year + 1}, Vallecañas!</p>
            <div className="flex w-full flex-wrap justify-center gap-2" onClick={hold}>
              {!rehearsal && <ShareImageButton url={`/api/gala/${g.year}/imagen`} name={`rayos-de-oro-${g.year}`} title={`Rayos de Oro ${g.year}`} label="Compartir palmarés" className="ro-btn ro-btn-gold" />}
              <button type="button" onClick={() => goTo(0)} className="ro-btn"><RotateCcw size={15} /> Ver otra vez</button>
              <button type="button" onClick={close} className="ro-btn">Salir</button>
            </div>
            <Confetti pieces={60} />
          </div>
        )}
      </div>

      <p className="relative z-20 min-h-8 px-4 pb-[calc(env(safe-area-inset-bottom)+0.8rem)] pt-1 text-center text-sm font-semibold text-white/80">{rehearsal && <b className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Ensayo</b>}{hint}</p>
    </div>
  );
}
