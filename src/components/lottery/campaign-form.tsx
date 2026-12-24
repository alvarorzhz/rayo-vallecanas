"use client";
import { useActionState, useState } from "react";
import type { Campaign } from "@/lib/loteria/types";
import { madridDay } from "@/lib/comun/dates";
import type { ActionState } from "@/app/(app)/loteria/actions";
import { FormMessage } from "@/components/form-message";
import { TicketHead, TicketNumber } from "@/components/lottery/ticket";
import { SubmitButton } from "@/components/submit-button";
import { KeepForm } from "@/components/keep-form";

const eurosInput = (c?: number | null) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

// Fecha sin hora: a mediodía UTC y formateada en UTC, para que no baile de día
const DRAW_DAY = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function CampaignForm({
  action,
  campaign,
  hasSales = false,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  campaign?: Campaign;
  hasSales?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const year = Number(madridDay().slice(0, 4));
  const [kind, setKind] = useState<"lottery" | "raffle">(campaign?.kind ?? "lottery");
  const raffle = kind === "raffle";
  // 5.26.0 · El boleto de arriba se rellena con lo escrito
  const [draft, setDraft] = useState({ name: `Lotería de Navidad ${year}`, number: "", price: "", date: `${year}-12-22`, total: "500" });
  const day = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? DRAW_DAY.format(new Date(`${draft.date}T12:00:00Z`)) : "";
  const readDraft = (form: HTMLFormElement) => {
    const fd = new FormData(form);
    const text = (k: string) => String(fd.get(k) ?? "").trim();
    setDraft({ name: text("name"), number: text("lottery_number"), price: text("price"), date: text("draw_date"), total: text("total_shares") });
  };
  const unit = raffle ? "número" : "participación";
  return (
    <KeepForm action={formAction} state={state} onInput={campaign ? undefined : (e) => readDraft(e.currentTarget)} className="space-y-6">
      {!campaign && (
        <section aria-label="Así queda el boleto" className="overflow-hidden rounded-2xl shadow-xl">
          <TicketHead eyebrow={[raffle ? "Rifa" : "Lotería", day].filter(Boolean).join(" · ")} title={draft.name || "Tu sorteo"}
            sub={draft.total ? `${draft.total} ${raffle ? "números" : "participaciones"}` : undefined}
            aside={<div className="text-right"><div className="text-[11px] font-bold uppercase tracking-widest text-dorado">Cada {raffle ? "número" : "una"}</div><div className="sport text-xl font-black tabular-nums">{draft.price ? `${draft.price} €` : "– €"}</div></div>}>
            <TicketNumber label={raffle ? "NÚMEROS" : "NÚMERO"}>{raffle ? `1–${draft.total || "?"}` : draft.number || "00000"}</TicketNumber>
          </TicketHead>
        </section>
      )}
      {!campaign && (
        <p className="rounded-2xl bg-dorado/15 p-4 text-sm text-negro/80">
          Elige si es una <b>lotería</b> o una <b>rifa</b>, rellena los datos y pulsa <b>Crear campaña</b>. Se crea como borrador:
          después asigna los vendedores y pulsa <b>Activar ventas</b> para que puedan empezar a vender.
        </p>
      )}
      <section className="card grid gap-4 sm:grid-cols-2">
        <h2 className="font-bold sm:col-span-2">Datos del sorteo</h2>
        <fieldset className="sm:col-span-2">
          <legend className="label">Tipo de campaña</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["lottery", "Lotería", "Participaciones de un mismo número de lotería."],
              ["raffle", "Rifa", "Números del 1 al total; cada número se vende a una persona."],
            ] as const).map(([value, title, help]) => (
              <label key={value}
                className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${kind === value ? "border-negro bg-negro/5" : "border-negro/10"} ${hasSales ? "cursor-not-allowed opacity-60" : ""}`}>
                <input type="radio" name="kind" value={value} checked={kind === value} disabled={hasSales}
                  onChange={() => setKind(value)} className="mt-1 accent-rojo" />
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="block text-sm text-negro/60">{help}</span>
                </span>
              </label>
            ))}
          </div>
          {hasSales && <input type="hidden" name="kind" value={kind} />}
          {hasSales && <p className="mt-1 text-xs text-negro/65">No se puede cambiar con ventas registradas.</p>}
        </fieldset>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="name">Nombre de la campaña</label>
          <input id="name" name="name" required className="input" defaultValue={campaign?.name ?? `Lotería de Navidad ${year}`} />
        </div>
        {!raffle && (
          <div>
            <label className="label" htmlFor="lottery_number">Número de lotería</label>
            <input id="lottery_number" name="lottery_number" required inputMode="numeric" pattern="\d{1,5}" maxLength={5}
              className="input text-center font-mono text-2xl tracking-[0.4em]" defaultValue={campaign?.lottery_number ?? ""} placeholder="00000" />
          </div>
        )}
        <div>
          <label className="label" htmlFor="year">Año</label>
          <input id="year" name="year" type="number" required className="input" defaultValue={campaign?.year ?? year} />
        </div>
        <div>
          <label className="label" htmlFor="draw_type">Tipo de sorteo</label>
          <input id="draw_type" name="draw_type" list="draw_types" className="input" key={kind}
            defaultValue={campaign?.kind === kind ? campaign.draw_type : raffle ? "Rifa" : "Sorteo Extraordinario de Navidad"} />
          <datalist id="draw_types">
            <option value="Sorteo Extraordinario de Navidad" />
            <option value="Sorteo Extraordinario del Niño" />
            <option value="Lotería Nacional (jueves)" />
            <option value="Lotería Nacional (sábado)" />
            <option value="Rifa" />
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="draw_date">Fecha del sorteo</label>
          <input id="draw_date" name="draw_date" type="date" className="input" defaultValue={campaign?.draw_date ?? `${year}-12-22`} />
        </div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <h2 className="font-bold sm:col-span-3">{raffle ? "Números e importes" : "Participaciones e importes"}</h2>
        <div>
          <label className="label" htmlFor="price">Precio por {unit} (€)</label>
          <input id="price" name="price" required inputMode="decimal" className="input" defaultValue={eurosInput(campaign?.price_cents)}
            placeholder="5,00" disabled={hasSales} />
          {hasSales && <input type="hidden" name="price" value={eurosInput(campaign?.price_cents)} />}
          {hasSales && <p className="mt-1 text-xs text-negro/65">No se puede cambiar con ventas registradas.</p>}
        </div>
        {!raffle && (
          <>
            <div>
              <label className="label" htmlFor="played">Importe jugado (€)</label>
              <input id="played" name="played" inputMode="decimal" className="input" defaultValue={eurosInput(campaign?.played_cents)} placeholder="4,00" />
            </div>
            <div>
              <label className="label" htmlFor="donation">Donativo (€)</label>
              <input id="donation" name="donation" inputMode="decimal" className="input" defaultValue={eurosInput(campaign?.donation_cents)} placeholder="1,00" />
            </div>
          </>
        )}
        <div>
          <label className="label" htmlFor="total_shares">{raffle ? "Cantidad de números" : "Total de participaciones"}</label>
          <input id="total_shares" name="total_shares" type="number" min={1} required className="input" defaultValue={campaign?.total_shares ?? (raffle ? 100 : 500)} />
          {raffle && <p className="mt-1 text-xs text-negro/65">Se crean los números del 1 al total.</p>}
        </div>
        <div>
          <label className="label" htmlFor="numbering_mode">Numeración</label>
          <select id="numbering_mode" name="numbering_mode" className="input" key={kind}
            defaultValue={campaign?.kind === kind ? campaign.numbering_mode : raffle ? "manual" : "auto"}>
            <option value="auto">Automática (el sistema asigna)</option>
            <option value="booklet">Talonarios por vendedor</option>
            <option value="manual">El vendedor elige los números</option>
          </select>
          <p className="mt-1 text-xs text-negro/65">
            Automática: la app reparte los números en orden. Talonarios: cada vendedor tiene su bloque de números.
            El vendedor elige: al vender se tocan los números concretos (lo normal en una rifa).
          </p>
        </div>
        <div>
          <label className="label" htmlFor="ref_prefix">Prefijo de referencia</label>
          <input id="ref_prefix" name="ref_prefix" className="input uppercase" maxLength={6} defaultValue={campaign?.ref_prefix ?? "RV"} />
          <p className="mt-1 text-xs text-negro/65">Ej.: RV-{campaign?.year ?? year}-0001</p>
        </div>
        {raffle && (
          <>
            <div className="sm:col-span-3">
              <label className="label" htmlFor="prize_text">Premio</label>
              <input id="prize_text" name="prize_text" maxLength={300} className="input" defaultValue={campaign?.prize_text ?? ""}
                placeholder="Ej.: Cesta de Navidad valorada en 150 €" />
            </div>
            <div className="sm:col-span-3">
              <label className="label" htmlFor="public_purpose">¿A qué se destina lo recaudado?</label>
              <textarea id="public_purpose" name="public_purpose" rows={2} maxLength={600} className="input"
                defaultValue={campaign?.public_purpose ?? ""} placeholder="Ej.: Las fichas federativas y las equipaciones de la temporada." />
              <p className="mt-1 text-xs text-negro/65">
                Se muestra en la página pública de la rifa. Lo recaudado solo aparece cuando la rifa ya está sorteada.
              </p>
            </div>
          </>
        )}
        <div className="sm:col-span-3">
          <label className="label" htmlFor="notes">Observaciones</label>
          <textarea id="notes" name="notes" rows={2} className="input" defaultValue={campaign?.notes ?? ""} />
        </div>
      </section>

      <section className="card">
        <h2 className="mb-2 font-bold">Finanzas</h2>
        <label className="flex cursor-pointer gap-3">
          <input type="checkbox" name="to_finances" value="1" defaultChecked={campaign?.to_finances ?? true} className="mt-1 size-4 accent-rojo" />
          <span>
            <span className="block font-bold">Llevar la recaudación a Finanzas</span>
            <span className="block text-sm text-negro/60">
              Lo normal: lo cobrado se pasa a Finanzas con el botón «Pasar a Finanzas» del sorteo. Quítalo si el dinero no es del
              club o lo lleváis aparte: las ventas, los cobros y las cuentas de los vendedores se siguen llevando aquí igual, pero
              nada se apunta en Finanzas.
            </span>
          </span>
        </label>
      </section>

      <FormMessage state={state} />
      <div className="flex justify-end">
        <SubmitButton className="btn-primary w-full sm:w-auto">{campaign ? "Guardar cambios" : "Crear campaña"}</SubmitButton>
      </div>
    </KeepForm>
  );
}
