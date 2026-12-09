"use client";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import { signIn } from "./actions";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { PasswordInput } from "@/components/password-input";

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const [state, action] = useActionState(signIn, error ? { error } : undefined);
  // 4.56.0 · En el login no se guarda ninguna pantalla de la sesión anterior: si entra otra persona en este
  // móvil, la app no le enseñará al abrir el Inicio del de antes (public/sw.js, «Abrir al momento»)
  useEffect(() => {
    navigator.serviceWorker?.controller?.postMessage({ type: "rv-clear-pages" });
    if ("caches" in window) caches.delete("rv-v2-pages").catch(() => {});
  }, []);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/"} />
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className="input" defaultValue={state?.email} key={state?.email} />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Entrando…">Entrar</SubmitButton>
      <Link href="/auth/recuperar" className="block text-center text-sm text-negro/60 hover:text-rojo">
        ¿Has olvidado la contraseña?
      </Link>
    </form>
  );
}
