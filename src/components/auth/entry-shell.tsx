import Link from "next/link";
import { Tunnel } from "./tunnel";

/** 5.40.0 · Iniciar sesión: el túnel de vestuarios y, debajo (en ordenador, al lado), el formulario. */
export function EntryShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="entrada flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[1.45fr_minmax(26rem,1fr)]">
      <Tunnel />
      <div className="relative z-[2] -mt-5 flex flex-1 flex-col rounded-t-3xl bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-6 lg:mt-0 lg:justify-center lg:rounded-none lg:px-12">
        <div className="entrada-form mx-auto w-full max-w-sm">
          <h2 className="sport mb-4 text-3xl font-black leading-none">{title}</h2>
          {children}
        </div>
        <nav aria-label="Más enlaces" className="mx-auto mt-auto flex w-full max-w-sm flex-wrap justify-center gap-x-6 pt-6 text-sm text-negro/65 lg:mt-10">
          <Link href="/club" prefetch={false} className="py-2 hover:text-rojo">Web del club</Link>
          <a href="/privacidad/equipo" className="py-2 hover:text-rojo">Protección de datos</a>
        </nav>
      </div>
    </main>
  );
}
