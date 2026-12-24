import Link from "next/link";
import { CLUB } from "@/lib/comun/club";

/** 5.24.0 · Lo común de las dos políticas de privacidad: la de la web (/privacidad) y la del equipo (/privacidad/equipo). */
export function PolicyShell({ title, subtitle, summary, back, children }: {
  title: string; subtitle: string; summary: React.ReactNode; back: { href: string; label: string }; children: React.ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-gris">
      <header className="franja-datos bg-negro px-4 pb-6 pt-[calc(env(safe-area-inset-top)+1.5rem)] text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" width={48} height={57} className="relative drop-shadow" />
          <div className="relative">
            <h1 className="sport text-3xl font-black">{title}</h1>
            <p className="text-sm text-dorado">{subtitle}</p>
          </div>
        </div>
      </header>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-8">
        <p className="rounded-2xl bg-white p-4 text-[15px] ring-1 ring-black/5"><b>En resumen:</b> {summary}</p>
        {children}
        <p className="text-xs text-negro/65">Última actualización: {CLUB.updated}.</p>
        <Link href={back.href} className="btn-ghost">{back.label}</Link>
      </article>
    </main>
  );
}

export function S({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-2">
      <h2 className="sport text-xl font-black text-negro">{title}</h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-negro/80">{children}</div>
    </section>
  );
}

const Aepd = () => <a className="font-semibold text-rojo" href="https://www.aepd.es" target="_blank" rel="noopener">www.aepd.es</a>;

export function Rights({ title, contact }: { title: string; contact: React.ReactNode }) {
  return (
    <S title={title}>
      <p>Puedes pedir en cualquier momento <b>acceder</b> a tus datos, <b>corregirlos</b>, <b>borrarlos</b>, <b>oponerte</b> o
        <b> limitar</b> su uso, o recibirlos en un formato que puedas llevarte (<b>portabilidad</b>), {contact}.</p>
      <p>Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos (<Aepd />).</p>
    </S>
  );
}

/** Los dos proveedores que guardan los datos: son los mismos para la web y para la app. */
export function HostingProviders() {
  return (
    <>
      <li><b>Supabase</b> (base de datos y archivos), con los datos alojados en Frankfurt (Unión Europea).</li>
      <li><b>Vercel</b> (alojamiento de la web y de la app), con servidores en Frankfurt. Es una empresa de EE. UU. adherida al Marco de
        Privacidad de Datos UE-EE. UU. y con cláusulas contractuales tipo. Como cualquier alojamiento, recibe la dirección IP desde la
        que te conectas para poder enseñarte la página.</li>
    </>
  );
}
