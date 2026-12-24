"use client";
import { useActionState, useState } from "react";
import { BellRing, Dices, PartyPopper, Trophy } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { BomboReplay } from "@/components/lottery/bombo";
import { MvpGala } from "@/components/matches/mvp-gala";
import { GoalBurst, OUR_SHORT, type Burst } from "@/components/matches/goal-burst";
import { unlockLocutor } from "@/components/matches/locutor";
import { goalCall } from "@/lib/partidos/commentator";
import { shirtName, type RosterEntry } from "@/lib/plantilla/squad";
import { rehearsePush, type EnsayoState } from "@/app/(app)/admin/ensayo/actions";
import { KeepForm } from "@/components/keep-form";

/**
 * 4.61.0 · Gestión → Control → Ensayo (solo superadministrador). Todo lo de aquí pasa solo en tu pantalla
 * (o en tus móviles, el aviso): no se guarda nada ni le llega a nadie más.
 */

function Head({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <>
      <h2 className="flex items-center gap-2 font-bold"><span className="text-rojo">{icon}</span> {title}</h2>
      <p className="mt-1 text-sm text-negro/65">{children}</p>
    </>
  );
}

const PRESETS = [
  { key: "convocatoria", label: "Convocatoria", title: "📋 Convocatoria: Rayo Vallecañas – Rival", body: "Estás convocado para el domingo a las 11:00. ¿Vas? Contesta en la app.", url: "/partidos" },
  { key: "resultado", label: "Resultado", title: "⚽ Final: Rayo Vallecañas 3 – 1 Rival", body: "¡Victoria! Ya puedes votar al MVP del partido.", url: "/partidos" },
  { key: "voz", label: "La Voz", title: "📰 La Voz del Rayo", body: "Ya está la crónica del partido. Don Rayo tiene mucho que decir.", url: "/la-voz" },
  { key: "libre", label: "Libre", title: "", body: "", url: "/" },
] as const;

/** 1 · Aviso de prueba, solo a tus móviles. */
export function PushRehearsal() {
  const [state, action] = useActionState<EnsayoState, FormData>(rehearsePush, undefined);
  const [p, setP] = useState<(typeof PRESETS)[number]>(PRESETS[0]);
  return (
    <KeepForm action={action} state={state} className="card space-y-3" data-testid="ensayo-aviso">
      <Head icon={<BellRing size={18} />} title="Aviso de prueba">
        Mira cómo se ve un aviso en tu móvil antes de mandárselo a todos. Solo te llega a ti y no se apunta en el registro de avisos.
      </Head>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Plantilla del aviso">
        {PRESETS.map((x) => (
          <button key={x.key} type="button" onClick={() => setP(x)} aria-pressed={p.key === x.key}
            className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${p.key === x.key ? "bg-negro text-white ring-negro" : "bg-white text-negro/70 ring-negro/15 hover:ring-negro/40"}`}>
            {x.label}
          </button>
        ))}
      </div>
      <div key={p.key} className="space-y-3">
        <div>
          <label className="label" htmlFor="e-title">Título</label>
          <input id="e-title" name="title" maxLength={120} defaultValue={p.title} className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="e-body">Texto</label>
          <textarea id="e-body" name="body" maxLength={400} rows={2} defaultValue={p.body} className="input" required />
        </div>
        <input type="hidden" name="url" value={p.url} />
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-dark" pendingText="Enviando…"><BellRing size={16} /> Mandármelo solo a mí</SubmitButton>
    </KeepForm>
  );
}

const rand = (n: number) => 1 + Math.floor(Math.random() * n);

/** 2 · El bombo de la rifa con un número inventado. */
export function BomboRehearsal() {
  const [total, setTotal] = useState(100);
  const [number, setNumber] = useState(() => rand(100));
  const n = Math.min(Math.max(1, number || 1), Math.max(1, total || 1));
  return (
    <section className="card space-y-3" data-testid="ensayo-bombo">
      <Head icon={<Dices size={18} />} title="Bombo de la rifa">
        Ensaya el sorteo con un número inventado: gira, cae la bola y salen las cifras, con el locutor si tienes el sonido puesto. No se sortea nada.
      </Head>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="e-total">Números de la rifa</label>
          <input id="e-total" type="number" inputMode="numeric" min={2} max={99999} value={total}
            onChange={(e) => setTotal(Number(e.target.value))} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="e-num">Número que sale</label>
          <input id="e-num" type="number" inputMode="numeric" min={1} max={total} value={number}
            onChange={(e) => setNumber(Number(e.target.value))} className="input" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={() => setNumber(rand(Math.max(1, total || 1)))}>Otro al azar</button>
        <BomboReplay key={`${n}-${total}`} campaignId="ensayo" label="Ensayar el bombo" number={n} total={Math.max(n, total || 1)}
          buyer="Comprador de prueba" seller="Vendedor de prueba" campaign="Rifa de ensayo" />
      </div>
    </section>
  );
}

/** 3 y 4 · Gala del MVP y pantalla de ¡GOOOL! con un jugador de la plantilla. */
export function MatchRehearsal({ roster, me }: { roster: RosterEntry[]; me: string }) {
  const [id, setId] = useState(roster[0]?.player.id ?? "");
  const [rival, setRival] = useState("Rival de prueba");
  const [burst, setBurst] = useState<Burst | null>(null);
  const [goals, setGoals] = useState(0);
  const entry = roster.find((r) => r.player.id === id) ?? roster[0];
  if (!entry)
    return (
      <section className="card">
        <Head icon={<Trophy size={18} />} title="Gala del MVP y ¡GOOOL!">Hace falta tener la plantilla de esta temporada para ensayarlas.</Head>
      </section>
    );
  const name = shirtName(entry.player);
  const goal = () => {
    unlockLocutor();
    const gf = goals + 1;
    setGoals(gf);
    setBurst({
      us: true, minute: `${10 + gf * 7}'`, home: gf, away: 0, homeName: OUR_SHORT, awayName: (rival.trim() || "Rival").toUpperCase(),
      who: { name, number: entry.number, photo: entry.player.photo_url, assist: null, goalsToday: gf },
      speech: goalCall({ scorer: name, assist: null, goalsToday: gf, gf, ga: 0, rival }),
    });
  };
  return (
    <section className="card space-y-3" data-testid="ensayo-partido">
      <Head icon={<Trophy size={18} />} title="Gala del MVP y ¡GOOOL!">
        Elige un jugador y mira la gala del sobre dorado o la pantalla de gol del directo, con el locutor. Nadie más lo ve y no cuenta para nada.
      </Head>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="e-player">Jugador</label>
          <select id="e-player" value={entry.player.id} onChange={(e) => { setId(e.target.value); setGoals(0); }} className="input">
            {roster.map((r) => <option key={r.player.id} value={r.player.id}>{r.number != null ? `${r.number} · ` : ""}{shirtName(r.player)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="e-rival">Rival</label>
          <input id="e-rival" value={rival} maxLength={40} onChange={(e) => setRival(e.target.value)} className="input" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MvpGala key={entry.player.id} matchId="ensayo" auto={false} entry={entry} votes={7} picked={false} rival={rival || "Rival"} me={me} />
        <button type="button" className="btn-primary !px-3 !py-1.5 text-xs" onClick={goal}><PartyPopper size={14} /> Cantar un gol</button>
        {goals > 0 && <span className="text-xs text-negro/60">Van {goals} – 0 en el ensayo</span>}
      </div>
      {burst && <GoalBurst burst={burst} onClose={() => setBurst(null)} />}
    </section>
  );
}
