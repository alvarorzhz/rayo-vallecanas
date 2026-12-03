"use client";
import { usePlayOnce } from "./play";

/**
 * 4.50.0 · Aviso de «Movimiento guardado» de Finanzas con su hucha: con un ingreso caen tres monedas por la
 * ranura y la hucha da un saltito; con un gasto sale una moneda volando. Quieta con «reducir movimiento».
 */
export function PiggyFlash({ kind, text, playKey }: { kind: "income" | "expense"; text: string; playKey: string | null }) {
  const play = usePlayOnce(playKey);
  const income = kind === "income";
  return (
    <div role="status" className={`mb-4 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${income ? "bg-green-50 text-green-800" : "bg-rojo/[0.07] text-negro/80"}`}>
      <span aria-hidden className={`piggy ${play ? (income ? "is-in" : "is-out") : ""}`}>
        <i className="piggy-coin" /><i className="piggy-coin" /><i className="piggy-coin" />
        <span className="piggy-jar">
          <svg viewBox="0 0 24 24" width="14" height="14"><path d="M13 2 4 14h6l-1 8 9-12h-6z" fill="currentColor" /></svg>
        </span>
      </span>
      <span>{text}</span>
    </div>
  );
}
