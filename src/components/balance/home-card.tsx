import { CalmLink as Link } from "@/components/calm-link";
import { MiniFace } from "@/components/news/mini-face";
import type { BalanceHome } from "@/lib/temporada/balance-server";

/** 5.12.0 · Inicio, en el parón: Don Rayo ha puesto nota al equipo. La nota no se cuenta aquí. */
export function BalanceCard({ b }: { b: BalanceHome }) {
  return (
    <Link href="/partidos/balance" data-testid="balance-inicio" className="group relative mb-6 flex items-center gap-4 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg ring-1 ring-dorado/40 transition hover:shadow-xl">
      <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#1a1816] ring-2 ring-dorado"><MiniFace /></span>
      <span className="relative min-w-0 flex-1">
        <span className="sport block text-xs font-black uppercase tracking-[0.2em] text-dorado">Balance del {b.league}</span>
        <span className="sport block text-2xl font-black leading-tight">Don Rayo os pone nota</span>
        <span className="block text-sm text-white/75">{b.final ? "La definitiva. Escúchalo y mira el boletín del equipo." : "Escúchalo y mira el boletín del equipo."}</span>
      </span>
      <span aria-hidden className="relative shrink-0 text-sm font-bold text-dorado transition group-hover:translate-x-0.5">→</span>
    </Link>
  );
}
