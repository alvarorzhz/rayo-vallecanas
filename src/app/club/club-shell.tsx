import Link from "next/link";
import { cookies } from "next/headers";
import { WebVisitTracker } from "@/components/web-visit-tracker";
import { TEMA_WEB } from "@/lib/sistema/tema";
import { CalendarDays, Newspaper, Trophy } from "lucide-react";

/** Apartados de la web del club. */
const PAGES = [
  { href: "/club/partidos", label: "Partidos", icon: CalendarDays },
  { href: "/club/clasificacion", label: "Clasificación", icon: Trophy },
  { href: "/noticias", label: "La Voz", icon: Newspaper },
];

/** 5.18.0 · Lo común de las páginas de la web del club: fondo de estadio, cabecera con los apartados y pie. 5.40.0 · La portada cambia el fondo por su foto (`backdrop`). */
export async function ClubShell({ path, backdrop, children }: { path: "/" | "/club/partidos" | "/club/clasificacion" | "/club/juega"; backdrop?: React.ReactNode; children: React.ReactNode }) {
  const home = path === "/";
  // 5.24.1 · Quien usa la app tiene en «/» su Inicio: para él la portada de la web está en /club (src/proxy.ts)
  const homeHref = (await cookies()).has("rv-app") ? "/club" : "/";
  const Name = home ? "h1" : "p";
  const brand = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/escudo.png" alt="Escudo del Rayo Vallecañas" width={34} height={40} className="shrink-0 drop-shadow-lg" />
      <div className="min-w-0">
        <Name className="sport truncate text-xl font-black leading-none">Rayo <span className="text-dorado">Vallecañas</span></Name>
        <span className="block text-xs text-white/70">Fútbol 7 · Salamanca</span>
      </div>
    </>
  );
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-negro text-white" {...{ [TEMA_WEB]: "" }}>
      {/* 5.24.1 · En «/» el modo oscuro ya se ha puesto antes de saber que es la web: se quita antes de pintar */}
      <script dangerouslySetInnerHTML={{ __html: "window.__rvTema&&window.__rvTema()" }} />
      {backdrop ?? (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(210,13,23,0.4),transparent_62%)]" />
          <span className="md-light md-light-l" /><span className="md-light md-light-r" />
          <svg className="absolute inset-x-0 bottom-0 h-1/3 w-full opacity-[0.06]" viewBox="0 0 400 200" preserveAspectRatio="none">
            <g fill="none" stroke="#fff" strokeWidth="2"><line x1="0" y1="2" x2="400" y2="2" /><circle cx="200" cy="2" r="60" /><rect x="120" y="140" width="160" height="60" /><rect x="165" y="178" width="70" height="22" /></g>
          </svg>
        </div>
      )}

      <header className={`relative z-[2] mx-auto w-full px-4 pt-[calc(var(--arriba)+0.9rem)] sm:px-6 ${backdrop ? "web-cabecera" : "max-w-5xl"}`}>
        <div className="flex items-center justify-between gap-3">
          {home ? <div className="flex min-w-0 items-center gap-2.5">{brand}</div> : <Link href={homeHref} prefetch={false} className="flex min-w-0 items-center gap-2.5">{brand}</Link>}
          <Link href="/login" prefetch={false} className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white/90 ring-1 ring-white/15 hover:text-dorado">Soy del equipo</Link>
        </div>
        <nav aria-label="Web del club" className="mt-3 flex border-y border-white/15">
          {PAGES.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} prefetch={false} aria-current={href === path ? "page" : undefined}
              className={`-mb-px flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-1 text-sm font-bold ${href === path ? "border-dorado text-dorado" : "border-transparent text-white/85 hover:text-dorado"}`}>
              <Icon size={16} aria-hidden className="shrink-0" /> {label}
            </Link>
          ))}
        </nav>
      </header>

      {children}

      <WebVisitTracker />
      <footer className="relative mt-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-center text-xs text-white/60">
        <p>Rayo Vallecañas, equipo de fútbol 7 de Salamanca</p>
        <Link href="/privacidad" prefetch={false} className="inline-block py-2 hover:text-dorado">Política de privacidad</Link>
      </footer>
    </div>
  );
}
