"use client";
import { useEffect, useRef, useState } from "react";
import { cancelNav } from "@/lib/sistema/nav-cancel";
import { usePathname } from "next/navigation";
import { Volume2, VolumeX, X } from "lucide-react";
import { NightLoader, Nightcap, useMadrugada } from "@/components/night-clock";
import { CON_DATOS, diaDeOro, saludoDe, type Fiesta, type Texto } from "@/lib/fiestas/fiestas";
import { fiestaSaludo } from "@/app/(app)/fiesta-actions";
import { afterSplash, usePlayOnce } from "@/components/fx/play";
import { createMusic, preloadMusic, type Music } from "@/components/fx/music";
import { CrestAdornos, FIESTA_KEY, InocenteToast, InocentesClass, RanaEgg, useFiesta } from "@/components/fiesta-eggs";

/*
 * Sorpresas escondidas. No salen en Novedades a propósito.
 * - 7 toques seguidos al escudo de la cabecera (uno por jugador de fútbol 7): cruza un rayo,
 *   suena la grada y la app entra un rato en «modo noche de final» (negro y dorado), con su música (fx/music.ts).
 * - En los días señalados (lib/fiestas/fiestas.ts) el escudo se viste y sale un saludo al entrar; algunos, con datos
 *   del club (fiesta-actions.ts). Bromas de Inocentes y la rana de Salamanca en fiesta-eggs.tsx.
 * - 5.11.0 · El 31 de diciembre la app va de dorado todo el día (el mismo vestido de la noche de final, sin música ni reloj)
 *   y el rayo cruza la pantalla la primera vez que se abre Inicio. Para verlo otro día: /?fiesta=nochevieja (y ?fiesta=off).
 * - De madrugada (1:00-5:59) el escudo se pone gorro de dormir y el árbitro te saca amarilla (night-egg.tsx).
 */

const EVENT = "rv-rayo";
const FINAL_KEY = "rv-final-hasta";
const FINAL_MS = 5 * 60 * 1000;
const TOQUES = 7;
/** Música de la noche de final: se recuerda en este dispositivo si se silenció. */
const MUSIC_KEY = "rv-final-musica";
const MUSIC_VOLUME = 0.7;
const musicWanted = () => { try { return localStorage.getItem(MUSIC_KEY) !== "off"; } catch { return true; } };

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const tourOpen = () => !!document.getElementById("rv-tour");
/** ¿Hay algo a pantalla completa? Las sorpresas esperan su turno. */
const busy = () => tourOpen() || !!document.getElementById("whats-new-title") || !!document.getElementById("rv-fichaje") || !!document.getElementById("rv-gala") || !!document.getElementById("rv-relevo");

/** Escudo de la cabecera que cuenta los toques. Va dentro del enlace a Inicio. */
export function CrestEgg({ width, height, className = "", win = null }: {
  width: number; height: number; className?: string;
  /** 4.71.0 · El último partido fue victoria: el escudo brilla en dorado con una estrella hasta el siguiente partido. */
  win?: { id: string; label: string } | null;
}) {
  const taps = useRef({ n: 0, last: 0 });
  // El destello que lo recorre sale una vez por victoria y dispositivo; después queda el brillo quieto
  const shine = usePlayOnce(win ? `win-crest:${win.id}` : null, !!win);
  const [tap, setTap] = useState(0);
  const fiesta = useFiesta();
  const noche = useMadrugada();

  function onClick(e: React.MouseEvent) {
    const now = Date.now();
    const t = taps.current;
    t.n = now - t.last > 1200 ? 1 : t.n + 1;
    t.last = now;
    // A partir del segundo toque seguido ya no se navega: se están contando toques
    if (t.n >= 2) cancelNav(e);
    setTap((x) => x + 1);
    if (t.n === 4 && musicWanted()) preloadMusic("final").catch(() => {}); // ya va en serio: que la música llegue a tiempo
    if (t.n >= TOQUES) {
      t.n = 0;
      window.dispatchEvent(new Event(EVENT));
    }
  }

  return (
    <span className={`relative inline-block shrink-0 ${win ? "crest-win" : ""} ${shine ? "crest-win-play" : ""} ${className}`} style={{ width, height, touchAction: "manipulation" }} onClick={onClick}
      title={win ? `Victoria: ${win.label}` : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={tap} src="/escudo.png" alt="" width={width} height={height} draggable={false}
        className={`relative select-none drop-shadow-lg ${tap ? "egg-tap" : ""}`} />
      {win && (
        <>
          <span aria-hidden className="crest-win-shine" style={{ WebkitMaskImage: "url(/escudo.png)", maskImage: "url(/escudo.png)" }} />
          <span aria-hidden className="crest-win-star">★</span>
          <span className="sr-only">Última victoria: {win.label}</span>
        </>
      )}
      {fiesta?.adornos.includes("gorro") && <SantaHat size={width * 0.78} />}
      {fiesta?.adornos.includes("purpurina") && <Glitter />}
      {fiesta && <CrestAdornos adornos={fiesta.adornos} width={width} year={fiesta.year} />}
      {noche && !fiesta?.adornos.some((a) => !["monigote", "gafas", "bufanda", "farolillos"].includes(a)) && <Nightcap size={width * 0.78} />}
    </span>
  );
}

export function SantaHat({ size, left = "38%" }: { size: number; left?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 32" width={size} height={size * 0.8} className="pointer-events-none absolute"
      style={{ left, top: -size * 0.42, transform: "rotate(18deg)" }}>
      <path d="M4 25 C8 10 18 2 30 4 C34 5 37 9 38 14 L33 15 C32 11 29 9 26 10 C22 12 26 20 29 25 Z" fill="#D20D17" />
      <path d="M26 10 C22 12 26 20 29 25 L33 24 C30 19 28 14 30 11 Z" fill="#A80A12" />
      <rect x="1" y="23" width="31" height="7" rx="3.5" fill="#fff" />
      <circle cx="36" cy="16" r="4" fill="#fff" />
    </svg>
  );
}

function Glitter() {
  const dots = [[-12, 6, 0], [92, 0, 0.4], [100, 62, 0.9], [-16, 70, 1.3], [40, -14, 0.7], [60, 96, 1.6]];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {dots.map(([x, y, d], i) => (
        <span key={i} className="egg-twinkle absolute text-[11px] leading-none text-dorado" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }}>✦</span>
      ))}
    </span>
  );
}

/** Grada: ruido filtrado que sube y baja, con un trueno al principio. Sin ficheros de sonido. */
function playCrowd() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const len = 3.6;
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.22;
    out.connect(ctx.destination);

    // Trueno: graves cortos
    const boom = ctx.createBufferSource();
    boom.buffer = buf;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 140;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t0);
    bg.gain.linearRampToValueAtTime(2.4, t0 + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
    boom.connect(low).connect(bg).connect(out);
    boom.start(t0);
    boom.stop(t0 + 1.2);

    // Ovación
    const crowd = ctx.createBufferSource();
    crowd.buffer = buf;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 900;
    band.Q.value = 0.6;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0, t0 + 0.15);
    cg.gain.linearRampToValueAtTime(0.9, t0 + 0.9);
    cg.gain.setValueAtTime(0.9, t0 + 2.2);
    cg.gain.linearRampToValueAtTime(0, t0 + len);
    // Oleaje de la grada
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 2.2;
    lg.gain.value = 0.18;
    lfo.connect(lg).connect(cg.gain);
    crowd.connect(band).connect(cg).connect(out);
    crowd.start(t0 + 0.1);
    lfo.start(t0);
    crowd.stop(t0 + len);
    lfo.stop(t0 + len);
    setTimeout(() => ctx.close().catch(() => {}), (len + 0.5) * 1000);
  } catch {}
}

/** Lo que cae al salir cada saludo (sin nada: estrellitas doradas). */
const PARTICLE: Partial<Record<Fiesta, string>> = {
  navidad: "❄", invierno: "❄", sanvalentin: "❤", halloween: "🦇", otono: "🍂", primavera: "🌸", verano: "☀", nocheuni: "🎊", aguas: "💧", reyes: "✨",
};

/** 22 de diciembre: el número del club cantado como en el Teatro Real (con la voz del navegador). */
function SingButton({ number }: { number: string }) {
  const [on, setOn] = useState(false);
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  function sing() {
    try {
      const n = Number(number).toLocaleString("es-ES", { useGrouping: false });
      const u = new SpeechSynthesisUtterance(`${n}. ¡${n}! ¡Que toque, que toque!`);
      u.lang = "es-ES";
      u.pitch = 1.8;
      u.rate = 0.85;
      u.onend = () => setOn(false);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      setOn(true);
    } catch {}
  }
  return (
    <button onClick={sing} disabled={on} className="mt-3 rounded-lg bg-dorado px-3 py-1.5 text-sm font-bold text-negro hover:bg-dorado/90 disabled:opacity-60">
      {on ? "🎶 Cantando…" : "🎶 Cantar nuestro número"}
    </button>
  );
}

const SPARKS = Array.from({ length: 14 }, (_, i) => i);

/** Escucha los 7 toques y pinta el rayo, el modo final y los saludos de los días señalados. */
export function EasterEggs() {
  const [bolt, setBolt] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const music = useRef<Music | null>(null);
  const [sound, setSound] = useState(false);
  const fiesta = useFiesta();
  const [greet, setGreet] = useState<(Texto & { f: Fiesta; number?: string | null }) | null>(null);
  const [joke, setJoke] = useState(false);
  const gold = diaDeOro(fiesta);
  const home = usePathname() === "/";

  function startMusic() {
    music.current ??= createMusic("final", { volume: MUSIC_VOLUME, fadeIn: 2.5 });
    music.current.start();
    music.current.fade(MUSIC_VOLUME, 2.5); // por si ya estaba apagándose
    setSound(true);
  }
  function stopMusic(seconds?: number) {
    music.current?.stop(seconds);
    setSound(false);
  }
  function toggleMusic() {
    try { localStorage.setItem(MUSIC_KEY, sound ? "off" : "on"); } catch {}
    if (sound) stopMusic();
    else startMusic();
  }
  useEffect(() => () => music.current?.stop(0.2), []);
  // Tras recargar, el móvil no deja sonar nada hasta el primer toque
  useEffect(() => {
    if (!until || sound || !musicWanted()) return;
    const first = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.("#rv-final-aviso")) startMusic(); };
    document.addEventListener("click", first, { once: true, capture: true });
    return () => document.removeEventListener("click", first, true);
  }, [until, sound]);

  // Modo final guardado en esta pestaña (sobrevive a recargar)
  useEffect(() => {
    try {
      const v = Number(sessionStorage.getItem(FINAL_KEY));
      if (v > Date.now()) setUntil(v);
    } catch {}
  }, []);

  useEffect(() => {
    const on = () => {
      const u = Date.now() + FINAL_MS;
      setBolt((b) => b + 1);
      setUntil(u);
      try {
        sessionStorage.setItem(FINAL_KEY, String(u));
      } catch {}
      playCrowd();
      if (musicWanted()) startMusic(); // seguimos dentro del séptimo toque: el móvil deja sonar
      try {
        navigator.vibrate?.([40, 60, 40, 60, 120]);
      } catch {}
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  useEffect(() => {
    if (!bolt) return;
    if (!reduced()) {
      document.documentElement.classList.add("egg-shake");
      setTimeout(() => document.documentElement.classList.remove("egg-shake"), 500);
    }
    const t = setTimeout(() => setBolt(0), 2900);
    return () => clearTimeout(t);
  }, [bolt]);

  useEffect(() => {
    if (!until) {
      stopMusic();
      return;
    }
    let level = MUSIC_VOLUME;
    const tick = () => {
      const l = until - Date.now();
      if (l <= 0) return stopFinal();
      setLeft(l);
      // Los últimos segundos se va apagando; y en una gala, manda la gala
      if (l < 4000) music.current?.fade(0, l / 1000);
      else {
        const v = document.getElementById("rv-gala") ? 0 : MUSIC_VOLUME;
        if (v !== level) music.current?.fade((level = v), 1);
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until]);

  // El vestido dorado: durante la noche de final o todo el 31 de diciembre
  const dressed = !!until || gold;
  useEffect(() => {
    if (!dressed) return;
    document.documentElement.classList.add("rv-final");
    return () => document.documentElement.classList.remove("rv-final");
  }, [dressed]);

  // El rayo del 31: una vez por dispositivo (en pruebas, por pestaña), al irse la pantalla del escudo y sin nada abierto encima
  useEffect(() => {
    if (!gold || !home || !fiesta) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      if (busy()) { t = setTimeout(go, 700); return; }
      try {
        const store = sessionStorage.getItem(FIESTA_KEY) ? sessionStorage : localStorage;
        const key = `rv-rayo-oro-${fiesta.year}`;
        if (store.getItem(key)) return;
        store.setItem(key, "1");
      } catch { return; }
      setBolt((b) => b + 1);
    };
    const off = afterSplash(() => { t = setTimeout(go, 150); });
    return () => { off(); clearTimeout(t); };
  }, [gold, home, fiesta]);

  function stopFinal() {
    setUntil(null);
    try {
      sessionStorage.removeItem(FINAL_KEY);
    } catch {}
  }

  // Saludo de fiesta: el primero que no haya salido ya en este dispositivo (en pruebas, una vez por pestaña)
  useEffect(() => {
    if (!fiesta?.saludos.length) return;
    let pick: Fiesta | null = null;
    try {
      const store = sessionStorage.getItem(FIESTA_KEY) ? sessionStorage : localStorage;
      for (const x of fiesta.saludos) {
        const key = `rv-saludo-${x.key}`;
        if (store.getItem(key)) continue;
        store.setItem(key, "1");
        pick = x.f;
        break;
      }
    } catch {
      pick = fiesta.saludos[0].f;
    }
    if (!pick) return;
    const f = pick;
    let alive = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    // Los de datos se piden al servidor; si no llegan, el saludo de siempre
    const text: Promise<Texto> = CON_DATOS.includes(f)
      ? fiestaSaludo(f).then((x) => x ?? saludoDe(f, fiesta.year)).catch(() => saludoDe(f, fiesta.year))
      : Promise.resolve(saludoDe(f, fiesta.year));
    const go = () => {
      if (!alive) return;
      if (busy() || document.querySelector(".egg-rayo")) t = setTimeout(go, 1000);
      else text.then((x) => alive && setGreet({ f, ...x }));
    };
    const off = afterSplash(() => { t = setTimeout(go, 900); });
    return () => {
      alive = false;
      off();
      clearTimeout(t);
    };
  }, [fiesta]);

  // Los cortos se van solos; los que traen lista (carta de Reyes, parte…) se cierran a mano
  useEffect(() => {
    if (!greet || greet.lines?.length || greet.f === "inocentes") return;
    const t = setTimeout(() => setGreet(null), 9000);
    return () => clearTimeout(t);
  }, [greet]);

  // Nochevieja Universitaria: la app se queda un poco «perjudicada» un rato
  useEffect(() => {
    if (greet?.f !== "nocheuni" || reduced()) return;
    const html = document.documentElement;
    html.classList.add("egg-perjudicada");
    const t = setTimeout(() => html.classList.remove("egg-perjudicada"), 7000);
    return () => {
      clearTimeout(t);
      html.classList.remove("egg-perjudicada");
    };
  }, [greet]);

  const mm = Math.floor(left / 60000);
  const ss = String(Math.floor(left / 1000) % 60).padStart(2, "0");
  const s = greet;

  return (
    <>
      <NightLoader />
      {bolt > 0 && (
        <div key={bolt} aria-hidden className="egg-rayo pointer-events-none fixed inset-0 z-[70] overflow-hidden">
          <div className="egg-dim absolute inset-0" />
          <div className="egg-flash absolute inset-0" />
          <svg className="egg-bolt absolute left-1/2 top-0 h-full w-[min(70vw,420px)] -translate-x-1/2" viewBox="0 0 100 200" preserveAspectRatio="none">
            <path d="M68 0 L30 92 L52 92 L22 200 L80 74 L56 74 L86 0 Z" fill="#D5AF32" stroke="#fff6d0" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative">
              {SPARKS.map((i) => (
                <span key={i} className="egg-spark absolute left-1/2 top-1/2 h-2 w-2 rounded-full"
                  style={{ ["--a" as string]: `${(360 / SPARKS.length) * i}deg`, background: i % 3 ? "#D5AF32" : "#fff", animationDelay: `${0.45 + (i % 4) * 0.04}s` }} />
              ))}
              <p className="egg-grito sport whitespace-nowrap text-center text-5xl font-black italic leading-none text-dorado sm:text-7xl">¡Aúpa Rayo!</p>
            </div>
          </div>
        </div>
      )}

      {dressed && <div aria-hidden className="egg-final-bg pointer-events-none fixed inset-0 -z-10" />}
      {until && (
        <>
          <div id="rv-final-aviso" role="status" className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] right-3 z-40 flex items-center gap-2 rounded-full bg-negro py-1 pl-3 pr-1 text-xs font-bold text-dorado shadow-xl ring-1 ring-dorado/60 lg:bottom-4">
            <span aria-hidden>🏆</span>
            <span className="sport tracking-wide">Noche de final · {mm}:{ss}</span>
            <span className="flex">
              <button type="button" onClick={toggleMusic} aria-label={sound ? "Silenciar la música" : "Poner la música"} className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white">{sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
              <button type="button" onClick={stopFinal} aria-label="Salir del modo noche de final" className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white"><X size={16} /></button>
            </span>
          </div>
        </>
      )}

      <InocentesClass />
      <InocenteToast />
      <RanaEgg />

      {s && (
        <div role="status" className="fixed inset-x-3 top-[calc(var(--arriba)+4.5rem)] z-50 mx-auto max-w-sm lg:top-[calc(var(--arriba)+1.5rem)]">
          {!reduced() && (
            <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
              {Array.from({ length: 36 }, (_, i) => (
                <span key={i} className={PARTICLE[s.f] ? "egg-snow" : "egg-gold"}
                  style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.35}s`, animationDuration: `${3.5 + (i % 5) * 0.6}s` }}>
                  {PARTICLE[s.f] ?? "✦"}
                </span>
              ))}
            </div>
          )}
          <div className="relative max-h-[calc(100dvh-8rem)] animate-pop overflow-y-auto rounded-2xl border-l-4 border-dorado bg-negro p-4 pr-10 text-white shadow-2xl ring-1 ring-dorado/50">
            <button onClick={() => setGreet(null)} aria-label="Cerrar" className="absolute right-2 top-2 rounded-lg p-1 text-white/70 hover:text-white"><X size={18} /></button>
            {s.f === "inocentes" && joke ? (
              <div className="relative flex items-start gap-3">
                <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">🎭</span>
                <div>
                  <p className="sport text-xl font-black leading-tight text-dorado">¡Inocente, inocente!</p>
                  <p className="mt-1 text-sm text-white/85">Ni millones ni bocadillo: hoy es 28 de diciembre. Y no te fíes mucho de lo que veas hoy en la app… mira bien el escudo.</p>
                </div>
              </div>
            ) : (
              <div className="relative flex items-start gap-3">
                <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">{s.emoji}</span>
                <div className="min-w-0">
                  {s.f === "inocentes" && <p className="text-[11px] font-black uppercase tracking-widest text-rojo">La Voz del Rayo · exclusiva</p>}
                  <p className="sport text-xl font-black leading-tight text-dorado">{s.title}</p>
                  <p className="mt-1 text-sm text-white/85">{s.text}</p>
                  {!!s.lines?.length && (
                    <ul className="mt-2 space-y-1.5 text-sm text-white/90">
                      {s.lines.map((l, i) => <li key={i} className="anim-rise" style={{ animationDelay: `${i * 120}ms` }}>{l}</li>)}
                    </ul>
                  )}
                  {s.f === "inocentes" && (
                    <button onClick={() => setJoke(true)} className="mt-3 rounded-lg bg-rojo px-3 py-1.5 text-sm font-bold text-white hover:bg-rojo/90">Leer la noticia</button>
                  )}
                  {/* 5.9.0 · En Inicio, el saludo lleva a la felicitación con su cromo */}
                  {s.f === "navidad" && document.getElementById("felicitacion") && (
                    <button onClick={() => { document.getElementById("felicitacion")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" }); setGreet(null); }}
                      className="mt-3 rounded-lg bg-dorado px-3 py-1.5 text-sm font-bold text-negro hover:bg-dorado/90">🎁 Ver mi felicitación</button>
                  )}
                  {s.f === "gordo" && s.number && <SingButton number={s.number} />}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
