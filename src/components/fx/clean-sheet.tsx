"use client";
import { usePlayOnce } from "./play";

/**
 * 4.49.0 · Resultado sin goles en contra: chapa «Portería a cero» con un guante que baja y la atrapa.
 * Se mueve la primera vez que se ve el resultado de ese partido en el dispositivo.
 */
export function CleanSheet({ matchId, className = "" }: { matchId: string; className?: string }) {
  const play = usePlayOnce(`clean:${matchId}`);
  return (
    <span className={`clean-sheet ${play ? "is-playing" : ""} ${className}`}>
      <svg aria-hidden viewBox="0 0 62 72" className="clean-glove">
        <g fill="#D5AF32" stroke="#080808" strokeWidth="3" strokeLinejoin="round">
          <rect x="12" y="4" width="9" height="30" rx="4.5" /><rect x="22" y="1" width="9" height="32" rx="4.5" />
          <rect x="32" y="2" width="9" height="31" rx="4.5" /><rect x="42" y="7" width="8" height="27" rx="4" />
          <path d="M10 28h42v18c0 8-6 14-14 14H24c-8 0-14-6-14-14z" />
          <rect x="1" y="30" width="10" height="20" rx="5" transform="rotate(-24 6 40)" />
        </g>
        <rect x="14" y="58" width="34" height="12" rx="3" fill="#D20D17" stroke="#080808" strokeWidth="3" />
      </svg>
      Portería a cero
    </span>
  );
}
