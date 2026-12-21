"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Clapperboard, Mic } from "lucide-react";
import { RayosShow } from "@/components/gala/rayos-show";
import { rehearseGalaVoice } from "@/app/(app)/admin/ensayo/actions";
import { rehearsalShow } from "@/lib/temporada/gala-rehearsal";
import type { MentionMatch } from "@/lib/temporada/gala-mentions";
import type { GalaShowData } from "@/lib/temporada/rayos-oro-server";
import type { RosterEntry } from "@/lib/plantilla/squad";

const blobUrl = (b64: string) => URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "audio/wav" }));

/** 5.7.0 · La gala Rayos de Oro entera, con ganadores al azar. Con la voz del móvil o, para probarla, con la de Don Rayo. */
export function GalaRehearsal({ roster, matches, me, year }: { roster: RosterEntry[]; matches: MentionMatch[]; me: string; year: number }) {
  const [show, setShow] = useState<GalaShowData | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const urls = useRef<string[]>([]);
  const free = () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; };
  useEffect(() => free, []);
  const open = (voice: boolean) => {
    const g = rehearsalShow(year, roster, me, matches);
    if (!g) return;
    setNote(null);
    if (!voice) return setShow(g);
    start(async () => {
      const lost = { ok: false as const, error: "Sin conexión" };
      const [w, c] = await Promise.all([rehearseGalaVoice(g.welcome.text).catch(() => lost), rehearseGalaVoice(g.closing.text).catch(() => lost)]);
      const put = (part: "welcome" | "closing", r: typeof w) => {
        if (!r.ok) return;
        const audioUrl = blobUrl(r.audio);
        urls.current.push(audioUrl);
        g[part] = { ...g[part], audioUrl, cues: r.cues };
      };
      put("welcome", w);
      put("closing", c);
      const failed = [!w.ok && `la bienvenida (${w.error})`, !c.ok && `el discurso (${c.error})`].filter(Boolean);
      if (failed.length) setNote(`No se ha podido grabar ${failed.join(" ni ")}. Ahí hablará la voz del móvil, igual que pasaría en la gala.`);
      setShow(g);
    });
  };
  return (
    <section className="card space-y-3" data-testid="ensayo-gala">
      <h2 className="flex items-center gap-2 font-bold"><span className="text-rojo"><Clapperboard size={18} /></span> Gala Rayos de Oro</h2>
      <p className="text-sm text-negro/65">
        La gala entera, del telón al palmarés, con ganadores al azar y frases y cifras inventadas: no mira los votos, así que no te destripa nada. Las menciones de oro sí llevan méritos de verdad. Cada vez salen otros.
      </p>
      {roster.length < 3 ? <p className="text-sm font-semibold">Hacen falta al menos tres jugadores en la plantilla de esta temporada.</p> : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => open(false)}><Clapperboard size={16} /> Ensayar la gala</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => open(true)}><Mic size={16} /> {busy ? "Grabando a Don Rayo…" : "Con la voz de Don Rayo"}</button>
        </div>
      )}
      <p role="status" className="text-xs text-negro/65">{busy ? "Puede tardar hasta un par de minutos. No cierres esta pantalla." : note ?? "Con la voz de Don Rayo se graban la bienvenida y el discurso: gasta dos grabaciones del cupo gratis del día."}</p>
      {show && createPortal(<RayosShow g={show} rehearsal onClose={() => { setShow(null); free(); }} />, document.body)}
    </section>
  );
}
