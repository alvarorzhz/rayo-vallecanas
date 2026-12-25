"use client";
import { useActionState } from "react";
import { Check, Mail, MessageCircle, Trash2, Undo2 } from "lucide-react";
import { handleWebMessage } from "@/app/(app)/admin/mensajes/actions";
import { confirmClick } from "@/components/confirm-dialog";
import { FormMessage } from "@/components/form-message";
import { KeepForm } from "@/components/keep-form";
import { SubmitButton } from "@/components/submit-button";

export type InboxItem = {
  id: string; title: string; who: string; when: string; proposal: string | null; message: string | null;
  contact: string; email: boolean; href: string;
  /** «Contestado por Rubén. Se borra el 18 de marzo.»; null si sigue pendiente. */
  answered: string | null; expires: string;
};

/** 5.40.0 · Un mensaje de la web: quién es, qué quiere y cómo contestarle. */
export function WebMessageCard({ m }: { m: InboxItem }) {
  const [state, action] = useActionState(handleWebMessage, undefined);
  const done = !!m.answered;
  const small = "min-h-11 flex-1 gap-1.5 px-2.5 text-sm";
  return (
    <article className="card">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p className={`font-bold ${done ? "text-negro/65" : "text-rojo"}`}>{m.title}</p>
        <p className="shrink-0 text-negro/65">{m.when}</p>
      </div>
      <h3 className="mt-1.5 break-words text-lg font-bold leading-tight">{m.who}</h3>
      {m.proposal && <p className="mt-1.5 break-words"><span className="font-semibold">Cuándo y dónde:</span> {m.proposal}</p>}
      {m.message && <p className="mt-1.5 whitespace-pre-line break-words leading-relaxed">{m.message}</p>}
      <p className="mt-2 select-all break-all text-sm font-semibold text-negro/75">{m.contact}</p>
      <KeepForm action={action} state={state} className="mt-3">
        <input type="hidden" name="id" value={m.id} />
        <div className="flex flex-wrap gap-2">
          {!done && <a href={m.href} target="_blank" rel="noopener" className={`btn-dark ${small}`}>{m.email ? <><Mail size={16} aria-hidden className="shrink-0" /> Email</> : <><MessageCircle size={16} aria-hidden className="shrink-0" /> WhatsApp</>}</a>}
          {done
            ? <SubmitButton name="what" value="pendiente" className={`btn-ghost ${small}`} pendingText="…"><Undo2 size={16} aria-hidden className="shrink-0" /> Sin contestar</SubmitButton>
            : <SubmitButton name="what" value="contestado" className={`btn-ghost ${small}`} pendingText="…"><Check size={16} aria-hidden className="shrink-0" /> Contestado</SubmitButton>}
          <SubmitButton name="what" value="borrar" className={`btn-ghost ${small}`} pendingText="…"
            onClick={(e) => confirmClick(e, `¿Borrar el mensaje de ${m.who}? No se puede recuperar.`, { ok: "Sí, borrar" })}><Trash2 size={16} aria-hidden className="shrink-0 text-rojo" /> Borrar</SubmitButton>
        </div>
        <FormMessage state={state} />
      </KeepForm>
      <p className="mt-3 text-sm text-negro/65">{m.answered ?? m.expires}</p>
    </article>
  );
}
