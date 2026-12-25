"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { LifeBuoy } from "lucide-react";
import { EntryShell } from "@/components/auth/entry-shell";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { requestHelp, requestReset } from "@/app/login/actions";
import { KeepForm } from "@/components/keep-form";

export default function RecoverPage() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [state, action] = useActionState(requestReset, undefined);
  const [help, helpAction] = useActionState(requestHelp, undefined);
  return (
    <EntryShell title="Recuperar acceso" subtitle="Te mandamos un enlace por email">
      <KeepForm action={action} state={state} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" inputMode="email" required className="input" autoComplete="email"
            autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <FormMessage state={state} />
        <SubmitButton pendingText="Enviando…">Enviar enlace</SubmitButton>
      </KeepForm>
      {/* 4.30.4 · Si el correo no llega, un gestor le da una contraseña provisional por WhatsApp */}
      {/* 5.7.1 · Con el nombre basta: quien no se acuerda de su email no podía pulsar el botón */}
      <KeepForm action={helpAction} state={help} className="mt-5 space-y-3 halfway pt-4">
        <input type="hidden" name="email" value={email} />
        <p className="text-sm text-negro/65">¿No te llega el correo o no te acuerdas de tu email? Dinos quién eres: avisamos a los gestores y te mandan una contraseña provisional por WhatsApp.</p>
        <div>
          <label className="label" htmlFor="name">Tu nombre</label>
          <input id="name" name="name" required maxLength={40} className="input" autoComplete="name" placeholder="Nombre y apellido"
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <FormMessage state={help} />
        <SubmitButton className="btn-ghost w-full" pendingText="Avisando…">
          <LifeBuoy size={16} className="text-rojo" aria-hidden /> Avisar a un gestor
        </SubmitButton>
      </KeepForm>
      <Link href="/login" className="mt-4 block text-center text-sm text-negro/60 hover:text-rojo">Volver</Link>
    </EntryShell>
  );
}
