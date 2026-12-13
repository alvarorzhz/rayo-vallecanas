"use client";
import { useEffect, useState, useTransition } from "react";
import { Check, MessageCircle, Smartphone } from "lucide-react";
import { BoardMessage } from "@/components/board-message";
import { REPLY_LABEL, REPLY_TONE } from "@/lib/convocatorias/callups";
import type { CallupWaItem, CallupWaState } from "@/app/(app)/partidos/callup-actions";

/** Los ya enviados de este partido se recuerdan en este móvil (no en la BD): solo sirve para no repetir. */
const storeKey = (matchId: string) => `rv-wa-convocatoria-${matchId}`;
function readSent(matchId: string): Set<string> {
  try {
    const raw = localStorage.getItem(storeKey(matchId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

/**
 * 4.60.0 · «Avisar por WhatsApp»: un botón por convocado que abre su chat con el mensaje escrito y su enlace
 * personal para contestar. El gestor solo tiene que darle a Enviar en cada chat.
 */
export function CallupWhatsapp({ matchId, action }: { matchId: string; action: () => Promise<CallupWaState> }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<CallupWaState>();
  const [all, setAll] = useState(false);
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => setSent(readSent(matchId)), [matchId]);

  const markSent = (id: string) => {
    const next = new Set(sent).add(id);
    setSent(next);
    try {
      localStorage.setItem(storeKey(matchId), JSON.stringify([...next]));
    } catch {
      /* modo privado: no pasa nada */
    }
  };

  const items = state?.items;
  const waiting = items?.filter((i) => i.reply === "pending") ?? [];
  const shown: CallupWaItem[] = !items ? [] : all || !waiting.length ? items : waiting;

  return (
    <div className="space-y-2">
      {!items && (
        <button type="button" disabled={pending} className="btn-ghost w-full" onClick={() => start(async () => setState(await action()))}>
          <MessageCircle size={16} className="text-green-600" /> {pending ? "Preparando…" : "Avisar por WhatsApp, uno a uno"}
        </button>
      )}
      {state?.error && <BoardMessage tone="error">{state.error}</BoardMessage>}
      {items && (
        <div className="rounded-xl bg-gris/60 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-bold"><MessageCircle size={16} className="text-green-600" /> Avisar por WhatsApp</p>
            {waiting.length > 0 && waiting.length < items.length && (
              <div className="flex gap-1 text-xs" role="group" aria-label="A quién">
                <button type="button" onClick={() => setAll(false)} className={`rounded-full px-2.5 py-1 font-semibold ${!all ? "bg-negro text-white" : "bg-white ring-1 ring-black/10"}`}>Sin responder · {waiting.length}</button>
                <button type="button" onClick={() => setAll(true)} className={`rounded-full px-2.5 py-1 font-semibold ${all ? "bg-negro text-white" : "bg-white ring-1 ring-black/10"}`}>Todos · {items.length}</button>
              </div>
            )}
          </div>
          <p className="mb-2 text-xs text-negro/65">Cada botón abre su chat con el mensaje ya escrito y su enlace para contestar Voy o No voy sin entrar en la app. Dale a Enviar y vuelve aquí para el siguiente.</p>
          {!items.length ? (
            <p className="text-sm text-negro/65">No hay convocados.</p>
          ) : (
            <ul className="space-y-1.5">
              {shown.map((i) => {
                const done = sent.has(i.playerId);
                return (
                  <li key={i.playerId} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-black/5">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-sm font-bold">
                        {i.name}
                        {i.push && <Smartphone size={13} className="shrink-0 text-negro/40" aria-label="Tiene los avisos de la app activados" />}
                      </span>
                      <span className={`badge mt-0.5 text-[11px] ${REPLY_TONE[i.reply]}`}>{REPLY_LABEL[i.reply]}</span>
                    </span>
                    {i.url ? (
                      <a href={i.url} target="_blank" rel="noopener" onClick={() => markSent(i.playerId)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold ${done ? "bg-green-50 text-green-800 ring-1 ring-green-600/30" : "bg-green-600 text-white hover:bg-green-700"}`}>
                        {done ? <><Check size={15} /> Enviado</> : <><MessageCircle size={15} /> Enviar</>}
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-negro/60" title="Ponle el teléfono en su ficha, en Contacto">Sin teléfono en la ficha</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
