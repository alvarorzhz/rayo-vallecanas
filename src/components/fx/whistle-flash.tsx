"use client";
import { createPortal } from "react-dom";

/**
 * 4.49.0 · Acta en vivo, al confirmar el final: suena el silbato (vibra con tres ondas) y el marcador pasa a
 * «FINAL» con un golpe dorado. Se queda mientras se guarda el acta; al terminar la app cambia de pantalla sola.
 */
export function WhistleFlash({ score }: { score: string }) {
  return createPortal(
    <div role="status" aria-live="polite" className="whistle-flash fixed inset-0 z-[95] grid place-items-center bg-black/55 px-4">
      <div className="whistle-card relative flex flex-col items-center gap-2 rounded-3xl bg-negro px-6 pb-5 pt-12 text-white shadow-2xl ring-2 ring-dorado">
        <span aria-hidden className="whistle-icon absolute -top-7 left-1/2 -ml-8 block h-14 w-16">
          <svg viewBox="0 0 44 30" width="64" height="44">
            <rect x="22" y="6" width="20" height="8" rx="2" fill="#D5AF32" stroke="#080808" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="12" fill="#D5AF32" stroke="#080808" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="4" fill="#080808" />
          </svg>
          <i className="whistle-wave" /><i className="whistle-wave" /><i className="whistle-wave" />
        </span>
        <span className="whistle-final sport text-sm font-black tracking-[0.3em] text-dorado">FINAL DEL PARTIDO</span>
        <span className="sport text-center text-3xl font-black leading-tight sm:text-4xl">{score}</span>
        <span className="text-xs text-white/60">Guardando el acta…</span>
      </div>
    </div>,
    document.body,
  );
}
