"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { KeepForm } from "@/components/keep-form";
import { SubmitButton } from "@/components/submit-button";
import { sendWebMessage } from "@/app/club/juega/actions";
import { WEB_KINDS, WEB_LIMITS, WEB_POSITIONS, type WebMessageKind } from "@/lib/web/web-messages";

/** 5.40.0 · El formulario de «Juega con nosotros»: probar, amistoso o patrocinar. Cambiar de uno a otro no borra lo escrito. */
export function JuegaForm({ initial }: { initial: WebMessageKind }) {
  const [state, action] = useActionState(sendWebMessage, undefined);
  const [kind, setKind] = useState(initial);
  const [again, setAgain] = useState<typeof state>();

  if (state?.ok && again !== state) {
    return (
      <div className="web-hoja siempre-claro" role="status">
        <p className="sport text-3xl font-black leading-none text-rojo">¡Recibido!</p>
        <p className="mt-3 text-[17px] leading-relaxed">{state.ok}</p>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-bold text-rojo underline underline-offset-4">
          <Link href="/club/partidos" prefetch={false} className="py-1">Ver los partidos</Link>
          <button type="button" className="py-1 underline underline-offset-4" onClick={() => setAgain(state)}>Escribir otro mensaje</button>
        </div>
      </div>
    );
  }

  return (
    <KeepForm action={action} state={state} className="web-hoja siempre-claro" aria-label="Escríbenos">
      <fieldset className="web-seg">
        <legend className="sr-only">¿Para qué nos escribes?</legend>
        {WEB_KINDS.map((k) => (
          <label key={k.key}><input type="radio" name="kind" value={k.key} checked={kind === k.key} onChange={() => setKind(k.key)} /><span>{k.tab}</span></label>
        ))}
      </fieldset>

      <label className="web-lb" htmlFor="jn-name">Tu nombre</label>
      <input id="jn-name" name="name" className="web-cam" required maxLength={WEB_LIMITS.name} autoComplete="name" />

      {kind === "probar" ? (
        <fieldset>
          <legend className="web-lb">¿De qué juegas?</legend>
          <div className="web-pos">
            {WEB_POSITIONS.map((p) => <label key={p.key}><input type="radio" name="position" value={p.key} required /><span>{p.label}</span></label>)}
          </div>
        </fieldset>
      ) : (
        <>
          <label className="web-lb" htmlFor="jn-org">{kind === "amistoso" ? "Tu equipo" : "Tu negocio"}</label>
          <input id="jn-org" name="org" className="web-cam" required maxLength={WEB_LIMITS.org} autoComplete="organization" />
        </>
      )}
      {kind === "amistoso" && (
        <>
          <label className="web-lb" htmlFor="jn-when">¿Cuándo y dónde? <span className="font-normal">(si lo sabes)</span></label>
          <input id="jn-when" name="proposal" className="web-cam" maxLength={WEB_LIMITS.proposal} autoComplete="off" />
        </>
      )}

      <label className="web-lb" htmlFor="jn-contact">Tu teléfono o tu email</label>
      <input id="jn-contact" name="contact" className="web-cam" required maxLength={WEB_LIMITS.contact} autoComplete="tel" autoCapitalize="none" spellCheck={false} />

      <label className="web-lb" htmlFor="jn-message">Cuéntanos algo <span className="font-normal">(si quieres)</span></label>
      <textarea id="jn-message" name="message" className="web-cam" rows={3} maxLength={WEB_LIMITS.message} />

      {/* Trampa para robots: una persona no la ve ni llega a ella con el teclado */}
      <div aria-hidden className="absolute -left-[9999px] top-0 h-px w-px overflow-hidden"><label>No rellenes esto <input name="web" tabIndex={-1} autoComplete="off" /></label></div>

      {kind === "probar" && (
        <label className="web-chk"><input type="checkbox" name="adult" required /><span>Tengo 18 años o más. Si no, que nos escriba tu madre, tu padre o tu tutor.</span></label>
      )}

      {state?.error && <p role="alert" className="web-error">{state.error}</p>}
      <SubmitButton className="btn-primary mt-5 w-full py-3.5 text-[17px]" pendingText="Enviando…">Enviar</SubmitButton>
      <p className="mt-3 text-sm leading-relaxed text-[#444]">
        Solo lo usamos para contestarte y se borra a los 3 meses. <Link href="/privacidad#mensajes" prefetch={false} className="font-semibold text-rojo-oscuro underline underline-offset-2">Privacidad</Link>
      </p>
    </KeepForm>
  );
}
