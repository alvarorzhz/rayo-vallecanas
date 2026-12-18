"use client";
import { usePlayOnce } from "./play";

export type TvCaptionItem = { key: string; tag: string; name: string; extra?: string };

/**
 * 4.71.0 · Rótulo de tele: los goleadores del post partido entran como en una retransmisión (etiqueta roja, nombre
 * en negro y, si hay, un dato en dorado), uno detrás de otro. Sale una vez por partido y dispositivo; después,
 * quietos. Con «reducir movimiento», quietos siempre.
 */
export function TvCaptions({ playKey, items }: { playKey: string; items: TvCaptionItem[] }) {
  const play = usePlayOnce(playKey, items.length > 0);
  return (
    <ul className={`flex flex-col items-start gap-1.5 ${play ? "tv-play" : ""}`}>
      {items.map((x, i) => (
        <li key={x.key} className="tv-cap" style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
          <span className="tv-cap-tag sport">{x.tag}</span>
          <span className="tv-cap-name sport">{x.name}</span>
          {x.extra && <span className="tv-cap-extra">{x.extra}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 4.71.0 · Lo mismo para un bloque entero (el MVP): entra barriendo como un rótulo, una vez por partido. */
export function TvWipe({ playKey, className = "", children }: { playKey: string; className?: string; children: React.ReactNode }) {
  const play = usePlayOnce(playKey);
  return <div className={`${className} ${play ? "tv-wipe" : ""}`}>{children}</div>;
}
