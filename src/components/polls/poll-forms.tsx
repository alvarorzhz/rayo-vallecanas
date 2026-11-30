"use client";
import { useActionState, useState, useTransition } from "react";
import { BellRing, Clock, Lock, LockOpen, Radio, Square, Trash2, UserX } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { DURATIONS } from "@/lib/polls";
import { madridInput } from "@/lib/mvp";
import { fecha } from "@/lib/format";
import { UntilForm, type Until } from "@/components/until-form";

type S = { error?: string; ok?: string } | undefined;

/** Botones grandes «Sí» / «No». Se puede cambiar el voto mientras esté abierta. */
export function VoteButtons({ action, mine, dark = false }: { action: (vote: boolean) => Promise<S>; mine: boolean | null; dark?: boolean }) {
  const [choice, setChoice] = useState<boolean | null>(mine);
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  function send(v: boolean) {
    const before = choice;
    setChoice(v);
    start(async () => {
      const r = await action(v);
      if (r?.error) setChoice(before);
      setState(r);
    });
  }
  const opts = [
    { v: true, label: "Sí", emoji: "✅", on: "bg-emerald-500 text-white ring-emerald-300" },
    { v: false, label: "No", emoji: "❌", on: "bg-rojo text-white ring-red-300" },
  ];
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Tu voto" className="grid grid-cols-2 gap-2">
        {opts.map((o) => {
          const on = choice === o.v;
          return (
            <button key={o.label} type="button" disabled={pending} aria-pressed={on} onClick={() => send(o.v)}
              className={`sport flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-2xl font-black ring-2 transition active:scale-95 ${
                on ? `${o.on} scale-[1.03] shadow-lg` : dark ? "bg-white/10 text-white ring-white/20 hover:bg-white/20" : "bg-white text-negro ring-black/10 hover:ring-negro/30"
              }`}>
              <span aria-hidden className="text-xl leading-none">{o.emoji}</span>{o.label}
            </button>
          );
        })}
      </div>
      {pending ? (
        <p className={`text-sm ${dark ? "text-white/80" : "text-negro/65"}`}>Guardando…</p>
      ) : state?.error ? (
        <FormMessage state={state} />
      ) : choice !== null ? (
        <p className={`text-sm ${dark ? "text-white/80" : "text-negro/65"}`}>Has votado <b>{choice ? "SÍ" : "NO"}</b>. Puedes cambiarlo hasta el cierre.</p>
      ) : null}
    </div>
  );
}

/** Recordar, cerrar ya y borrar (quien gestiona los avisos). */
export function PollAdminActions({ remind, close, remove, open, missing, live, toggleLive }: {
  remind: () => Promise<S>; close: () => Promise<S>; remove: () => Promise<S>; open: boolean; missing: number;
  live?: boolean; toggleLive?: (live: boolean) => Promise<S>;
}) {
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<S>, ask?: string) => {
    if (ask && !confirm(ask)) return;
    start(async () => setState(await fn()));
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {open && (
          <button type="button" disabled={pending || missing === 0} className="btn-ghost px-3 py-1.5 text-sm" onClick={() => run(remind)}>
            <BellRing size={15} className="text-rojo" /> Recordar a los que faltan{missing ? ` (${missing})` : ""}
          </button>
        )}
        {open && toggleLive && (
          <button type="button" disabled={pending} className="btn-ghost px-3 py-1.5 text-sm"
            onClick={() => run(() => toggleLive(!live), live ? undefined : "¿Poner la votación en directo? Todos verán ya el recuento y quién ha votado qué.")}>
            <Radio size={15} className="text-rojo" /> {live ? "Ver votos solo al cerrar" : "Poner en directo"}
          </button>
        )}
        {open && (
          <button type="button" disabled={pending} className="btn-ghost px-3 py-1.5 text-sm" onClick={() => run(close, "¿Cerrar la votación ahora? Ya no se podrá votar.")}>
            <Square size={14} /> Cerrar ya
          </button>
        )}
        <button type="button" disabled={pending} className="btn-ghost px-3 py-1.5 text-sm text-rojo" onClick={() => run(remove, "¿Borrar la votación y todos sus votos? No se puede deshacer.")}>
          <Trash2 size={15} /> Borrar
        </button>
      </div>
      {pending ? <p className="text-sm text-negro/65">Un momento…</p> : <FormMessage state={state} />}
    </div>
  );
}

/** Formulario para lanzar una votación sí/no. */
export function PollForm({ action }: { action: (s: S, f: FormData) => Promise<S> }) {
  const [state, formAction] = useActionState(action, undefined);
  const [duration, setDuration] = useState("24");
  const [live, setLive] = useState(false);
  const [secret, setSecret] = useState(false);
  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="poll-question">Pregunta (se contesta con sí o no)</label>
        <input id="poll-question" name="question" required minLength={3} maxLength={140} className="input" placeholder="Ej.: ¿Hacemos cena de Navidad el viernes 19?" />
      </div>
      <div>
        <label className="label" htmlFor="poll-details">Detalles <span className="font-normal text-negro/60">(opcional)</span></label>
        <textarea id="poll-details" name="details" maxLength={500} rows={2} className="input" placeholder="Ej.: Sería en el Bar El Barrio a las 21:30, unos 20 € por cabeza." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="poll-audience">¿Quién vota?</label>
          <select id="poll-audience" name="audience" className="input" defaultValue="all">
            <option value="all">Todo el equipo</option>
            <option value="player">Solo los jugadores</option>
            <option value="admin">Solo los gestores</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="poll-duration">¿Cuánto dura?</label>
          <select id="poll-duration" name="duration" className="input" value={duration} onChange={(e) => setDuration(e.target.value)}>
            {DURATIONS.map((d) => <option key={d.hours} value={d.hours}>{d.label}</option>)}
            <option value="custom">Hasta un día y hora…</option>
          </select>
        </div>
      </div>
      {duration === "custom" && (
        <div>
          <label className="label" htmlFor="poll-until">Se cierra el</label>
          <input id="poll-until" name="until" type="datetime-local" required className="input" />
        </div>
      )}
      <fieldset>
        <legend className="label">¿Cuándo se ven los votos?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { v: false, icon: <Clock size={14} />, title: "Al cerrar", text: "Mientras está abierta solo se ve cuánta gente ha votado. El resultado sale al final." },
            { v: true, icon: <Radio size={14} />, title: "En directo", text: secret
              ? "El recuento de sí y no se ve desde el primer voto (es secreta: sin nombres)."
              : "Desde el primer voto todos ven el recuento y quién ha votado qué." },
          ].map((o) => (
            <label key={o.title} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 text-sm ring-2 transition ${live === o.v ? "bg-rojo/5 ring-rojo" : "bg-gris ring-transparent"}`}>
              <input type="radio" name="live" value={o.v ? "on" : ""} checked={live === o.v} onChange={() => setLive(o.v)} className="mt-0.5 size-4 accent-rojo" />
              <span><b className="flex items-center gap-1">{o.icon} {o.title}</b> <span className="text-negro/65">{o.text}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 rounded-xl bg-gris p-3 text-sm">
        <input type="checkbox" name="anonymous" checked={secret} onChange={(e) => setSecret(e.target.checked)} className="mt-0.5 size-4 accent-rojo" />
        <span><b className="flex items-center gap-1"><Lock size={14} /> Voto secreto</b>
          <span className="text-negro/65">Nadie ve quién ha votado qué, ni los gestores: solo el recuento. Si no lo marcas, se ve el voto de cada uno {live ? "desde el principio" : "al cerrar"}.</span></span>
      </label>
      <label className="flex items-start gap-3 rounded-xl bg-gris p-3 text-sm">
        <input type="checkbox" name="notify" defaultChecked className="mt-0.5 size-4 accent-rojo" />
        <span><b>Avisar al móvil</b> <span className="text-negro/65">con los botones «Sí» y «No» para votar desde el propio aviso.</span></span>
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Lanzando…">Lanzar votación</SubmitButton>
    </form>
  );
}

export type SuperVote = { user_id: string; name: string; vote: boolean | null };

/**
 * 4.39.0 · Palancas del superadministrador en una votación sí/no: cambiar la hora de cierre
 * (abierta) o reabrirla (cerrada), y quitar el voto de alguien.
 */
export function PollSuperPanel({ open, closesAt, reopenAt, shortcuts, votes, setClose, removeVote, dark = false }: {
  open: boolean; closesAt: string; reopenAt: string; shortcuts: { label: string; value: string }[];
  votes: SuperVote[]; setClose: Until; removeVote: (userId: string) => Promise<S>; dark?: boolean;
}) {
  const [form, setForm] = useState<"time" | "votes" | null>(null);
  const [state, setState] = useState<S>();
  const [pending, start] = useTransition();
  const btn = `inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold ring-1 transition active:scale-95 disabled:opacity-60 ${
    dark ? "bg-white/10 text-white ring-white/20 hover:bg-white/20" : "bg-white text-negro ring-black/15 hover:ring-negro/40"}`;
  const on = "!bg-dorado !text-negro !ring-dorado";
  const toggle = (f: typeof form) => { setState(undefined); setForm(form === f ? null : f); };
  function remove(v: SuperVote) {
    if (!confirm(`¿Quitar el voto de ${v.name}? Podrá volver a votar si la votación sigue abierta.`)) return;
    start(async () => setState(await removeVote(v.user_id)));
  }
  return (
    <div className={`space-y-2 border-t pt-3 ${dark ? "border-white/10" : "border-black/10"}`}>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={form === "time"} onClick={() => toggle("time")} className={`${btn} ${form === "time" ? on : ""}`}>
          {open ? <Clock size={15} className={form === "time" ? "" : "text-dorado"} /> : <LockOpen size={15} className={form === "time" ? "" : "text-rojo"} />}
          {open ? "Cambiar la hora" : "Reabrir la votación"}
        </button>
        {votes.length > 0 && (
          <button type="button" aria-expanded={form === "votes"} onClick={() => toggle("votes")} className={`${btn} ${form === "votes" ? on : ""}`}>
            <UserX size={15} className={form === "votes" ? "" : dark ? "text-dorado" : "text-rojo"} /> Quitar un voto
          </button>
        )}
      </div>
      {form === "time" && (
        <UntilForm initial={open ? madridInput(closesAt) : reopenAt} shortcuts={shortcuts} notifyDefault={!open} dark={dark}
          label={open ? "Guardar la hora" : "Reabrir la votación"} busyLabel={open ? "Guardando…" : "Reabriendo…"}
          help={open ? `Ahora se cierra el ${fecha(closesAt, true)}.` : "Se quedan los votos que había y cada uno puede cambiar el suyo. Hasta el nuevo cierre el resultado vuelve a estar oculto (salvo si es en directo)."}
          action={setClose} onDone={(r) => { setForm(null); setState(r); }} />
      )}
      {form === "votes" && (
        <ul className={`divide-y rounded-xl text-sm ${dark ? "divide-white/10 bg-white/5 ring-1 ring-white/10" : "divide-black/5 bg-gris"}`}>
          {votes.map((v) => (
            <li key={v.user_id} className="flex min-h-12 items-center justify-between gap-2 px-3 py-1.5">
              <span className="min-w-0 truncate font-semibold">{v.name}{v.vote !== null && <span className={`ml-2 text-xs ${dark ? "text-white/70" : "text-negro/60"}`}>{v.vote ? "✅ Sí" : "❌ No"}</span>}</span>
              <button type="button" disabled={pending} onClick={() => remove(v)} className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ring-1 ${dark ? "text-white ring-white/25 hover:bg-white/10" : "text-rojo ring-rojo/30 hover:bg-rojo/5"}`}>Quitar</button>
            </li>
          ))}
        </ul>
      )}
      {state ? <FormMessage state={state} /> : <p className={`text-xs ${dark ? "text-white/55" : "text-negro/55"}`}>Solo lo ves tú, como superadministrador.</p>}
    </div>
  );
}
