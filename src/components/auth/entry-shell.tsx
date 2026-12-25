import Link from "next/link";
import { Tunnel } from "./tunnel";

/**
 * 5.39.0 · Iniciar sesión: el túnel de vestuarios y, debajo (en ordenador, al lado), el formulario.
 * 5.43.0 · También en recuperar y crear contraseña. `out`: el botón entra en la app, así que al pulsarlo se sale al campo.
 */
export function EntryShell({ title, subtitle, out = false, children }: { title: string; subtitle?: string; out?: boolean; children: React.ReactNode }) {
  return (
    <main className={`flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[1.45fr_minmax(26rem,1fr)] ${out ? "tunel-al-campo" : ""}`}>
      <Tunnel />
      <div className="relative z-[2] -mt-5 flex flex-1 flex-col rounded-t-3xl bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-6 lg:mt-0 lg:justify-center lg:rounded-none lg:px-12">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="sport text-3xl font-black leading-none">{title}</h2>
          {subtitle && <p className="mt-1.5 text-sm text-negro/65">{subtitle}</p>}
          <div className="mt-4">{children}</div>
        </div>
        <nav aria-label="Más enlaces" className="mx-auto mt-auto flex w-full max-w-sm flex-wrap justify-center gap-x-6 pt-6 text-sm text-negro/65 lg:mt-10">
          <Link href="/club" prefetch={false} className="py-2 hover:text-rojo">Web del club</Link>
          <a href="/privacidad/equipo" className="py-2 hover:text-rojo">Protección de datos</a>
        </nav>
      </div>
    </main>
  );
}
