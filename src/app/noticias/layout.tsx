import Link from "next/link";
import { redirect } from "next/navigation";
import { WebVisitTracker } from "@/components/web-visit-tracker";
import { CLUB } from "@/lib/comun/club";
import { NEWS_NAME } from "@/lib/noticias/news";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";

/** Noticias públicas de La Voz del Rayo: se leen sin registrarse. */
export default async function PublicNewsLayout({ children }: { children: React.ReactNode }) {
  // 4.31.0 · Mantenimiento con las páginas públicas cerradas
  if ((await getPublicStatus()).public_closed) redirect("/mantenimiento");
  return (
    <div className="min-h-dvh bg-gris">
      <header className="franja bg-negro px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white">
        <div className="relative mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Link href="/club" aria-label="Rayo Vallecañas: web del club" className="flex min-w-0 items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/escudo.png" alt="Escudo del Rayo Vallecañas" width={32} height={38} className="shrink-0 drop-shadow" />
            <span className="sport truncate text-xl font-black">Rayo <span className="text-dorado">Vallecañas</span></span>
          </Link>
          <Link href="/login" className="shrink-0 rounded-lg bg-black/30 px-3 py-1.5 text-xs font-bold text-white/85 hover:text-dorado">Soy del equipo</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8">{children}</main>
      <WebVisitTracker />
      <footer className="pb-8 text-center text-xs text-negro/60">
        {NEWS_NAME} · el periódico del <Link href="/club" className="hover:text-rojo">Rayo Vallecañas</Link>, equipo de fútbol 7 de Salamanca · <a href={CLUB.instagram} target="_blank" rel="me noopener" className="hover:text-rojo">Instagram</a> · <Link href="/privacidad" className="hover:text-rojo">Política de privacidad</Link>
      </footer>
    </div>
  );
}
