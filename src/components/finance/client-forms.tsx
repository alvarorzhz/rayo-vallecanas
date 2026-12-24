"use client";
import { useActionState, useState, useTransition } from "react";
import { ArrowRightLeft, Ban } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { CategoryIcon } from "@/components/finance/category-icon";
import type { FinanceKind } from "@/lib/finanzas/finance";
import type { ActionState } from "@/app/(app)/finanzas/actions";
import { KeepForm } from "@/components/keep-form";

type Act = (s: ActionState, f: FormData) => Promise<ActionState>;

export function VoidMovementForm({ action }: { action: Act }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, undefined);
  if (!open)
    return (
      <button type="button" className="btn-ghost text-rojo" onClick={() => setOpen(true)}>
        <Ban size={16} /> Anular movimiento
      </button>
    );
  return (
    <KeepForm action={formAction} state={state} className="card space-y-3 ring-2 ring-rojo/30">
      <p className="text-sm text-negro/70">
        El movimiento no se borra: queda marcado como anulado, deja de contar en el saldo y se guarda quién lo anuló y por qué.
      </p>
      <div>
        <label className="label" htmlFor="reason">Motivo</label>
        <input id="reason" name="reason" required className="input" placeholder="Ej.: apuntado dos veces" />
      </div>
      <FormMessage state={state} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancelar</button>
        <SubmitButton className="btn-primary" pendingText="Anulando…">Anular</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function OpeningForm({ action, cents, date }: { action: Act; cents: number; date: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <KeepForm action={formAction} state={state} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="opening">Dinero en caja (€)</label>
        <input id="opening" name="opening" inputMode="decimal" className="input tabular-nums"
          defaultValue={(cents / 100).toFixed(2).replace(".", ",")} />
      </div>
      <div>
        <label className="label" htmlFor="opening_date">A fecha de</label>
        <input id="opening_date" name="opening_date" type="date" required className="input" defaultValue={date} />
      </div>
      <SubmitButton className="btn-primary">Guardar</SubmitButton>
      <div className="sm:col-span-3"><FormMessage state={state} /></div>
    </KeepForm>
  );
}

export function AddCategoryForm({ action, kind }: { action: Act; kind: "ingreso" | "gasto" }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <KeepForm action={formAction} state={state} className="mt-3 space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-2">
        <input name="name" required maxLength={60} className="input" placeholder={`Nueva categoría de ${kind}`} aria-label={`Nueva categoría de ${kind}`} />
        <SubmitButton className="btn-dark shrink-0" pendingText="…">Añadir</SubmitButton>
      </div>
      <FormMessage state={state} />
    </KeepForm>
  );
}

/** 5.27.0 · Categoría con su dibujo: al tocarla se cambia el nombre (y el dibujo con él) o se oculta. */
export function CategoryRow({ name, kind, active, rename, toggle }: {
  name: string;
  kind: FinanceKind;
  active: boolean;
  rename: Act;
  toggle: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(name);
  const [state, formAction] = useActionState(async (s: ActionState, f: FormData) => {
    const r = await rename(s, f);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <li>
        <button type="button" onClick={() => { setDraft(name); setOpen(true); }} aria-label={`Editar ${name}${active ? "" : " (oculta)"}`}
          className={`flex h-full w-full flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2.5 text-center ring-1 transition active:scale-[0.98] ${active ? "bg-white ring-black/10 hover:ring-negro/30" : "bg-gris ring-black/5"}`}>
          <CategoryIcon name={name} kind={kind} size={38} muted={!active} />
          <span className="max-w-full text-[11px] font-bold leading-tight min-[380px]:text-xs sm:text-sm">
            <span className={active ? "" : "text-negro/60"}>{name}</span>
            {!active && <span className="block text-[11px] font-semibold text-negro/60">Oculta</span>}
          </span>
        </button>
      </li>
    );
  return (
    <li className="col-span-full rounded-2xl bg-gris p-3 ring-2 ring-negro">
      <KeepForm action={formAction} state={state} className="space-y-3">
        <div className="flex items-center gap-2.5">
          <CategoryIcon name={draft} kind={kind} size={42} />
          <input name="name" value={draft} onChange={(e) => setDraft(e.target.value)} required maxLength={60} autoFocus className="input" aria-label="Nombre de la categoría" />
        </div>
        <div className="flex flex-wrap gap-2">
          <SubmitButton className="btn-primary px-4 py-2 text-sm" pendingText="…">Guardar</SubmitButton>
          <button type="button" disabled={pending} onClick={() => start(async () => { await toggle(); setOpen(false); })}
            className="btn-ghost px-4 py-2 text-sm">{active ? "Ocultar" : "Recuperar"}</button>
          <button type="button" onClick={() => setOpen(false)} className="btn-ghost px-4 py-2 text-sm">Cancelar</button>
        </div>
      </KeepForm>
      {state?.error && <p className="mt-2 text-xs font-semibold text-rojo">{state.error}</p>}
    </li>
  );
}

export function ImportCampaignButton({ action, label }: { action: (s: ActionState) => Promise<ActionState>; label: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-2">
      <SubmitButton className="btn-dark w-full sm:w-auto" pendingText="Apuntando…">
        <ArrowRightLeft size={16} /> {label}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
