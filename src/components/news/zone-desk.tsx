"use client";
import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { Eye, EyeOff, Globe, Mic, Send, X } from "lucide-react";
import { askConfirm } from "@/components/confirm-dialog";
import { FormMessage } from "@/components/form-message";
import { KeepForm } from "@/components/keep-form";
import { SubmitButton } from "@/components/submit-button";
import { ZONE_QUESTION_MAX, type ZoneStatus } from "@/lib/noticias/mixed-zone";
import type { ZoneState } from "@/app/(app)/la-voz/zona-actions";

type Row = { id: string; name: string; photo: string | null; question: string; answer: string | null; status: ZoneStatus; hidden: boolean; web: boolean; open: boolean };

/** 5.42.0 · Lo que ve la redacción de la zona mixta de un partido. */
export function ZoneDesk({ rows, matchId, canWeb, players, article, ask, drop, review }: {
  rows: Row[];
  matchId: string;
  /** Solo el superadministrador decide qué sale en la web. */
  canWeb: boolean;
  players: { id: string; label: string }[];
  article: { href: string; published: boolean } | null;
  ask: (prev: ZoneState, f: FormData) => Promise<ZoneState>;
  drop: (id: string, matchId: string) => Promise<ZoneState>;
  review: (id: string, matchId: string, answer: string, hidden: boolean, web: boolean) => Promise<ZoneState>;
}) {
  const [state, send] = useActionState(ask, undefined);
  const [msg, setMsg] = useState<ZoneState>();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ZoneState>) => start(async () => setMsg(await fn()));

  return (
    <div className="space-y-5">
      <p className="text-sm text-negro/75">
        Lo que contestan sale solo en la crónica, dentro de la app. En la web, únicamente lo que {canWeb ? "tú saques" : "saque un superadministrador"}.{" "}
        {article ? <Link href={article.href} className="font-bold text-rojo hover:underline">{article.published ? "Ver la crónica" : "Seguir con la crónica"}</Link>
          : <Link href={`/la-voz/nueva?tipo=cronica&partido=${matchId}`} className="font-bold text-rojo hover:underline">Escribir la crónica</Link>}
      </p>
      <FormMessage state={msg} />

      {rows.length ? (
        <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
          {rows.map((r) => (
            <li key={r.id} className="flex gap-3 p-4">
              {r.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={r.photo} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover object-top" />
                : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gris text-negro/70"><Mic size={20} /></span>}
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-tight">{r.name}</p>
                <p className="mt-0.5 text-sm text-negro/70">{r.question}</p>
                {r.status === "answered" ? (
                  <>
                    <p className={`mt-2 text-xl font-bold leading-tight [overflow-wrap:anywhere] ${r.hidden ? "text-negro/60 line-through" : ""}`}>«{r.answer}»</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button type="button" disabled={pending} onClick={() => run(() => review(r.id, matchId, r.answer!, !r.hidden, false))} className="btn-ghost text-sm">
                        {r.hidden ? <><Eye size={16} /> Volver a ponerla</> : <><EyeOff size={16} /> Quitarla de La Voz</>}
                      </button>
                      {!r.hidden && (canWeb || r.web) && (
                        <button type="button" disabled={pending} aria-pressed={r.web} onClick={() => run(() => review(r.id, matchId, r.answer!, false, !r.web))} className={`${r.web ? "btn-dark" : "btn-ghost"} text-sm`}>
                          <Globe size={16} /> {r.web ? "Sale en la web" : "Sacarla en la web"}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-negro/70">
                    <span className="mr-auto">{r.status === "declined" ? "Hoy no habla con la prensa" : r.open ? "Aún no ha contestado" : "No contestó a tiempo"}</span>
                    {r.status === "pending" && r.open && (
                      <button type="button" disabled={pending} className="btn-ghost text-sm"
                        onClick={async () => { if (await askConfirm(`¿Retirar la pregunta a ${r.name}?`)) run(() => drop(r.id, matchId)); }}><X size={16} /> Retirar</button>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-2xl bg-white p-4 text-sm text-negro/75 ring-1 ring-black/5">Todavía no se ha preguntado a nadie de este partido. La app pregunta sola a tres jugadores cuando se guarda el acta.</p>}

      {players.length > 0 && (
        <KeepForm action={send} state={state} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
          <h2 className="text-lg font-bold leading-tight">Preguntar a alguien más</h2>
          <label className="block text-sm font-semibold">Jugador
            <select name="player_id" required defaultValue="" className="input mt-1">
              <option value="" disabled>Elige a quién</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Pregunta
            <textarea name="question" required rows={2} maxLength={ZONE_QUESTION_MAX} className="input mt-1" placeholder="¿Qué se te pasó por la cabeza en la chilena?" />
          </label>
          <FormMessage state={state} />
          <SubmitButton className="btn-primary w-full sm:w-auto"><Send size={18} /> Mandar la pregunta</SubmitButton>
        </KeepForm>
      )}
    </div>
  );
}
