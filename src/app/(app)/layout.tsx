import { CalmLink as Link } from "@/components/calm-link";
import { getSession } from "@/lib/sistema/session";
import { Avatar } from "@/components/avatar";
import { PushPrompt } from "@/components/push-prompt";
import { BottomNav, Sidebar, type NavItem } from "@/components/nav";
import { CrestEgg } from "@/components/easter-eggs";
import { Suspense } from "react";
import { WhatsNew } from "@/components/whats-new";
import { NavProgress } from "@/components/nav-progress";
import { QuickOpen } from "@/components/quick-open";
import { NavWatch, Stage } from "@/components/last-view";
import { PageWipe } from "@/components/page-wipe";
import { ButtonSpark } from "@/components/button-spark";
import { RefreshOnVisit } from "@/components/refresh-on-visit";
import { UsageTracker } from "@/components/usage-tracker";
import { ErrorReporter } from "@/components/error-reporter";
import { announceWindow, APP_VERSION, CHANGELOG } from "@/lib/sistema/changelog";
import { Tour } from "@/components/tour";
import { EasterEggs } from "@/components/easter-eggs";
import { buildTour, TOUR_VERSION } from "@/lib/sistema/tour";
import { createClient } from "@/lib/supabase/server";
import { getHeaderData } from "@/lib/sistema/header-cache";
import { TodayStrip } from "@/components/matches/matchday-fx";
import { CLUB_SHORT, hhmm, rivalShort } from "@/lib/partidos/matches";
import { fetchNewSignings } from "@/lib/plantilla/squad-queries";
import { SigningsOnEnter } from "@/components/squad/signings-on-enter";
import { AppStrips } from "@/components/app-strips";
import { ForceUpdate } from "@/components/force-update";
import { AppBadgeSync } from "@/components/app-badge";
import { VozButton } from "@/components/news/voz-button";
import { TemaSync } from "@/components/tema";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // 4.56.0 · La cabecera común se pide a la vez que la sesión (si está en caché, no espera a nada)
  const [s, header] = await Promise.all([getSession(), getHeaderData()]);
  const items: NavItem[] = [{ href: "/", label: "Inicio", icon: "Home" }];
  if (s.can("matches")) items.push({ href: "/partidos", label: "Partidos", icon: "CalendarDays" });
  if (s.can("squad")) items.push({ href: "/plantilla", label: "Plantilla", icon: "Shirt", not: ["/plantilla/cuotas"] });
  // La Voz del Rayo: en el ordenador, en el menú; en el móvil, el periódico de la cabecera (la barra de abajo ya va llena)
  // 4.31.0 · Un apartado apagado desde Gestión → Control → Mandos desaparece del menú
  const newsOn = s.can("news") && !s.off("news");
  if (newsOn) items.push({ href: "/la-voz", label: "La Voz del Rayo", icon: "Newspaper", mobile: false });
  // «Mis ventas» va dentro de Sorteos para no cargar la barra de abajo
  if ((s.can("lottery_admin") || s.can("lottery_sell")) && !s.off("lottery")) items.push({ href: "/loteria", label: "Sorteos", icon: "Ticket", also: ["/mis-ventas"] });
  // 4.30.0 · Los patrocinadores viven en Finanzas
  // 4.31.2 · Las cuotas se abren desde Finanzas (su dirección sigue siendo /plantilla/cuotas)
  if (s.can("finances") || s.can("sponsors")) items.push({ href: "/finanzas", label: "Finanzas", icon: "Wallet", also: ["/plantilla/cuotas"] });
  // Panel de gestión: equipo (usuarios y perfiles), avisos, material y, para el superadministrador, control
  if (s.can("users") || s.can("lottery_admin", "update") || s.can("material") || s.profile.role === "superadmin")
    items.push({ href: "/admin", label: "Gestión", icon: "Settings" });

  // Especial Matchday: el día del partido, una tira «Hoy jugamos» arriba en todas las páginas
  // 4.56.0 · Partido de hoy, última pieza y altas del mes salen de una caché común de 2 minutos (lib/sistema/header-cache.ts)
  const today = s.can("matches") ? header.today : null;
  // 4.39.2 · Cuándo salió la última pieza, para el sello «¡Nuevo!» del acceso a La Voz
  const newsAt = newsOn ? header.newsAt : null;
  // 4.71.0 · Escudo de la victoria: tras ganar, el escudo de la cabecera brilla hasta el siguiente partido
  const win = s.can("matches") ? header.win : null;
  // Fichajes nuevos que aún no se le han presentado (la primera vez solo se pone la marca)
  const signings = s.can("squad") && s.signingsSeen ? await fetchNewSignings(await createClient(), s.signingsSeen, header.fresh) : [];
  const strip = today && {
    id: today.id,
    time: hhmm(today.kickoff),
    label: today.is_home ? `Rayo vs ${today.rival.name}` : `${today.rival.name} vs Rayo`,
    final: today.status === "played" && today.goals_for != null
      ? (today.is_home ? `${CLUB_SHORT} ${today.goals_for}-${today.goals_against} ${rivalShort(today.rival)}` : `${rivalShort(today.rival)} ${today.goals_against}-${today.goals_for} ${CLUB_SHORT}`)
      : null,
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#contenido" className="sr-only z-50 rounded-xl bg-rojo px-4 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-[calc(var(--arriba)+0.75rem)]">Saltar al contenido</a>
      <Sidebar items={items} name={s.profile.full_name} role={s.profile.role_label} version={APP_VERSION} avatar={s.profile.avatar_url} win={win} />
      <div className="flex min-w-0 flex-1 flex-col lg:pt-[var(--arriba)]">
        {/* 4.39.1 · Tapa fija y opaca bajo la barra de estado del iPhone: con iOS 26 la zona de la hora se veía
            difuminada y clara al bajar, porque el sistema solo toma el color de un elemento fijo pegado arriba.
            5.36.2 · También con el menú lateral (iPad en horizontal): el sistema pide que sea opaco, de más de 10 px de
            alto y del 90 % del ancho; si no, difumina la cabecera. En el ordenador mide 0. */}
        <div aria-hidden className="fixed inset-x-0 top-0 z-[35] h-[var(--arriba)] bg-negro print:hidden" style={{ boxShadow: "none" }} />
        {/* z-30: por encima de los accesos de cada pestaña (relative z-20) y de lo que anima con transform. */}
        <header className="franja sticky top-0 z-30 flex items-center justify-between bg-negro px-4 pb-3 pt-[calc(var(--arriba)+0.75rem)] text-white shadow-lg lg:hidden">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <CrestEgg width={32} height={38} win={win} />
            <span className="sport truncate text-xl font-black">
              Rayo <span className="text-dorado">Vallecañas</span>
            </span>
          </Link>
          <div className="relative flex shrink-0 items-center gap-2">
            {newsOn && <VozButton latest={newsAt} />}
            {/* 4.47.0 · Salir ya no está en la cabecera (un toque sin querer sacaba de la app): está al final de Mi perfil.
                La foto lleva un margen invisible para que se pueda tocar con el dedo (44 px). */}
            <Link href="/perfil" aria-label="Mi perfil" data-tour="/perfil" className="-m-[5px] rounded-full p-[5px]">
              <Avatar name={s.profile.full_name} url={s.profile.avatar_url} size={34} />
            </Link>
          </div>
        </header>
        <AppStrips settings={s.settings} isSuper={s.realRole === "superadmin"} viewingAs={s.viewingAs} />
        {strip && <TodayStrip match={strip} />}
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 outline-none 2xl:max-w-[88rem] px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
          <Stage>{children}</Stage>
          <footer className="mt-10 text-center text-xs text-negro/60">
            <Link href="/novedades" className="hover:text-rojo lg:hidden">Rayo Vallecañas · v{APP_VERSION} · Novedades · </Link>
            <Link href="/privacidad/equipo" className="hover:text-rojo">Protección de datos</Link>
          </footer>
        </main>
      </div>
      <BottomNav items={items} />
      {/* El tutorial de bienvenida ya enseña la app: las novedades salen a partir de la siguiente versión */}
      <WhatsNew skip={s.tutorialSeen < TOUR_VERSION} seen={s.novedadesSeen} log={announceWindow(CHANGELOG, s.profile.role !== "player")} />
      <Tour steps={buildTour(s)} version={TOUR_VERSION} seen={s.tutorialSeen} appVersion={APP_VERSION} />
      {s.can("squad") && (
        <SigningsOnEnter entries={signings} init={!s.signingsSeen} now={new Date().toISOString()} me={s.user.id} />
      )}
      <PushPrompt />
      <ErrorReporter version={APP_VERSION} />
      <AppBadgeSync />
      <TemaSync tema={s.tema} at={s.temaAt} />
      <ForceUpdate reloadAt={s.settings.reload_at} stamp={s.settings.updated_at ?? null} version={APP_VERSION} />
      <EasterEggs />
      {/* 4.41.0 · Barrido de la franja al cambiar de pestaña y destello del rayo en los botones */}
      <PageWipe />
      <ButtonSpark />
      {/* 4.56.0 · Si la pantalla salió de la copia del móvil, la pone al día */}
      <QuickOpen />
      {/* 5.46.0 · Fuera del Suspense: dentro arrancan un momento más tarde que los enlaces, y si se tocaba uno nada más
          abrir se quedaban sin arrancar, sin barra de carga ni aviso si la pantalla no llegaba */}
      <NavProgress />
      {/* 5.21.0 · La última vista de cada pantalla al momento, y «Está tardando demasiado» si no llega */}
      <NavWatch who={`${s.user.id}:${s.viewingAs?.key ?? ""}`} version={APP_VERSION} />
      <Suspense>
        <RefreshOnVisit />
        <UsageTracker />
      </Suspense>
    </div>
  );
}
