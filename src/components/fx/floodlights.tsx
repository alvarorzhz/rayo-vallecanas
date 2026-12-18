"use client";
import { usePlayOnce } from "./play";

const LAMPS = 6;

/** Una fila de focos en lo alto de la portada, como las torres de luz del campo. */
function Tower({ side }: { side: "l" | "r" }) {
  return (
    <span className={`fl-tower fl-tower-${side}`}>
      {Array.from({ length: LAMPS }, (_, i) => (
        // De fuera hacia dentro: la torre de la izquierda enciende de izquierda a derecha y la otra al revés
        <span key={i} className="fl-lamp" style={{ animationDelay: `${(side === "l" ? i : LAMPS - 1 - i) * 75 + (side === "r" ? 40 : 0)}ms` }} />
      ))}
    </span>
  );
}

/**
 * 4.71.0 · Focos de la portada de Inicio. La primera vez que se ve cada fase de un partido (la semana, la víspera, el
 * día…) los focos se encienden uno a uno con su parpadeo y después salen los haces de luz; el resto de veces ya
 * están encendidos. Con «reducir movimiento», encendidos y quietos.
 */
export function Floodlights({ playKey }: { playKey: string }) {
  const play = usePlayOnce(playKey);
  return (
    <div aria-hidden className={`absolute inset-0 ${play ? "fl-power" : ""}`}>
      <span className="fl-beams">
        <span className="md-light md-light-l" />
        <span className="md-light md-light-r" />
      </span>
      <Tower side="l" />
      <Tower side="r" />
    </div>
  );
}
