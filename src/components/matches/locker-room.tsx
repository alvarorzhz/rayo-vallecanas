"use client";
import { useActionState, useEffect, useState } from "react";
import { DoorOpen, Pencil } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { LOCKER_MAX, lockerLabel } from "@/lib/partidos/locker-room";
import { setLockerRoom } from "@/app/(app)/partidos/locker-actions";
import { KeepForm } from "@/components/keep-form";

/**
 * 5.2.0 · El vestuario del partido. Lo ve todo el equipo; lo apunta quien llega primero (de los que van) o un gestor,
 * y al guardarlo avisa a los que van.
 */
export function LockerRoomCard({ matchId, room, by = null, canSet, className = "" }: {
  matchId: string; room: string | null; by?: string | null; canSet: boolean; className?: string;
}) {
  const [state, action] = useActionState(setLockerRoom.bind(null, matchId), undefined);
  const [editing, setEditing] = useState(false);
  const current = state && "room" in state && !state.error ? state.room ?? null : room;
  useEffect(() => { if (state?.ok) setEditing(false); }, [state]);

  const form = (
    <KeepForm action={action} state={state} className="flex gap-2">
      <label className="sr-only" htmlFor={`vestuario-${matchId}`}>Vestuario</label>
      <input id={`vestuario-${matchId}`} name="room" defaultValue={current ?? ""} maxLength={LOCKER_MAX} required={!current}
        inputMode="text" autoComplete="off" placeholder="Nº o nombre, p. ej. 3" className="input min-w-0 flex-1" autoFocus={editing} />
      <SubmitButton className="btn-primary shrink-0" pendingText="Avisando…">{current ? "Guardar" : "Apuntar y avisar"}</SubmitButton>
    </KeepForm>
  );

  return (
    <section aria-label="Vestuario" className={`card space-y-3 ${className}`}>
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${current ? "bg-rojo text-white" : "bg-gris text-negro/60"}`}><DoorOpen size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-negro/65">Vestuario</p>
          {current ? (
            <p className="sport truncate text-2xl font-black leading-tight">{lockerLabel(current)}</p>
          ) : (
            <p className="text-sm font-semibold text-negro/75">{canSet ? "¿Ya tenéis vestuario? Apúntalo y avisamos a los que vienen." : "Aún sin apuntar. Lo apunta el primero que llegue."}</p>
          )}
          {current && by && !state?.ok && <p className="text-xs text-negro/60">Lo apuntó {by}</p>}
        </div>
        {current && canSet && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost shrink-0 px-3 py-1.5 text-sm"><Pencil size={15} /> Cambiar</button>
        )}
      </div>
      {canSet && (!current || editing) && form}
      {editing && current && <p className="text-xs text-negro/60">Si lo cambias, avisamos otra vez con el vestuario nuevo. Déjalo vacío y guarda para borrarlo (sin aviso).</p>}
      <FormMessage state={state} />
    </section>
  );
}
