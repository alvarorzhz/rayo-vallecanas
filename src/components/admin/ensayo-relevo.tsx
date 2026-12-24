"use client";
import { useState, useTransition } from "react";
import { DoorOpen } from "lucide-react";
import { TurnShow } from "@/components/relevo/turn-show";
import { rehearseTurn } from "@/app/(app)/admin/ensayo/actions";
import type { TurnData } from "@/lib/temporada/relevo";

/** 5.30.0 · Las dos animaciones del relevo entre ligas, antes de que las vea nadie. */
export function TurnRehearsal() {
  const [show, setShow] = useState<TurnData | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const open = (kind: TurnData["kind"]) => start(async () => {
    setNote(null);
    const r = await rehearseTurn(kind).catch(() => ({ error: "Sin conexión. Prueba otra vez." }));
    if ("error" in r) setNote(r.error); else setShow(r.data);
  });
  return (
    <section className="card space-y-3" data-testid="ensayo-relevo">
      <h2 className="flex items-center gap-2 font-bold"><span className="text-rojo"><DoorOpen size={18} /></span> Fin del Apertura y principio de la Clausura</h2>
      <p className="text-sm text-negro/65">
        Lo que verá cada uno la primera vez que entre. El final, con los goles y el puesto que llevamos hoy. El principio, con los rivales de ahora haciendo de rivales de la Clausura.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => open("cierre")}>Se acabó el Apertura</button>
        <button type="button" className="btn-dark" disabled={busy} onClick={() => open("estreno")}>Empieza la Clausura</button>
      </div>
      <p role="status" className="text-xs text-negro/65">{busy ? "Preparando…" : note}</p>
      {show && <TurnShow data={show} onClose={() => setShow(null)} />}
    </section>
  );
}
