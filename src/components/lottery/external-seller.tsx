"use client";
/** 4.45.0 · Vendedores sin acceso a la app (un bar patrocinador…): alta, apuntar lo vendido y devolver lo que sobra. */
import { useActionState, useState } from "react";
import type { ActionState } from "@/app/(app)/loteria/actions";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { euros } from "@/lib/comun/format";
import { askConfirm } from "@/components/confirm-dialog";
import { KeepForm } from "@/components/keep-form";
import { useSaleAction } from "@/components/lottery/use-sale-action";

type A = (s: ActionState, f: FormData) => Promise<ActionState>;

export function ExternalSellerForm({ action, sponsors }: { action: A; sponsors: { id: string; name: string; contact_phone: string | null }[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const [f, setF] = useState({ sponsor_id: "", name: "", phone: "" });
  return (
    <KeepForm action={formAction} state={state} className="grid gap-3 sm:grid-cols-6">
      {sponsors.length > 0 && (
        <div className="sm:col-span-2">
          <label className="label" htmlFor="ext-sponsor">Patrocinador (opcional)</label>
          <select id="ext-sponsor" name="sponsor_id" className="input" value={f.sponsor_id}
            onChange={(e) => {
              const sp = sponsors.find((x) => x.id === e.target.value);
              setF({ sponsor_id: e.target.value, name: sp?.name ?? f.name, phone: sp?.contact_phone ?? f.phone });
            }}>
            <option value="">Ninguno</option>
            {sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}
      <div className={sponsors.length ? "sm:col-span-2" : "sm:col-span-3"}>
        <label className="label" htmlFor="ext-name">Nombre</label>
        <input id="ext-name" name="name" required minLength={2} maxLength={80} className="input" placeholder="Bar El Barrio"
          value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </div>
      <div className={sponsors.length ? "sm:col-span-2" : "sm:col-span-3"}>
        <label className="label" htmlFor="ext-phone">Teléfono (opcional)</label>
        <input id="ext-phone" name="phone" inputMode="tel" maxLength={30} className="input"
          value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-6">
        <FormMessage state={state} />
        <SubmitButton className="btn-dark" pendingText="Añadiendo…">Añadir vendedor sin acceso</SubmitButton>
      </div>
    </KeepForm>
  );
}

/**
 * Cuadrícula de su talonario: se tocan los números que ha vendido y se apuntan de una vez
 * (con el nombre del comprador si lo escribió en la matriz, o como «Venta en …»).
 */
export function SettleForm({ action, numbers, sold, sellerName, priceCents, active }: {
  action: A;
  numbers: number[];
  sold: number[];
  sellerName: string;
  priceCents: number;
  active: boolean;
}) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [state, formAction] = useSaleAction(async (s: ActionState, f: FormData) => {
    const r = await action(s, f);
    if (r?.ok) setPicked(new Set());
    return r;
  }, "Apuntar");
  const [paid, setPaid] = useState(true);
  const soldSet = new Set(sold);
  const pending = numbers.filter((n) => !soldSet.has(n));
  const toggle = (n: number) => {
    const next = new Set(picked);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    setPicked(next);
  };
  const width = String(Math.max(...numbers, 1)).length;

  return (
    <KeepForm action={formAction} state={state} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-negro/70">
          Toca los números que ha vendido. <b>{picked.size}</b> {picked.size === 1 ? "marcado" : "marcados"}
          {picked.size > 0 && <> · {euros(picked.size * priceCents)}</>}
        </p>
        {active && pending.length > 0 && (
          <button type="button" className="btn-ghost min-h-11"
            onClick={() => setPicked(picked.size === pending.length ? new Set() : new Set(pending))}>
            {picked.size === pending.length ? "Quitar todos" : "Marcar todos"}
          </button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
        {numbers.map((n) => {
          const isSold = soldSet.has(n);
          const on = picked.has(n);
          return (
            <label key={n}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg font-mono text-sm font-bold ring-1 transition ${
                isSold ? "vendido cursor-not-allowed bg-rojo/10 text-rojo ring-rojo/20" : on ? "bg-negro text-dorado ring-negro" : "bg-white text-negro ring-black/10 hover:ring-rojo/40"
              }`}>
              <input type="checkbox" name="n" value={n} className="sr-only" checked={on} disabled={isSold || !active} onChange={() => toggle(n)} />
              {String(n).padStart(width, "0")}
            </label>
          );
        })}
      </div>

      {active ? (
        <div className="space-y-3 rounded-xl bg-gris p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="settle-buyer">Comprador (opcional)</label>
              <input id="settle-buyer" name="buyer_name" maxLength={80} className="input" placeholder={`Venta en ${sellerName}`} />
            </div>
            <div>
              <label className="label" htmlFor="settle-phone">Teléfono del comprador (opcional)</label>
              <input id="settle-phone" name="buyer_phone" inputMode="tel" maxLength={30} className="input" />
            </div>
          </div>
          <p className="text-xs text-negro/65">
            Si en la matriz de la papeleta apuntó quién la compró, puedes apuntarlas de una en una con su nombre. Si no, márcalas todas juntas.
          </p>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="paid" className="h-4 w-4 accent-rojo" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
            Cobrado
          </label>
          {paid && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="settle-method">Cómo</label>
                <select id="settle-method" name="payment_method" className="input" defaultValue="cash">
                  <option value="cash">Efectivo</option>
                  <option value="bizum">Bizum</option>
                  <option value="transfer">Transferencia</option>
                  <option value="other">Otro</option>
                </select>
              </div>
              <label className="flex items-center gap-2 self-end pb-3 text-sm">
                <input type="checkbox" name="handed" defaultChecked className="h-4 w-4 accent-rojo" />
                El dinero ya lo tiene el club
              </label>
            </div>
          )}
          <FormMessage state={state} />
          <div className="flex justify-end">
            <SubmitButton className="btn-primary" pendingText="Apuntando…" disabled={picked.size === 0}>
              {picked.size ? `Apuntar ${picked.size} ${picked.size === 1 ? "vendido" : "vendidos"}` : "Marca los vendidos"}
            </SubmitButton>
          </div>
        </div>
      ) : (
        <>
          <FormMessage state={state} />
          <p className="rounded-xl bg-dorado/15 px-3 py-2 text-sm">Las ventas de este sorteo no están abiertas: no se pueden apuntar ventas nuevas.</p>
        </>
      )}
    </KeepForm>
  );
}

export function ReleaseButton({ action, left, sellerName }: { action: () => Promise<ActionState>; left: number; sellerName: string }) {
  const [state, setState] = useState<ActionState>(undefined);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} className="btn-ghost min-h-11"
        onClick={async () => {
          if (!(await askConfirm(`¿Devolver los ${left} números que ${sellerName} no ha vendido? Volverán a estar libres para el resto y ya no podrás apuntarle más ventas de este talonario.`))) return;
          setBusy(true);
          setState(await action());
          setBusy(false);
        }}>
        {busy ? "Devolviendo…" : `Devolver los ${left} no vendidos`}
      </button>
      <FormMessage state={state} />
    </div>
  );
}
