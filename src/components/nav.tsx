"use client";
import { CalmLink as Link } from "@/components/calm-link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ShoppingBag, Users, ScrollText, LogOut, Newspaper } from "lucide-react";
import { BoardIcon, CoinsIcon, CrestIcon, KitIcon, MatchdayIcon, TicketIcon } from "@/components/club-icons";
import { signOut } from "@/app/login/actions";
import { Avatar } from "@/components/avatar";
import { CrestEgg } from "@/components/easter-eggs";
import { anchorShift } from "@/lib/sistema/nav-anchor";

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; soon?: boolean; mobile?: boolean; also?: string[]; not?: string[] };

// 4.40.0 · Las pestañas principales llevan los iconos propios del club (components/club-icons.tsx)
const ICONS = { Home: CrestIcon, Ticket: TicketIcon, ShoppingBag, Users, ScrollText, Wallet: CoinsIcon, Shirt: KitIcon, CalendarDays: MatchdayIcon, Settings: BoardIcon, Newspaper };
/** El detalle del icono (rayo, balón, franja…) en dorado en la pestaña activa. */
const GOLD = { "--a": "var(--color-dorado)" } as React.CSSProperties;

function isActive(path: string, href: string, also: string[] = [], not: string[] = []) {
  const under = (h: string) => path === h || path.startsWith(h + "/");
  return href === "/" ? path === "/" : (under(href) && !not.some(under)) || also.some(under);
}

export function Sidebar({ items, name, role, version, avatar, win = null }: {
  items: NavItem[]; name: string; role: string; version?: string; avatar?: string | null;
  /** 4.71.0 · Última victoria: el escudo brilla (components/easter-eggs.tsx). */
  win?: { id: string; label: string } | null;
}) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-negro pt-[var(--arriba)] text-white lg:flex">
      <Link href="/" className="franja relative flex items-center gap-3 overflow-hidden border-b border-white/10 px-5 py-6">
        <CrestEgg width={44} height={52} win={win} />
        <div className="relative leading-none">
          <div className="sport text-2xl font-black">Rayo</div>
          <div className="sport text-sm font-bold tracking-[0.2em] text-dorado">Vallecañas</div>
        </div>
      </Link>
      <nav aria-label="Menú principal" className="flex-1 space-y-1 overflow-y-auto p-3">
        {items.map((it) => {
          const Icon = ICONS[it.icon];
          if (it.soon)
            return (
              <div key={it.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/30">
                <Icon size={18} /> {it.label}
                <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[11px] uppercase">Pronto</span>
              </div>
            );
          const active = isActive(path, it.href, it.also, it.not);
          return (
            <Link
              aria-current={active ? "page" : undefined}
              key={it.href}
              href={it.href}
              data-tour={it.href}
              className={`group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-[15px] font-semibold transition ${
                active ? "bg-rojo text-white shadow-[0_6px_16px_-8px_rgba(210,13,23,0.9)]" : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              {active && <span aria-hidden className="absolute -right-2 top-0 h-full w-5 -skew-x-[20deg] bg-dorado/80" />}
              <span style={active ? GOLD : undefined} className="flex"><Icon size={18} className="transition group-hover:scale-110" /></span> {it.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/perfil" data-tour="/perfil" className="-m-1 flex items-center gap-3 rounded-xl p-1 hover:bg-white/10" title="Mi perfil">
          <Avatar name={name} url={avatar} size={40} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block text-xs text-dorado">{role}</span>
          </span>
        </Link>
        <div className="mt-3 flex items-center justify-between">
          <form action={signOut}>
            <button className="flex items-center gap-2 text-xs text-white/60 hover:text-white">
              <LogOut size={14} /> Cerrar sesión
            </button>
          </form>
          {version && <Link href="/novedades" className="text-xs text-white/60 hover:text-dorado">v{version}</Link>}
        </div>
      </div>
    </aside>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  // Caben 6 botones: si sobran, se quitan los del medio y «Gestión» (el último) se queda siempre
  const all = items.filter((i) => !i.soon && i.mobile !== false);
  const visible = all.length > 6 ? [...all.slice(0, 5), all[all.length - 1]] : all;
  const activeIdx = visible.findIndex((it) => isActive(path, it.href, it.also, it.not));
  const ref = useRef<HTMLElement>(null);
  useAnchorToScreenBottom(ref);
  usePlainOnSlowPhones(ref);
  return (
    // 5.47.0 · El <nav> sigue pegado al borde de abajo (es lo que mide useAnchorToScreenBottom) pero es transparente y
    // deja pasar los toques; lo que se ve es la cápsula de vidrio de dentro (.barra-vidrio en globals.css).
    <nav
      ref={ref}
      aria-label="Menú principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2.5 pb-[var(--bajo-barra)] lg:hidden print:hidden"
    >
     <div className="barra-vidrio pointer-events-auto relative mx-auto grid max-w-xl px-1" style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}>
      {/* Marcador rojo: se desliza de una pestaña a otra */}
      <span
        aria-hidden
        className={`nav-slider pointer-events-none absolute left-1 top-2 flex justify-center ${activeIdx < 0 ? "opacity-0" : ""}`}
        style={{ width: `calc((100% - 0.5rem) / ${visible.length})`, transform: `translateX(${Math.max(activeIdx, 0) * 100}%)` }}
      >
        <span className="barra-marca h-8 w-12 -skew-x-[10deg] rounded-xl" />
      </span>
      {visible.map((it) => {
        const Icon = ICONS[it.icon];
        const active = isActive(path, it.href, it.also, it.not);
        return (
          <Link
            key={it.href}
            href={it.href}
            data-tour={it.href}
            aria-current={active ? "page" : undefined}
            className={`nav-tab relative flex min-w-0 flex-col items-center gap-1 pb-1.5 pt-2 text-xs font-semibold transition-colors duration-200 ${active ? "text-white" : "text-white/85"}`}
          >
            <span className="nav-ico flex h-8 w-12 items-center justify-center" style={active ? GOLD : undefined}>
              <Icon key={active ? "on" : "off"} size={20} className={active ? "nav-ico-on" : ""} />
            </span>
            <span className="max-w-full truncate px-1">{it.label}</span>
          </Link>
        );
      })}
     </div>
    </nav>
  );
}

/**
 * 5.47.0 · Los móviles Android con poca memoria (4 GB o menos) llevan la barra lisa: misma forma, sin difuminar lo de detrás.
 * El iPhone no dice su memoria y se queda con el vidrio; quien pide «Reducir transparencia» la ve lisa por CSS.
 */
function usePlainOnSlowPhones(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    if (memory && memory <= 4 && ref.current) ref.current.dataset.lisa = "1";
  }, [ref]);
}

/** Campos donde se escribe con el teclado del móvil (no casillas ni botones). */
function isTyping(el: Element | null) {
  if (!el) return false;
  if ((el as HTMLElement).isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  return el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|reset|range|file|color|image)$/.test(el.type);
}

/**
 * Mantiene la barra inferior pegada al borde de abajo de la pantalla (v4.12.1).
 * En el iPhone (Safari y la app instalada) una barra «fixed» se puede quedar flotando más arriba:
 * con el teclado abierto, justo después de cerrarlo o mientras la barra de Safari se encoge.
 * Aquí se mide dónde termina de verdad lo visible (visualViewport) y se corrige el hueco.
 * Mientras se escribe con el teclado la barra se esconde, como en las apps nativas.
 * 4.63.2 · La cuenta va en lib/sistema/nav-anchor.ts: ya no sube la barra a media pantalla si iOS se queda con la altura del teclado.
 */
function useAnchorToScreenBottom(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const nav = ref.current;
    const vv = window.visualViewport;
    if (!nav || !vv) return;
    let shift = 0;
    let raf = 0;
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const place = () => {
      raf = 0;
      const { keyboard, shift: next } = anchorShift({
        innerHeight: window.innerHeight,
        vvHeight: vv.height,
        vvOffsetTop: vv.offsetTop,
        vvScale: vv.scale,
        typing: isTyping(document.activeElement),
        standalone,
        naturalBottom: nav.getBoundingClientRect().bottom - shift,
      });
      if (keyboard !== (nav.dataset.keyboard === "1")) nav.dataset.keyboard = keyboard ? "1" : "";
      if (next !== shift) {
        shift = next;
        nav.style.translate = shift ? `0 ${shift}px` : "";
      }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(place); };
    // Al cerrar el teclado iOS tarda en recolocar lo fijo: se vuelve a medir cuando termina
    const settle = () => {
      schedule();
      setTimeout(schedule, 120);
      setTimeout(schedule, 400);
    };
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", settle);
    document.addEventListener("focusin", settle);
    document.addEventListener("focusout", settle);
    document.addEventListener("visibilitychange", settle);
    window.addEventListener("pageshow", settle);
    place();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", settle);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", settle);
      document.removeEventListener("visibilitychange", settle);
      window.removeEventListener("pageshow", settle);
    };
  }, [ref]);
}
