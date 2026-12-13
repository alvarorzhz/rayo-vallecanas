import { AuthShell } from "@/components/auth-shell";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { backAtLabel } from "@/lib/sistema/app-settings";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  inactivo: "Tu acceso a la app está deshabilitado. Habla con un gestor del club.",
  sesion: "Tu sesión se ha cerrado. Vuelve a entrar con tu email y contraseña.",
  enlace: "El enlace no es válido o ha caducado (cada enlace sirve una sola vez). Pide otro en «¿Has olvidado la contraseña?».",
  caducada: "Tu sesión ha caducado. Vuelve a entrar con tu email y contraseña.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const [{ next, error }, st] = await Promise.all([searchParams, getPublicStatus()]);
  const message = error ? ERRORS[error] : undefined;

  // 4.64.1 · Con la app en mantenimiento, el login ya lo dice antes de entrar. El formulario queda plegado
  // debajo para el superadministrador, que es el único que puede entrar (y apagar el mantenimiento).
  if (st.maintenance) {
    const back = backAtLabel(st.until);
    return (
      <AuthShell title="Estamos de obras" subtitle="VOLVEMOS ENSEGUIDA">
        <div className="space-y-4 text-center" data-testid="login-maintenance">
          <p className="text-5xl" aria-hidden>🚧</p>
          <p className="whitespace-pre-line text-negro/80">{st.message || "Estamos mejorando la app del Rayo. En un rato vuelve a estar disponible."}</p>
          {back && <p className="rounded-xl bg-dorado/15 px-3 py-2 text-sm font-bold ring-1 ring-dorado/40">Volvemos {back}</p>}
          <p className="text-xs text-negro/60">Mientras tanto no se puede entrar. Vuelve a abrir la app en un rato.</p>
        </div>
        <details className="group mt-5 border-t border-negro/10 pt-3" open={!!message}>
          <summary className="cursor-pointer list-none text-center text-xs text-negro/50 underline hover:text-rojo [&::-webkit-details-marker]:hidden">
            Acceso del administrador
          </summary>
          <div className="mt-4">
            <LoginForm next={next} error={message} />
          </div>
        </details>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="RAYO VALLECAÑAS" subtitle="Plataforma de gestión del equipo">
      <LoginForm next={next} error={message} />
    </AuthShell>
  );
}
