import { Bus, ClipboardPen, Coins, Goal, Handshake, HeartHandshake, Receipt, ShieldCheck, Shirt, Ticket, Trophy, UtensilsCrossed, Wallet } from "lucide-react";
import { Ball } from "@/components/squad/ball";
import { categoryArt, type CategoryArt } from "@/lib/finanzas/category-art";
import type { FinanceKind } from "@/lib/finanzas/finance";

const ICON: Record<Exclude<CategoryArt, "gear" | "referee">, typeof Bus> = {
  fee: Wallet, lottery: Ticket, sponsor: Handshake, prize: Trophy, help: HeartHandshake, kit: Shirt, signup: ClipboardPen, pitch: Goal,
  travel: Bus, insurance: ShieldCheck, food: UtensilsCrossed, income: Coins, expense: Receipt,
};

/** Las dos tarjetas del árbitro. */
function Cards({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <rect x="4" y="5" width="9" height="13" rx="1.5" transform="rotate(-12 8.5 11.5)" fill="#F5B800" stroke="#080808" strokeOpacity=".35" />
      <rect x="11" y="6" width="9" height="13" rx="1.5" transform="rotate(8 15.5 12.5)" fill="#D20D17" stroke="#fff" strokeOpacity=".7" />
    </svg>
  );
}

/** Dibujo de una categoría de Finanzas, solo el trazo. */
export function CategoryGlyph({ name, kind, size = 18 }: { name: string | null | undefined; kind: FinanceKind; size?: number }) {
  const art = categoryArt(name, kind);
  if (art === "gear") return <Ball size={size} />;
  if (art === "referee") return <Cards size={size + 2} />;
  const Icon = ICON[art];
  return <Icon size={size} aria-hidden />;
}

/** El dibujo en su ficha: con el filo verde si entra dinero y rojo si sale. */
export function CategoryIcon({ name, kind, size = 40, muted = false }: { name: string | null | undefined; kind: FinanceKind; size?: number; muted?: boolean }) {
  return (
    <span aria-hidden style={{ width: size, height: size }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gris text-negro/80 ring-1 ring-black/5 ${muted ? "opacity-50 grayscale" : ""}`}>
      <CategoryGlyph name={name} kind={kind} size={Math.round(size * 0.48)} />
      <span className={`absolute inset-x-0 bottom-0 h-1 ${kind === "income" ? "bg-green-600" : "rojo-fijo bg-rojo"}`} />
    </span>
  );
}
