"use client";
import { useActionState, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage as shrink } from "@/lib/comun/shrink-image";
import { CategoryGlyph } from "@/components/finance/category-icon";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { PAYMENT_METHOD_LABEL } from "@/lib/comun/format";
import { KIND_SLUG, isFeeCategory, isSponsorCategory, type Category, type FinanceKind, type Movement, type MovementLinks } from "@/lib/finanzas/finance";
import type { ActionState } from "@/app/(app)/finanzas/actions";
import { KeepForm } from "@/components/keep-form";

const eurosInput = (c?: number | null) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

export function MovementForm({
  kind,
  categories,
  action,
  movement,
  today,
  links,
  prefill,
}: {
  kind: FinanceKind;
  categories: Category[];
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  movement?: Movement;
  today: string;
  /** 4.20.2 · Jugadores y plazos de patrocinio para enlazar el ingreso (solo ingresos). */
  links?: MovementLinks;
  /** 4.29.0 · Concepto y categoría que llegan ya puestos (por ejemplo, desde Material). */
  prefill?: { concept?: string; categoryId?: string };
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [file, setFile] = useState<{ path: string; name: string } | null>(
    movement?.attachment_path ? { path: movement.attachment_path, name: movement.attachment_name ?? "justificante" } : null,
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const income = kind === "income";
  const options = categories.filter((c) => c.kind === kind && (c.active || c.id === movement?.category_id));
  const [categoryId, setCategoryId] = useState(movement?.category_id ?? prefill?.categoryId ?? "");
  const catName = options.find((c) => c.id === categoryId)?.name ?? "";
  const fee = income && !!links && isFeeCategory(catName);
  const sponsor = income && !!links && isSponsorCategory(catName);
  // Lo ya enlazado se conserva aunque quien edita no vea la plantilla o los patrocinios
  const players = links && movement?.fee_season && movement.player_id && !links.players.some((p) => p.id === movement.player_id)
    ? [{ id: movement.player_id, name: movement.counterparty || "Jugador enlazado" }, ...links.players] : links?.players ?? [];
  const installments = links && movement?.sponsor_installment_id && !links.installments.some((i) => i.id === movement.sponsor_installment_id)
    ? [{ id: movement.sponsor_installment_id, label: "Plazo ya enlazado" }, ...links.installments] : links?.installments ?? [];

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setUploadError(undefined);
    setUploading(true);
    try {
      const f = await shrink(picked);
      if (f.size > 5 * 1024 * 1024) throw new Error("El archivo pesa más de 5 MB");
      const safe = f.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80) || "justificante";
      const path = `${crypto.randomUUID()}/${safe}`;
      const { error } = await (await createClient()).storage.from("finance-docs").upload(path, f, { contentType: f.type || undefined });
      if (error) throw error;
      setFile({ path, name: picked.name });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "No se pudo subir el archivo");
    } finally {
      setUploading(false);
    }
  }

  return (
    <KeepForm action={formAction} state={state} className="space-y-5">
      <input type="hidden" name="kind" value={KIND_SLUG[kind]} />
      <input type="hidden" name="attachment_path" value={file?.path ?? ""} />
      <input type="hidden" name="attachment_name" value={file?.name ?? ""} />
      {income && links && <input type="hidden" name="links" value="1" />}
      {/* 5.26.0 · El importe, en la ventanilla de la taquilla */}
      <section className="relative overflow-hidden rounded-3xl bg-negro p-5 text-center text-white shadow-xl">
        <div aria-hidden className="franja-datos pointer-events-none absolute inset-0" />
        <div className="relative">
          <label className="block text-[11px] font-bold uppercase tracking-[0.2em] text-dorado" htmlFor="amount">{income ? "¿Cuánto entra?" : "¿Cuánto sale?"} (€)</label>
          <input id="amount" name="amount" required inputMode="decimal" autoFocus={!movement} placeholder="0,00"
            defaultValue={eurosInput(movement?.amount_cents)}
            className="sport mt-2 w-full rounded-xl border-2 border-dashed border-dorado/60 bg-black/60 px-3 py-2 text-center text-5xl font-black tabular-nums text-white outline-none placeholder:text-white/40 focus:border-solid focus:border-dorado" />
        </div>
      </section>
      <section className="card grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="concept">Concepto</label>
          <input id="concept" name="concept" required maxLength={200} className="input" defaultValue={movement?.concept ?? prefill?.concept}
            placeholder={income ? "Ej.: Venta de bocadillos del torneo" : "Ej.: Arbitraje jornada 5"} />
        </div>
        <fieldset className="min-w-0 sm:col-span-2">
          <legend className="label">Categoría</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {options.map((c) => {
              const on = c.id === categoryId;
              return (
                <label key={c.id} className={`relative flex min-h-20 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-center text-xs font-semibold leading-tight transition has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-dorado ${on ? "bg-negro text-white ring-2 ring-dorado" : "bg-gris text-negro/80 ring-1 ring-black/5 hover:ring-black/25"}`}>
                  {/* Transparente y encima de todo: el aviso de «elige una opción» del navegador sale en su sitio */}
                  <input type="radio" name="category_id" value={c.id} required checked={on} onChange={() => setCategoryId(c.id)} className="absolute inset-0 m-0! h-full! w-full! cursor-pointer opacity-0" />
                  <span className={on ? "text-dorado" : ""}><CategoryGlyph name={c.name} kind={kind} size={24} /></span>
                  <span className="w-full break-words">{c.name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {fee && links && (
          <div className="sm:col-span-2 rounded-xl bg-dorado/10 p-3 ring-1 ring-dorado/30">
            <label className="label" htmlFor="fee_player_id">¿De quién es la cuota?</label>
            <select id="fee_player_id" name="fee_player_id" className="input" defaultValue={movement?.fee_season ? movement.player_id ?? "" : ""}>
              <option value="">De nadie en concreto</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="hidden" name="fee_season" value={movement?.fee_season ?? links.season} />
            <p className="mt-1 text-xs text-negro/65">Así cuenta como pagada en Finanzas → Cuotas ({movement?.fee_season ?? links.season}) y en su «Mi cuota».</p>
          </div>
        )}
        {sponsor && links && (
          <div className="sm:col-span-2 rounded-xl bg-dorado/10 p-3 ring-1 ring-dorado/30">
            <label className="label" htmlFor="sponsor_installment_id">¿Qué plazo de patrocinio cobra?</label>
            <select id="sponsor_installment_id" name="sponsor_installment_id" className="input" defaultValue={movement?.sponsor_installment_id ?? ""}>
              <option value="">Ninguno (no es de un acuerdo)</option>
              {installments.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-negro/65">
              {installments.length ? "Así sale cobrado en Gestión → Patrocinadores." : "No hay plazos de patrocinio sin cobrar. Los acuerdos se apuntan en Gestión → Patrocinadores."}
            </p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="op_date">Fecha</label>
          <input id="op_date" name="op_date" type="date" required className="input" defaultValue={movement?.op_date ?? today} />
        </div>
        <div>
          <label className="label" htmlFor="method">{income ? "Método de cobro" : "Método de pago"}</label>
          <select id="method" name="method" className="input" defaultValue={movement?.method ?? "cash"}>
            {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="counterparty">{income ? "Persona o entidad" : "Proveedor o destinatario"} <span className="font-normal text-negro/60">(opcional)</span></label>
          <input id="counterparty" name="counterparty" className="input" defaultValue={movement?.counterparty ?? ""} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="notes">Observaciones <span className="font-normal text-negro/60">(opcional)</span></label>
          <textarea id="notes" name="notes" rows={2} className="input" defaultValue={movement?.notes ?? ""} />
        </div>
        <div className="sm:col-span-2">
          <span className="label">{income ? "Justificante" : "Factura o justificante"} <span className="font-normal text-negro/60">(opcional, foto o PDF)</span></span>
          {file ? (
            <div className="flex items-center gap-2 rounded-xl bg-gris px-3 py-2 text-sm">
              <Paperclip size={16} className="shrink-0 text-negro/65" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button type="button" onClick={() => setFile(null)} className="rounded p-1 text-negro/65 hover:text-rojo" aria-label="Quitar justificante">
                <X size={16} />
              </button>
            </div>
          ) : (
            <button type="button" className="btn-ghost w-full" disabled={uploading} onClick={() => input.current?.click()}>
              <Paperclip size={16} /> {uploading ? "Subiendo…" : "Adjuntar foto o PDF"}
            </button>
          )}
          <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={onPick} />
          {uploadError && <p className="mt-1 text-sm text-rojo">{uploadError}</p>}
        </div>
      </section>
      <FormMessage state={state} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {!movement && (
          <SubmitButton name="again" value="1" className="btn-ghost" disabled={uploading}>Guardar y apuntar otro</SubmitButton>
        )}
        <SubmitButton className="btn-primary" disabled={uploading}>{movement ? "Guardar cambios" : income ? "Guardar ingreso" : "Guardar gasto"}</SubmitButton>
      </div>
    </KeepForm>
  );
}
