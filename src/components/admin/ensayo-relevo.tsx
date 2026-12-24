"use client";
import { useState, useTransition } from "react";
import { DoorOpen } from "lucide-react";
import { TurnShow } from "@/components/relevo/turn-show";
import { rehearseTurn } from "@/app/(app)/admin/ensayo/actions";
import type { TurnData } from "@/lib/temporada/relevo";

const SCENES: { title: string; items: [TurnData["kind"], string][] }[] = [
  { title: "Para todo el equipo", items: [["cierre", "Se acabó el Apertura"], ["estreno", "Empieza la Clausura"], ["temporada", "Se acabó la temporada"], ["vuelta", "Vuelve el Rayo"]] },
  { title: "Para cada uno", items: [["fichaje", "Primer día de un fichaje"], ["dia", "Mañana de partido"], ["gol", "Primer gol"], ["hito", "50 partidos"]] },
];

/** 5.30.0 · Las animaciones que se ven una sola vez, antes de que las vea nadie. */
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
      <h2 className="flex items-center gap-2 font-bold"><span className="text-rojo"><DoorOpen size={18} /></span> Animaciones que se ven una vez</h2>
      <p className="text-sm text-negro/65">
        Lo que verá cada uno al entrar en Inicio cuando toque, con los datos que hay hoy. Las de cada uno salen con tu ficha o, si aún no tienes con qué, con la de un compañero.
      </p>
      {SCENES.map((g) => (
        <div key={g.title}>
          <h3 className="mb-2 text-sm font-bold">{g.title}</h3>
          <div className="flex flex-wrap gap-2">
            {g.items.map(([kind, label]) => <button key={kind} type="button" className="btn-dark" disabled={busy} onClick={() => open(kind)}>{label}</button>)}
          </div>
        </div>
      ))}
      <p role="status" className="text-xs text-negro/65">{busy ? "Preparando…" : note}</p>
      {show && <TurnShow data={show} onClose={() => setShow(null)} />}
    </section>
  );
}
