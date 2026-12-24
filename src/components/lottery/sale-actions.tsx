"use client";
import { useActionState, useState } from "react";
import { FileDown, Mail, MessageCircle } from "lucide-react";
import type { ActionState } from "@/app/(app)/loteria/actions";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { confirmSubmit } from "@/components/confirm-dialog";
import { KeepForm } from "@/components/keep-form";

type A = (s: ActionState, f: FormData) => Promise<ActionState>;

export function PaymentForm({ action, pendingCents, canRefund }: { action: A; pendingCents: number; canRefund: boolean }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <KeepForm action={formAction} state={state} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="amount">Importe (€)</label>
          <input id="amount" name="amount" inputMode="decimal" required className="input"
            defaultValue={pendingCents > 0 ? (pendingCents / 100).toFixed(2).replace(".", ",") : ""} />
        </div>
        <div>
          <label className="label" htmlFor="method">Forma</label>
          <select id="method" name="method" className="input" defaultValue="cash">
            <option value="cash">Efectivo</option>
            <option value="bizum">Bizum</option>
            <option value="transfer">Transferencia</option>
            <option value="card">Tarjeta</option>
            <option value="other">Otro</option>
          </select>
        </div>
      </div>
      {canRefund && (
        <select name="kind" className="input" defaultValue="payment" aria-label="Tipo de apunte">
          <option value="payment">Cobro</option>
          <option value="refund">Devolución / corrección negativa</option>
        </select>
      )}
      <input name="notes" className="input" placeholder="Nota (opcional)" />
      <FormMessage state={state} />
      <SubmitButton className="btn-dark w-full">Registrar cobro</SubmitButton>
    </KeepForm>
  );
}

export function CancelForm({ action }: { action: A }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <KeepForm action={formAction} state={state} className="space-y-3"
      onSubmit={(e) => confirmSubmit(e, "¿Anular esta venta? Quedará registrado en la auditoría.")}>
      <input name="reason" required className="input" placeholder="Motivo de la anulación" />
      <select name="release" className="input" defaultValue="release" aria-label="Qué hacer con las participaciones">
        <option value="release">Liberar las participaciones (vuelven a estar disponibles)</option>
        <option value="void">Anular las participaciones (papeleta extraviada o rota)</option>
      </select>
      <FormMessage state={state} />
      <SubmitButton className="btn w-full bg-white text-rojo ring-1 ring-rojo hover:bg-rojo/5">Anular venta</SubmitButton>
    </KeepForm>
  );
}

export function SendReceipt({
  email,
  whatsappApi,
  whatsappManual,
  hasEmail,
  hasPhone,
  emailEnabled,
  pdfUrl,
}: {
  email: A;
  whatsappApi?: A;
  whatsappManual: () => Promise<{ url?: string; error?: string }>;
  hasEmail: boolean;
  hasPhone: boolean;
  emailEnabled: boolean;
  pdfUrl: string;
}) {
  const [emailState, emailAction] = useActionState(email, undefined);
  const [waState, waAction] = useActionState(whatsappApi ?? (async () => undefined), undefined);
  const [manualError, setManualError] = useState("");
  return (
    <div className="space-y-2">
      {whatsappApi ? (
        <form action={waAction}>
          <SubmitButton className="btn w-full bg-[#1fa855] py-3.5 text-base text-white shadow-md shadow-green-700/25 hover:bg-[#178a45]" pendingText="Enviando…" disabled={!hasPhone}>
            <MessageCircle size={18} /> Enviar por WhatsApp
          </SubmitButton>
        </form>
      ) : (
        <form
          action={async () => {
            const r = await whatsappManual();
            if (r.url) window.location.href = r.url;
            else setManualError(r.error ?? "No se pudo abrir WhatsApp");
          }}
        >
          <SubmitButton className="btn w-full bg-[#1fa855] py-3.5 text-base text-white shadow-md shadow-green-700/25 hover:bg-[#178a45]" pendingText="Abriendo…" disabled={!hasPhone}>
            <MessageCircle size={18} /> Abrir en WhatsApp
          </SubmitButton>
        </form>
      )}
      {!hasPhone && <p className="text-xs text-negro/60">No tiene teléfono apuntado: descarga el PDF y pásaselo como puedas.</p>}
      {emailEnabled && (
        <form action={emailAction}>
          <SubmitButton className="btn-ghost w-full" pendingText="Enviando…" disabled={!hasEmail}>
            <Mail size={16} /> Enviar por email
          </SubmitButton>
        </form>
      )}
      <a href={pdfUrl} target="_blank" rel="noopener" className="btn-ghost w-full">
        <FileDown size={16} /> Descargar justificante (PDF)
      </a>
      <FormMessage state={emailState} />
      <FormMessage state={waState} />
      {manualError && <FormMessage state={{ error: manualError }} />}
    </div>
  );
}
