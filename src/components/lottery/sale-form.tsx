"use client";
import { useState } from "react";
import { Minus, Plus, Mail, MessageCircle, Ban, Check, Lock } from "lucide-react";
import type { ActionState } from "@/app/(app)/loteria/actions";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { euros, parseRanges, ranges } from "@/lib/comun/format";
import { KeepForm } from "@/components/keep-form";
import { useSaleAction } from "@/components/lottery/use-sale-action";

function Step({ n, title, help, done }: { n: number; title: string; help: React.ReactNode; done?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`sport flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-black transition-colors ${done ? "bg-dorado text-negro" : "bg-negro text-white ring-2 ring-dorado/70"}`}>
        {done ? <Check size={18} strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 pt-0.5">
        <h2 className="sport text-xl leading-tight font-black">{title}</h2>
        <p className="mt-0.5 text-sm text-negro/60">{help}</p>
      </div>
    </div>
  );
}

/** Botones de elegir una opción, juntos en una pastilla gris (el elegido, en relieve). */
function Segmented<T extends string>({ name, value, onChange, options, tone = "rojo", disabled }: {
  name: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string, React.ComponentType<{ size?: number }>?])[];
  tone?: "rojo" | "negro";
  disabled?: (v: T) => boolean;
}) {
  const on = tone === "rojo" ? "bg-rojo text-white shadow-md shadow-rojo/25" : "bg-negro text-white shadow-md shadow-black/20";
  return (
    <div className="grid gap-1 rounded-xl bg-gris p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, l, Icon]) => {
        const off = disabled?.(v) ?? false;
        return (
          <label key={v} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-bold transition ${
            off ? "cursor-not-allowed text-negro/30" : value === v ? `${on} cursor-pointer` : "cursor-pointer text-negro/70 hover:bg-white/70"}`}>
            <input type="radio" name={name} value={v} checked={value === v} disabled={off} onChange={() => onChange(v)} className="sr-only" />
            {Icon && <Icon size={16} />} {l}
          </label>
        );
      })}
    </div>
  );
}

type Props = {
  /** Cabecera del boleto: arriba en el móvil y, con dos columnas (5.38.0), siempre a la vista a la derecha */
  ticket: React.ReactNode;
  emailEnabled?: boolean;
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  priceCents: number;
  available: number;
  mode: "auto" | "booklet" | "manual";
  availableHint?: string;
  sellers?: { id: string; full_name: string }[];
  currentUserId: string;
  whatsappApi: boolean;
  raffle?: boolean;
  /** Números libres para elegir tocando (modo manual) */
  availableNumbers?: number[];
  /** 4.31.1 · Talonarios: números libres de cada vendedor (para elegir dentro de su talonario) */
  bookletNumbers?: Record<string, number[]>;
  /** 4.43.2 · Números ya vendidos (modo manual), para pintarlos en rojo y tachados en la cuadrícula */
  takenNumbers?: number[];
  /** 4.43.2 · Talonarios: números ya vendidos de cada vendedor */
  bookletTaken?: Record<string, number[]>;
};

export function SaleForm({ ticket, action, priceCents, available, mode, availableHint, sellers, currentUserId, whatsappApi, emailEnabled = false, raffle = false, availableNumbers, bookletNumbers, takenNumbers, bookletTaken }: Props) {
  const [state, formAction] = useSaleAction(action, "Registrar venta");
  const [qty, setQty] = useState(1);
  const [manual, setManual] = useState("");
  const [seller, setSeller] = useState(currentUserId);
  // 4.31.1 · Con talonarios: siguientes en orden (como siempre) o elegir números de su talonario
  const [pick, setPick] = useState<"next" | "choose">("next");
  const booklet = mode === "booklet";
  const choosing = mode === "manual" || (booklet && pick === "choose");
  const freeNumbers = booklet ? bookletNumbers?.[seller] ?? [] : availableNumbers;
  const soldNumbers = (booklet ? bookletTaken?.[seller] : takenNumbers) ?? [];
  // 4.43.2 · La cuadrícula enseña todos los números: los libres para tocar y los vendidos en rojo y tachados
  const gridNumbers = freeNumbers ? [...freeNumbers, ...soldNumbers].sort((a, b) => a - b) : undefined;
  const soldSet = new Set(soldNumbers);
  const [tapped, setTapped] = useState<number | null>(null);
  const free = booklet && bookletNumbers ? (bookletNumbers[seller]?.length ?? 0) : available;
  const [paid, setPaid] = useState<"full" | "none" | "partial">("full");
  const [channel, setChannel] = useState<"whatsapp" | "email" | "none">("whatsapp");
  const [buyer, setBuyer] = useState("");

  let manualCount = 0;
  let manualError = "";
  if (choosing && manual.trim()) {
    try {
      manualCount = parseRanges(manual).length;
    } catch (e) {
      manualError = (e as Error).message;
    }
  }
  let picked = new Set<number>();
  try {
    picked = new Set(parseRanges(manual));
  } catch {}
  // 4.43.1 · Lo escrito a mano se comprueba contra los libres: un número vendido (o que no existe)
  // no se puede vender. Solo si la lista de libres está entera (si se cortó, decide el servidor).
  // (4.43.2: la lista de libres llega siempre entera, se pide por tandas)
  const freeSet = freeNumbers ? new Set(freeNumbers) : null;
  const notFree = choosing && freeSet && !manualError ? [...picked].filter((n) => !freeSet.has(n)) : [];
  if (notFree.length) {
    const where = booklet ? (seller === currentUserId ? " de tu talonario" : " de su talonario") : "";
    const sold = notFree.filter((n) => soldSet.has(n));
    const missing = notFree.filter((n) => !soldSet.has(n));
    const parts = [
      sold.length ? (sold.length === 1 ? `el ${sold[0]} ya está vendido` : `${ranges(sold)} ya están vendidos`) : "",
      missing.length ? (missing.length === 1 ? `el ${missing[0]} no es${where}` : `${ranges(missing)} no son${where}`)
        + (booklet ? "" : " de este sorteo") : "",
    ].filter(Boolean).join(" y ");
    manualError = `${parts.charAt(0).toUpperCase()}${parts.slice(1)}. ${notFree.length === 1 ? "Quítalo" : "Quítalos"} para seguir.`;
  }
  const quantity = choosing ? manualCount : Math.min(qty, Math.max(free, 1));
  const toggle = (n: number) => {
    const next = new Set(picked);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    setManual(ranges([...next].sort((a, b) => a - b)));
  };
  const total = quantity * priceCents;

  const totalBar = (
    <div className="relative flex items-center justify-between overflow-hidden rounded-xl bg-negro px-4 py-3 text-white">
      <div aria-hidden className="franja-datos pointer-events-none absolute inset-0 opacity-70" />
      <span className="relative text-sm text-white/70">{quantity} × {euros(priceCents)}</span>
      <span className="sport relative text-3xl leading-none font-black tabular-nums text-dorado">{euros(total)}</span>
    </div>
  );

  return (
    <KeepForm action={formAction} state={state}
      className="flex flex-col gap-5 ancho:grid ancho:grid-cols-[minmax(0,1fr)_20rem] ancho:items-start ancho:gap-6 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
      <input type="hidden" name="unit_price_cents" value={priceCents} />
      <input type="hidden" name="quantity" value={quantity} />

      <div className="order-2 flex min-w-0 flex-col gap-5 ancho:order-none xl:grid xl:grid-cols-2 xl:items-start">
      <p className="px-1 text-sm text-negro/60 xl:col-span-2">
        Rellena los pasos y pulsa <b className="text-negro">Registrar venta</b><span className="ancho:hidden"> abajo</span>. Si te equivocas, un gestor puede anular la venta.
      </p>

      <section className="card reveal space-y-4">
        <Step n={1} done={buyer.trim().length > 2} title="¿Quién compra?" help="Su nombre y su móvil: ahí le llega el justificante por WhatsApp." />
        <div>
          <label className="label" htmlFor="buyer_name">Nombre y apellidos</label>
          <input id="buyer_name" name="buyer_name" required autoComplete="off" className="input" value={buyer} onChange={(e) => setBuyer(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="buyer_phone">Teléfono</label>
            <input id="buyer_phone" name="buyer_phone" type="tel" inputMode="tel" autoComplete="off" className="input" placeholder="600 000 000"
              required={channel === "whatsapp"} />
          </div>
          <div>
            <label className="label" htmlFor="buyer_email">Email</label>
            <input id="buyer_email" name="buyer_email" type="email" autoComplete="off" className="input" required={channel === "email"} />
          </div>
        </div>
        <p className="flex gap-2 rounded-xl bg-gris p-3 text-xs text-negro/60">
          <Lock size={14} className="mt-0.5 shrink-0 text-negro/40" />
          <span>
            Hace falta un teléfono o un email. Díselo al comprador: sus datos solo se usan para su compra y su justificante
            (<a href="/privacidad#compras" target="_blank" className="font-semibold text-rojo underline">Protección de datos</a>).
          </span>
        </p>
      </section>

      <section className={`card reveal space-y-4 ${choosing ? "xl:col-span-2" : ""}`}>
        <Step n={2} done={quantity > 0 && !manualError} title={raffle ? "¿Qué números le das?" : "¿Cuántas participaciones?"}
          help={
            mode === "manual"
              ? raffle
                ? "Toca los números que se lleva. Si vuelves a tocar uno, se quita. Los vendidos salen en rojo y tachados."
                : "Toca o escribe los números que le entregas (por ejemplo 12, 13, 40-42)."
              : booklet
                ? pick === "choose"
                  ? `Toca los ${raffle ? "números" : "números de participación"} que se lleva, o escribe un rango (por ejemplo 12-15). Salen los de ${seller === currentUserId ? "tu talonario" : "su talonario"}; los vendidos, en rojo y tachados.`
                  : `Con + y − dices cuántas le das. Salen solas de ${seller === currentUserId ? "tu talonario" : "su talonario"}, en orden.`
                : "Con + y − dices cuántas compra. La app le da las siguientes libres."
          } />
        {booklet && (
          <Segmented name="pick_mode" value={pick} onChange={(v) => { setPick(v); setManual(""); }} tone="negro"
            options={[["next", "Siguientes en orden"], ["choose", "Elegir números"]] as const} />
        )}
        {choosing ? (
          <div>
            {gridNumbers && gridNumbers.length > 0 && (
              <div className="mb-3">
                <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs font-semibold text-negro/65" aria-hidden>
                  <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border-2 border-dashed border-black/25 bg-white" />Libres · {freeNumbers?.length ?? 0}</span>
                  <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border-2 border-dorado bg-rojo" />Elegidos · {[...picked].filter((n) => freeSet?.has(n)).length}</span>
                  <span className="flex items-center gap-1.5"><span className="vendido h-3.5 w-3.5 rounded border-2 border-rojo" />Vendidos · {soldNumbers.length}</span>
                </div>
                <div className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5 overflow-y-auto rounded-xl bg-gris p-2">
                  {gridNumbers.map((n) => {
                    if (soldSet.has(n)) {
                      return (
                        <button key={n} type="button" aria-disabled onClick={() => setTapped(n)} aria-label={`${n}, vendido`}
                          className="vendido relative cursor-not-allowed rounded-lg border-2 border-rojo py-2.5 text-center font-mono text-base font-black text-rojo line-through decoration-2">
                          {n}
                        </button>
                      );
                    }
                    const on = picked.has(n);
                    return (
                      <button key={n} type="button" onClick={() => { toggle(n); setTapped(null); }} aria-pressed={on}
                        className={`relative rounded-lg border-2 py-2.5 text-center font-mono text-base font-black transition active:scale-95 ${
                          on ? "scale-105 border-dorado bg-negro text-dorado shadow-md shadow-black/30" : "border-dashed border-black/15 bg-white text-negro hover:border-rojo/40"}`}>
                        {n}
                      </button>
                    );
                  })}
                </div>
                {tapped !== null && (
                  <p role="status" className="mt-1.5 px-1 text-xs font-semibold text-rojo">El {tapped} ya está vendido: elige otro.</p>
                )}
              </div>
            )}
            <label className="label" htmlFor="share_numbers">{gridNumbers?.length ? "O escríbelos" : raffle ? "Números que vendes" : "Números de participación que entregas"}</label>
            <input id="share_numbers" name="share_numbers" value={manual} onChange={(e) => setManual(e.target.value)} required
              aria-invalid={Boolean(manualError)} className={`input font-mono ${manualError ? "border-rojo ring-2 ring-rojo/30" : ""}`} placeholder="Ej.: 12, 13, 40-42" inputMode="numeric" />
            <p role={manualError ? "alert" : undefined} className={`mt-1 text-xs ${manualError ? "font-semibold text-rojo" : "text-negro/65"}`}>
              {manualError || `${manualCount} ${raffle ? "seleccionados" : "seleccionadas"}. ${freeNumbers?.length ? "" : booklet ? `No quedan libres en ${seller === currentUserId ? "tu talonario" : "su talonario"}.` : availableHint ?? ""}`}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-gris py-4">
            <div className="flex items-center gap-4">
              <button type="button" aria-label="Menos" disabled={quantity <= 1}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-negro shadow-sm ring-1 ring-black/10 transition active:scale-90 disabled:opacity-40"
                onClick={() => setQty(Math.max(1, quantity - 1))}>
                <Minus size={22} strokeWidth={3} />
              </button>
              <input aria-label="Cantidad" type="number" min={1} max={free} value={quantity}
                onChange={(e) => setQty(Math.max(1, Math.min(free || 1, Number(e.target.value) || 1)))}
                className="sport w-24 bg-transparent text-center text-6xl leading-none font-black tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
              <button type="button" aria-label="Más" disabled={quantity >= free}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-rojo text-white shadow-md shadow-rojo/30 transition active:scale-90 disabled:opacity-40"
                onClick={() => setQty(Math.min(free || 1, quantity + 1))}>
                <Plus size={22} strokeWidth={3} />
              </button>
            </div>
            <div className="text-xs text-negro/60">
              Quedan {free}{booklet ? (seller === currentUserId ? " en tu talonario" : " en su talonario") : ""}
              {availableHint && <> · {availableHint}</>}
            </div>
          </div>
        )}
        <div className="ancho:hidden">{totalBar}</div>
      </section>

      <section className="card reveal space-y-4">
        <Step n={3} title="¿Ha pagado?" help={
          paid === "full" ? "Te ha dado todo el dinero." : paid === "none" ? "Pagará más tarde: queda apuntado y lo cobras desde «Mis ventas»." : "Te ha dado solo una parte: escribe cuánto."
        } />
        <Segmented name="paid_mode" value={paid} onChange={setPaid} options={[["full", "Pagado"], ["none", "Pendiente"], ["partial", "Parcial"]] as const} />
        {paid !== "none" && (
          <div className="grid gap-4 sm:grid-cols-2">
            {paid === "partial" && (
              <div>
                <label className="label" htmlFor="paid_amount">Importe cobrado (€)</label>
                <input id="paid_amount" name="paid_amount" inputMode="decimal" required className="input" placeholder="0,00" />
              </div>
            )}
            <div>
              <label className="label" htmlFor="payment_method">Forma de pago</label>
              <select id="payment_method" name="payment_method" className="input" defaultValue="cash">
                <option value="cash">Efectivo</option>
                <option value="bizum">Bizum</option>
                <option value="transfer">Transferencia</option>
                <option value="card">Tarjeta</option>
                <option value="other">Otro</option>
              </select>
            </div>
          </div>
        )}
      </section>

      <section className="card reveal space-y-4">
        <Step n={4} title="¿Cómo le mandas el justificante?" help="Su comprobante, con sus números y una referencia. Lo mejor: WhatsApp." />
        <Segmented name="channel" value={channel} onChange={setChannel} tone="negro"
          options={(emailEnabled
            ? [["whatsapp", "WhatsApp", MessageCircle], ["email", "Email", Mail], ["none", "No enviar", Ban]]
            : [["whatsapp", "WhatsApp", MessageCircle], ["none", "No enviar", Ban]]) as readonly (readonly ["whatsapp" | "email" | "none", string, typeof Ban])[]} />
        {channel === "whatsapp" && !whatsappApi && (
          <p className="text-xs text-negro/65">
            Después de registrar la venta verás el botón <b>Abrir en WhatsApp</b>: se abrirá WhatsApp con el mensaje ya escrito y solo tendrás que pulsar enviar.
          </p>
        )}
      </section>

      {(sellers?.length ?? 0) > 0 && (
        <section className="card reveal">
          <Step n={5} title="¿Quién lo ha vendido?" help="Normalmente tú. Cámbialo solo si estás apuntando una venta que hizo otro compañero." />
          <label className="label mt-3" htmlFor="seller_id">Vendedor</label>
          <select id="seller_id" name="seller_id" className="input" value={seller} onChange={(e) => { setSeller(e.target.value); setManual(""); }}>
            {sellers!.map((s) => (
              <option key={s.id} value={s.id}>{s.full_name}{s.id === currentUserId ? " (yo)" : ""}</option>
            ))}
          </select>
        </section>
      )}

      <section className="card reveal">
        <label className="label" htmlFor="notes">Observaciones (opcional)</label>
        <textarea id="notes" name="notes" rows={2} className="input" placeholder="Por ejemplo: «paga el viernes» o «es el padre de Javi»" />
      </section>

      </div>

      <div className="contents ancho:sticky ancho:top-[calc(var(--arriba)+1.5rem)] ancho:flex ancho:flex-col ancho:gap-4">
      <div className="order-1">{ticket}</div>
      <div className="hidden ancho:order-2 ancho:block">{totalBar}</div>
      <div className="order-3 empty:hidden"><FormMessage state={state} /></div>
      <div className="sticky bottom-[var(--sobre-barra)] z-10 order-4 rounded-2xl bg-gris/80 p-1.5 backdrop-blur lg:bottom-4 ancho:static ancho:bg-transparent ancho:p-0 ancho:backdrop-blur-none">
        <SubmitButton pendingText="Registrando venta…" className="btn-primary w-full py-4 text-base shadow-lg shadow-rojo/30"
          disabled={quantity < 1 || (mode !== "manual" && quantity > available) || Boolean(manualError)}>
          Registrar venta · {euros(total)}
        </SubmitButton>
      </div>
      </div>
    </KeepForm>
  );
}
