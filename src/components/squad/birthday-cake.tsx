"use client";
import { voiceOver } from "@/components/fx/music";
import { useEffect, useState } from "react";
import { Confetti } from "@/components/matches/matchday-fx";

/**
 * 4.35.0 · Sopla las velas: la tarta del cumpleañero lleva una vela por cada felicitación.
 * Un toque las apaga, salta el confeti y suena el «cumpleaños feliz» con la grada (Web Audio del
 * propio móvil, sin descargar nada). Queda soplada en este dispositivo para el resto del día.
 */
export function BirthdayCake({ candles, storageKey }: { candles: number; storageKey: string }) {
  const n = Math.max(1, Math.min(15, candles));
  const [blown, setBlown] = useState(false);
  const [party, setParty] = useState(0);
  useEffect(() => {
    try { if (localStorage.getItem(storageKey) === "1") setBlown(true); } catch { /* sin almacenamiento */ }
  }, [storageKey]);

  const blow = () => {
    if (blown) { setParty((p) => p + 1); stadiumSong(); return; }
    setBlown(true);
    setParty((p) => p + 1);
    try { localStorage.setItem(storageKey, "1"); } catch { /* sin almacenamiento: dura lo que la pantalla */ }
    stadiumSong();
    try { navigator.vibrate?.([30, 40, 30]); } catch { /* nada */ }
  };

  // Las velas, repartidas por la tarta de arriba (de 60 a 140)
  const xs = Array.from({ length: n }, (_, i) => (n === 1 ? 100 : 62 + (i * 76) / (n - 1)));
  return (
    <div className="mt-4">
      {party > 0 && <Confetti key={party} pieces={70} />}
      <button type="button" onClick={blow} className="bday-cake group mx-auto block w-full max-w-[16rem] rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-dorado"
        aria-label={blown ? "Velas sopladas. Toca para otra ronda de cumpleaños feliz" : `Soplar las ${n} velas`}>
        <svg viewBox="0 0 200 150" className="block h-auto w-full" aria-hidden>
          <ellipse cx="100" cy="138" rx="86" ry="9" fill="#ffffff22" />
          {/* Piso de abajo */}
          <rect x="30" y="92" width="140" height="42" rx="8" fill="#111" stroke="#D5AF32" strokeWidth="2" />
          <path d="M30 104 q10 10 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#D20D17" strokeWidth="5" />
          {/* Piso de arriba */}
          <rect x="52" y="62" width="96" height="34" rx="7" fill="#D20D17" stroke="#D5AF32" strokeWidth="2" />
          <path d="M52 70 q8 9 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#fff" strokeWidth="4" />
          <text x="100" y="125" textAnchor="middle" className="bday-cake-text">⚡ RAYO ⚡</text>
          {xs.map((x, i) => (
            <g key={i}>
              <rect x={x - 2.5} y="40" width="5" height="23" rx="1.5" fill={i % 2 ? "#D5AF32" : "#fff"} />
              <path d={`M${x - 2.5} 46 l5 -3 M${x - 2.5} 53 l5 -3 M${x - 2.5} 60 l5 -3`} stroke={i % 2 ? "#fff" : "#D20D17"} strokeWidth="1.5" />
              {blown ? (
                <g className="bday-smoke" style={{ animationDelay: `${(i % 5) * 0.08}s` }}>
                  <path d={`M${x} 38 q-4 -6 0 -11 t0 -11`} stroke="#ffffffaa" strokeWidth="2" fill="none" strokeLinecap="round" />
                </g>
              ) : (
                <g className="bday-flame" style={{ animationDelay: `${(i % 4) * 0.13}s`, transformOrigin: `${x}px 38px` }}>
                  <path d={`M${x} 26 C${x + 5} 32 ${x + 4} 38 ${x} 39 C${x - 4} 38 ${x - 5} 32 ${x} 26 Z`} fill="#FFB020" />
                  <path d={`M${x} 31 C${x + 2} 34 ${x + 2} 37 ${x} 38 C${x - 2} 37 ${x - 2} 34 ${x} 31 Z`} fill="#FFF3B0" />
                </g>
              )}
            </g>
          ))}
        </svg>
      </button>
      <p className="mt-1 text-center text-sm font-bold text-dorado" aria-live="polite">
        {blown ? "¡Deseo pedido! No lo cuentes, que no se cumple. 🤫" : candles < 1 ? "Tu vela. ¡Toca y sopla!" : `${n === 1 ? "Tu vela" : `Tus ${n} velas`}: una por felicitación. ¡Toca y sopla!`}
      </p>
    </div>
  );
}

/** «Cumpleaños feliz» con metales y la grada de fondo. Solo después de tocar (los navegadores lo exigen). */
function stadiumSong() {
  let ctx: AudioContext;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    void ctx.resume();
  } catch { return; }
  try {
    const G4 = 392, A4 = 440, B4 = 493.9, C5 = 523.3, D5 = 587.3, E5 = 659.3, F5 = 698.5, G5 = 784;
    // [nota, pulsos]
    const song: [number, number][] = [
      [G4, 0.75], [G4, 0.25], [A4, 1], [G4, 1], [C5, 1], [B4, 2],
      [G4, 0.75], [G4, 0.25], [A4, 1], [G4, 1], [D5, 1], [C5, 2],
      [G4, 0.75], [G4, 0.25], [G5, 1], [E5, 1], [C5, 1], [B4, 1], [A4, 2],
      [F5, 0.75], [F5, 0.25], [E5, 1], [C5, 1], [D5, 1], [C5, 2.5],
    ];
    const beat = 0.42;
    const out = ctx.createGain();
    out.gain.value = 0.22;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    lp.connect(out).connect(ctx.destination);
    let t = ctx.currentTime + 0.25;
    const t0 = t;
    for (const [f, d] of song) {
      const len = d * beat;
      // Dos osciladores algo desafinados: suena a charanga
      for (const detune of [-6, 7]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
        g.gain.setValueAtTime(0.5, t + len * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.95);
        o.connect(g).connect(lp);
        o.start(t);
        o.stop(t + len);
      }
      t += len;
    }
    // La grada: ruido grave que acompaña y sube al final
    const secs = t - t0 + 2.5;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 750;
    band.Q.value = 0.5;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.exponentialRampToValueAtTime(0.18, t0 + 0.6);
    cg.gain.setValueAtTime(0.18, t - 0.6);
    cg.gain.exponentialRampToValueAtTime(0.6, t + 0.3);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + secs);
    src.connect(band).connect(cg).connect(ctx.destination);
    src.start(t0);
    voiceOver("cumple", true); // la música de fondo, si la hay, se calla
    setTimeout(() => { voiceOver("cumple", false); void ctx.close().catch(() => {}); }, (secs + 1) * 1000);
  } catch { /* sin sonido */ }
}
