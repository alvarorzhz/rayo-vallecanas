"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, Check, ChevronLeft, Minus, Plus, Star, X } from "lucide-react";
import { Jersey } from "@/components/squad/jersey";
import { Crest } from "@/components/matches/crest";
import { CLUB_SHORT, rivalShort, type Rival } from "@/lib/partidos/matches";
import { emptyApp, type DraftApp, type ReportDraft } from "@/lib/partidos/reports";
import { fitGoals, nextCard } from "@/lib/partidos/acta-express";
import { CYCLE } from "@/lib/partidos/discipline";
import type { ReportState } from "@/app/(app)/partidos/report-actions";

/** inCycle: amarillas del ciclo de liga que ya lleva (null si el partido no es de liga). */
export type ExpressPlayer = { id: string; name: string; number: number | null; gk: boolean; going: boolean; inCycle: number | null };

type Save = (input: { gf: number; ga: number; draft: ReportDraft; notify: boolean }) => Promise<ReportState>;
type Sources = { callups: number; live: boolean; league: boolean; leagueNote: string | null };

const STEPS = ["Marcador", "Quién jugó", "Goles", "Portero y tarjetas", "Resumen"] as const;

/**
 * 4.66.0 · Acta express: el acta en cuatro pasos y un resumen, con un toque por cosa (sin teclado ni desplegables).
 * Llega rellena con lo que se sabe (convocatoria, acta en vivo y liga). Para casos raros sigue el acta completa.
 */
export function ActaExpress({ matchId, home, rival, players, initial, score, sources, hasLineup, startAtSummary, save }: {
  matchId: string;
  home: boolean;
  rival: Rival;
  players: ExpressPlayer[];
  initial: ReportDraft;
  score: { gf: number; ga: number; from: "match" | "live" | "league" | null };
  sources: Sources;
  hasLineup: boolean;
  startAtSummary: boolean;
  save: Save;
}) {
  const [step, setStep] = useState(startAtSummary ? 4 : 0);
  const [gf, setGf] = useState(score.gf);
  const [ga, setGa] = useState(score.ga);
  const [apps, setApps] = useState<Record<string, DraftApp>>(initial.apps);
  const [goals, setGoals] = useState(() => fitGoals(initial.goals, score.gf));
  const [notify, setNotify] = useState(true);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const played = players.filter((p) => apps[p.id]);
  const named = goals.filter((g) => g.scorer).length;
  const gks = played.filter((p) => apps[p.id].goalkeeper);

  function changeGoals(n: number) {
    setGf(n);
    setGoals((gs) => fitGoals(gs, n));
  }
  function changeAgainst(n: number) {
    setGa(n);
    // Con un solo portero, lo encajado le va a él
    setApps((prev) => {
      const keepers = Object.entries(prev).filter(([, a]) => a.goalkeeper);
      return keepers.length === 1 ? { ...prev, [keepers[0][0]]: { ...keepers[0][1], conceded: n } } : prev;
    });
  }
  function togglePlayed(p: ExpressPlayer) {
    if (apps[p.id]) {
      const next = { ...apps };
      delete next[p.id];
      setApps(next);
      setGoals((gs) => gs.map((g) => ({ scorer: g.scorer === p.id ? "" : g.scorer, assist: g.assist === p.id ? "" : g.assist })));
    } else {
      const keeper = p.gk && !Object.values(apps).some((a) => a.goalkeeper);
      setApps({ ...apps, [p.id]: { ...emptyApp(), started: keeper, goalkeeper: keeper, conceded: keeper ? ga : 0 } });
    }
  }
  const patch = (id: string, x: Partial<DraftApp>) => setApps((prev) => ({ ...prev, [id]: { ...(prev[id] ?? emptyApp()), ...x } }));
  function makeKeeper(id: string) {
    setApps((prev) => Object.fromEntries(Object.entries(prev).map(([k, a]) => [k, k === id
      ? { ...a, goalkeeper: true, started: a.started || !Object.values(prev).some((x) => x.started), conceded: ga }
      : { ...a, goalkeeper: false, conceded: 0 }])));
  }
  // 5.1.0 · Hubo cambio de portero: se añade otro y se reparten los encajados (lo que falte, al nuevo)
  function addKeeper(id: string) {
    setApps((prev) => {
      const sum = Object.entries(prev).filter(([k, a]) => a.goalkeeper && k !== id).reduce((n, [, a]) => n + a.conceded, 0);
      return { ...prev, [id]: { ...prev[id], goalkeeper: true, conceded: Math.max(0, ga - sum) } };
    });
  }
  function dropKeeper(id: string) {
    setApps((prev) => {
      const next = { ...prev, [id]: { ...prev[id], goalkeeper: false, conceded: 0 } };
      // Si queda uno solo, lo encajado es todo suyo
      const left = Object.entries(next).filter(([, a]) => a.goalkeeper);
      if (left.length === 1) next[left[0][0]] = { ...left[0][1], conceded: ga };
      return next;
    });
  }

  function submit() {
    setError(null);
    start(async () => {
      const r = await save({ gf, ga, draft: { apps, goals }, notify });
      if (r?.error) setError(r.error);
    });
  }

  const us = { name: CLUB_SHORT, us: true };
  const them = { name: rivalShort(rival), us: false };
  const scoreText = home ? `${us.name} ${gf} - ${ga} ${them.name}` : `${them.name} ${ga} - ${gf} ${us.name}`;
  const last = step === STEPS.length - 1;

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-4">
      {/* Pasos */}
      <ol className="flex gap-1.5" aria-label="Pasos del acta">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1">
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} aria-label={`Paso ${i + 1}: ${label}`}
              className={`block h-1.5 w-full rounded-full transition ${i === step ? "bg-rojo" : i < step ? "bg-negro" : "bg-black/15"}`} />
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section className="space-y-3">
          <h2 className="sport text-2xl font-black uppercase">¿Cómo ha acabado?</h2>
          <div className="franja relative overflow-hidden rounded-3xl bg-negro p-4 text-white">
            <div className="relative flex items-center justify-between gap-2">
              {(home ? [us, them] : [them, us]).map((t, i) => (
                <div key={i} className={`flex w-20 flex-col items-center gap-1 ${i === 1 ? "order-3" : ""}`}>
                  <Crest us={t.us} rival={rival} size={40} />
                  <span className="sport w-full truncate text-center font-black uppercase">{t.name}</span>
                </div>
              ))}
              <div className="order-2 flex items-center gap-3">
                {(home ? [[gf, changeGoals, "Rayo"], [ga, changeAgainst, them.name]] : [[ga, changeAgainst, them.name], [gf, changeGoals, "Rayo"]]).map(([v, set, who], i) => (
                  <Stepper key={i} value={v as number} onChange={set as (n: number) => void} label={`Goles de ${who}`} />
                ))}
              </div>
            </div>
          </div>
          {score.from && score.from !== "match" && (
            <Note>{score.from === "live" ? "📋 Marcador del acta en vivo." : "🏆 Goles que da la liga. Revisa el del rival."} Tócalo solo si no cuadra.</Note>
          )}
          {score.from === "match" && <Note>🏆 Es el resultado guardado. Tócalo solo si no cuadra.</Note>}
        </section>
      )}

      {step === 1 && (
        <PlayedStep players={players} apps={apps} onToggle={togglePlayed} onStarter={(id) => patch(id, { started: !apps[id].started })}
          sources={sources} hasLineup={hasLineup} />
      )}

      {step === 2 && <GoalsStep gf={gf} goals={goals} setGoals={setGoals} played={played} byId={byId} />}

      {step === 3 && (
        <section className="space-y-4">
          <div className="space-y-2">
            <h2 className="sport text-2xl font-black uppercase">🧤 {gks.length > 1 ? "Porteros" : "Portero"}</h2>
            {gks.length === 0 && <Note>Nadie marcado de portero: toca abajo al que se puso los guantes.</Note>}
            {gks.length > 1 && <p className="text-sm text-negro/65">Pon a cada uno los goles que le metieron mientras estuvo en la portería.</p>}
            {gks.map((p) => (
              <div key={p.id} className="card flex items-center gap-3 py-2.5">
                <Jersey number={p.number} goalkeeper size={34} />
                <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                <span className="text-xs font-bold uppercase text-negro/60">Encajó</span>
                <Stepper small value={apps[p.id].conceded} onChange={(n) => patch(p.id, { conceded: n })} label={`Goles encajados por ${p.name}`} />
                {gks.length > 1 && (
                  <button type="button" onClick={() => dropKeeper(p.id)} aria-label={`${p.name} no fue de portero`} className="rounded-full p-1.5 text-negro/60 hover:bg-rojo/10 hover:text-rojo"><X size={16} /></button>
                )}
              </div>
            ))}
            {gks.length > 1 && gks.reduce((n, p) => n + apps[p.id].conceded, 0) !== ga && (
              <p className="text-sm text-amber-800">Los porteros suman {gks.reduce((n, p) => n + apps[p.id].conceded, 0)} encajados y el marcador dice {ga}.</p>
            )}
            <KeeperPicker played={played} apps={apps} onPick={makeKeeper} onAdd={addKeeper} />
          </div>
          <div className="space-y-2">
            <h2 className="sport text-2xl font-black uppercase">🟨 Tarjetas</h2>
            <p className="text-sm text-negro/65">Un toque: amarilla. Otro: doble amarilla (expulsado). Otro: roja directa. Otro: nada.</p>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {played.map((p) => {
                const a = apps[p.id];
                const card = a.red ? (a.yellows >= 2 ? "🟨🟨" : "🟥") : a.yellows ? "🟨" : "";
                return (
                  <li key={p.id}>
                    <Chip p={p} on={!!card} tone={a.red ? "red" : "yellow"} onClick={() => patch(p.id, nextCard(a))}
                      label={`${p.name}: ${card ? (a.red ? (a.yellows >= 2 ? "doble amarilla" : "roja") : "amarilla") : "sin tarjeta"}`}
                      tag={card || undefined} keeper={a.goalkeeper} />
                  </li>
                );
              })}
            </ul>
            {played.filter((p) => apps[p.id].yellows === 1 && !apps[p.id].red && p.inCycle != null).map((p) => {
              const n = (p.inCycle ?? 0) + 1;
              return <Note key={p.id}>⚠️ {p.name}: {n >= CYCLE ? `ciclo cumplido (${CYCLE}ª), no juega el próximo` : `${n} de ${CYCLE} del ciclo${n === CYCLE - 1 ? " · a una de la sanción" : ""}`}.</Note>;
            })}
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-3">
          <div className="franja relative overflow-hidden rounded-3xl bg-negro p-4 text-white">
            <div className="relative space-y-2">
              <p className="sport text-3xl font-black uppercase leading-none">{scoreText}</p>
              <ul className="space-y-1 text-sm text-white/90">
                <li>👟 <b>{played.length} jugaron</b>{played.some((p) => apps[p.id].started) ? ` · ${played.filter((p) => apps[p.id].started).length} titulares` : ""}</li>
                {gf > 0 && <li>⚽ {goals.map((g) => g.scorer === "own" ? "En propia" : g.scorer ? `${byId.get(g.scorer)?.name ?? "?"}${g.assist ? ` (${byId.get(g.assist)?.name ?? "?"})` : ""}` : "Sin autor").join(" · ")}</li>}
                {gks.length > 0 && <li>🧤 {gks.map((p) => `${p.name} encajó ${apps[p.id].conceded}`).join(" · ")}</li>}
                {played.some((p) => apps[p.id].yellows || apps[p.id].red) && (
                  <li>{played.filter((p) => apps[p.id].yellows || apps[p.id].red).map((p) => `${apps[p.id].red ? (apps[p.id].yellows >= 2 ? "🟨🟨" : "🟥") : "🟨"} ${p.name}`).join(" · ")}</li>
                )}
              </ul>
            </div>
          </div>
          {played.length === 0 && <p className="text-sm font-semibold text-rojo">Marca quién jugó (paso 2) para poder guardar.</p>}
          {gf > 0 && named < gf && <Note>Hay {gf - named === 1 ? "un gol" : `${gf - named} goles`} sin autor. Se puede guardar así y completarlo luego.</Note>}
          <div className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-2 ring-dorado">
            <Star size={20} className="shrink-0 fill-dorado text-dorado" />
            <p className="text-sm"><b className="sport uppercase">Votación del MVP</b><br />Se abre al guardar entre los que jugaron, con aviso a todo el equipo.</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-[var(--color-rojo)]" />
            <Bell size={15} className="text-rojo" /> Avisar al equipo (resultado y goleadores)
          </label>
          {error && <p role="alert" className="rounded-xl bg-rojo/10 px-3 py-2 text-sm font-semibold text-rojo">{error}</p>}
          {score.from === "match" && (
            <p className="text-center text-sm text-negro/60">¿Algo raro (titulares, asistencias…)? <Link href={`/partidos/${matchId}/acta`} className="font-bold text-rojo hover:underline">Abrir el acta completa</Link></p>
          )}
        </section>
      )}

      {/* Barra fija: siempre a mano en el móvil */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-20 flex items-center gap-2 rounded-2xl bg-negro p-2 pl-3 text-sm text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)] lg:bottom-4">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} aria-label="Paso anterior" className="rounded-xl p-2 text-white/80 hover:bg-white/10"><ChevronLeft size={20} /></button>
        )}
        <span className="min-w-0 flex-1 truncate">
          {last ? <>Listo para guardar</> : <>Paso {step + 1} de {STEPS.length - 1}{step === 1 ? <> · <b>{played.length}</b> jugaron</> : step === 2 && gf > 0 ? <> · <b>{named}/{gf}</b> con autor</> : null}</>}
        </span>
        {last ? (
          <button type="button" disabled={pending || played.length === 0} onClick={submit} className="btn-primary shrink-0 bg-dorado text-negro">{pending ? "Guardando…" : "Guardar acta"}</button>
        ) : (
          <button type="button" onClick={() => setStep(step + 1)} className="btn-primary shrink-0">{step === STEPS.length - 2 ? "Revisar" : "Siguiente"}</button>
        )}
      </div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-dorado/10 px-3 py-2 text-sm ring-1 ring-dorado/40">{children}</p>;
}

function Stepper({ value, onChange, label, small = false }: { value: number; onChange: (n: number) => void; label: string; small?: boolean }) {
  const set = (n: number) => onChange(Math.max(0, Math.min(99, n)));
  if (small) {
    return (
      <span className="inline-flex items-center gap-1" role="group" aria-label={label}>
        <button type="button" onClick={() => set(value - 1)} aria-label="Uno menos" className="grid h-8 w-8 place-items-center rounded-lg bg-gris ring-1 ring-black/10"><Minus size={14} /></button>
        <span className="sport w-7 text-center text-xl font-black tabular-nums" aria-live="polite">{value}</span>
        <button type="button" onClick={() => set(value + 1)} aria-label="Uno más" className="grid h-8 w-8 place-items-center rounded-lg bg-dorado text-negro"><Plus size={14} /></button>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-center gap-1.5" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value + 1)} aria-label={`${label}: uno más`} className="grid h-10 w-12 place-items-center rounded-xl bg-rojo active:scale-95"><Plus size={20} /></button>
      <span className="sport text-6xl font-black leading-none tabular-nums" aria-live="polite">{value}</span>
      <button type="button" onClick={() => set(value - 1)} aria-label={`${label}: uno menos`} className="grid h-10 w-12 place-items-center rounded-xl bg-white/10 active:scale-95"><Minus size={20} /></button>
    </span>
  );
}

function Chip({ p, on, onClick, label, tag, keeper, tone = "black", compact = false }: {
  p: ExpressPlayer; on: boolean; onClick: () => void; label?: string; tag?: string; keeper?: boolean; tone?: "black" | "red" | "yellow"; compact?: boolean;
}) {
  const ring = !on ? "bg-black/[0.06] text-negro/50 ring-1 ring-black/10" : tone === "red" ? "bg-rojo/5 ring-[3px] ring-rojo" : tone === "yellow" ? "bg-amber-50 ring-[3px] ring-amber-400" : "bg-white ring-2 ring-negro";
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label}
      className={`relative flex w-full items-center gap-2 rounded-2xl text-left font-bold transition active:scale-95 ${compact ? "p-1.5 text-[13px]" : "p-2 text-sm"} ${ring}`}>
      <Jersey number={p.number} goalkeeper={keeper ?? p.gk} size={compact ? 24 : 30} dim={!on} />
      <span className="min-w-0 flex-1 truncate">{p.name}</span>
      {tag && <span className="sport absolute -top-2 right-2 rounded-md bg-negro px-1.5 text-[11px] font-black uppercase text-white">{tag}</span>}
    </button>
  );
}

function PlayedStep({ players, apps, onToggle, onStarter, sources, hasLineup }: {
  players: ExpressPlayer[]; apps: Record<string, DraftApp>; onToggle: (p: ExpressPlayer) => void; onStarter: (id: string) => void; sources: Sources; hasLineup: boolean;
}) {
  const [all, setAll] = useState(false);
  const [starters, setStarters] = useState(false);
  // Arriba los que iban (o ya venían marcados al abrir); el resto de la plantilla, plegado. Se fija al abrir
  // para que la lista no cambie al tocar (sin «Voy» se enseña toda la plantilla desde el principio)
  const [first] = useState(() => new Set(players.filter((p) => p.going || apps[p.id]).map((p) => p.id)));
  const main = players.filter((p) => first.has(p.id) || apps[p.id]);
  const rest = players.filter((p) => !main.includes(p));
  const list = all || first.size === 0 ? [...main, ...rest] : main;
  const nStarters = players.filter((p) => apps[p.id]?.started).length;
  const from = [sources.callups ? `los ${sources.callups} «Voy»` : null, sources.live ? "el acta en vivo" : null, sources.league ? "el acta de la liga" : null].filter(Boolean);
  return (
    <section className="space-y-3">
      <div>
        <h2 className="sport text-2xl font-black uppercase">{starters ? "¿Quién salió de titular?" : "¿Quién jugó?"}</h2>
        <p className="text-sm text-negro/65">{starters ? "Toca a los que salieron de inicio." : "Toca para quitar o poner."}{from.length && !starters ? ` Viene de ${from.join(", ").replace(/, ([^,]*)$/, " y $1")}.` : ""}</p>
      </div>
      {!starters && sources.leagueNote && <Note>🏆 {sources.leagueNote}. Se queda con lo demás.</Note>}
      <ul className="grid grid-cols-2 gap-2">
        {list.map((p) => {
          const a = apps[p.id];
          return (
            <li key={p.id}>
              {starters ? (
                a ? <Chip p={p} on={a.started} tone="red" onClick={() => onStarter(p.id)} tag={a.started ? "Titular" : undefined} keeper={a.goalkeeper} label={`${p.name}: ${a.started ? "titular" : "entró desde el banquillo"}`} />
                  : null
              ) : (
                <Chip p={p} on={!!a} onClick={() => onToggle(p)} keeper={a?.goalkeeper} label={`${p.name}: ${a ? "jugó" : "no jugó"}`} />
              )}
            </li>
          );
        })}
      </ul>
      {!starters && !all && rest.length > 0 && first.size > 0 && (
        <button type="button" onClick={() => setAll(true)} className="text-sm font-bold text-rojo hover:underline">+ Añadir de la plantilla ({rest.length} más)</button>
      )}
      <p className="flex items-center gap-1.5 text-sm text-negro/65">
        {starters ? <Check size={15} className="text-rojo" /> : null}
        {starters ? `${nStarters} titulares.` : nStarters ? `Titulares: ${nStarters}${hasLineup ? ", de la alineación" : ""}.` : "Sin titulares marcados (no hace falta)."}{" "}
        <button type="button" onClick={() => setStarters(!starters)} className="font-bold text-rojo hover:underline">{starters ? "Listo" : "Cambiar titulares"}</button>
      </p>
      {starters && nStarters > 7 && <p className="text-sm font-semibold text-rojo">En fútbol 7 salen 7 de titulares: revisa los marcados.</p>}
    </section>
  );
}

function GoalsStep({ gf, goals, setGoals, played, byId }: {
  gf: number; goals: ReportDraft["goals"]; setGoals: (fn: (g: ReportDraft["goals"]) => ReportDraft["goals"]) => void; played: ExpressPlayer[]; byId: Map<string, ExpressPlayer>;
}) {
  const firstOpen = goals.findIndex((g) => !g.scorer);
  const [cur, setCur] = useState<number | null>(firstOpen >= 0 ? firstOpen : null);
  const [stage, setStage] = useState<"scorer" | "assist">("scorer");
  if (gf === 0) return <section className="space-y-2"><h2 className="sport text-2xl font-black uppercase">⚽ Nuestros goles</h2><p className="text-sm text-negro/65">El Rayo no marcó: nada que apuntar aquí.</p></section>;
  if (played.length === 0) return <section className="space-y-2"><h2 className="sport text-2xl font-black uppercase">⚽ Nuestros goles</h2><p className="text-sm text-negro/65">Marca primero quién jugó (paso 2).</p></section>;

  const g = cur != null ? goals[cur] : null;
  const advance = (list: ReportDraft["goals"], from: number) => {
    const n = list.findIndex((x, i) => i > from && !x.scorer);
    const m = n >= 0 ? n : list.findIndex((x) => !x.scorer);
    setCur(m >= 0 ? m : null);
    setStage("scorer");
  };
  const setGoal = (i: number, v: ReportDraft["goals"][number], next: boolean) => {
    const list = goals.map((x, k) => (k === i ? v : x));
    setGoals(() => list);
    if (next) advance(list, i);
  };
  const who = (id: string) => (id === "own" ? "En propia puerta" : byId.get(id)?.name ?? "?");

  return (
    <section className="space-y-2">
      <h2 className="sport text-2xl font-black uppercase">⚽ {gf === 1 ? "1 gol" : `${gf} goles`} del Rayo</h2>
      <ol className="space-y-2">
        {goals.map((x, i) => (
          <li key={i}>
            <button type="button" onClick={() => { setCur(i); setStage(x.scorer && x.scorer !== "own" ? "assist" : "scorer"); }}
              className={`flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-2 text-left ring-1 ring-black/5 ${cur === i ? "ring-[3px] ring-rojo" : ""}`}>
              <span className={`sport grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-black text-white ${cur === i ? "bg-rojo" : "bg-negro"}`}>{i + 1}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className={`block truncate font-bold ${x.scorer ? "" : "text-negro/45"}`}>{x.scorer ? who(x.scorer) : "¿Quién lo marcó?"}</span>
                <span className="block truncate text-xs text-negro/60">
                  {cur === i && stage === "assist" ? "¿Quién dio el pase?" : x.scorer === "own" ? "del rival" : x.scorer ? (x.assist ? `asist. ${who(x.assist)}` : "sin asistencia") : "toca para elegir"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {g && cur != null && (
        <div className="space-y-2 rounded-2xl bg-gris p-2 ring-1 ring-black/5">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-negro/60">Gol {cur + 1} · {stage === "scorer" ? "goleador" : "asistencia"}</p>
          <ul className="grid grid-cols-3 gap-1.5">
            {played.filter((p) => stage === "scorer" || p.id !== g.scorer).map((p) => (
              <li key={p.id}>
                <Chip compact p={p} on onClick={() => {
                  if (stage === "scorer") { setGoal(cur, { scorer: p.id, assist: g.assist === p.id ? "" : g.assist }, false); setStage("assist"); }
                  else setGoal(cur, { ...g, assist: p.id }, true);
                }} tone={(stage === "scorer" ? g.scorer : g.assist) === p.id ? "red" : "black"} />
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            {stage === "scorer" ? (
              <>
                <button type="button" className="btn-ghost text-sm" onClick={() => setGoal(cur, { scorer: "own", assist: "" }, true)}>En propia (del rival)</button>
                <button type="button" className="btn-ghost text-sm" onClick={() => setGoal(cur, { scorer: "", assist: "" }, false)}>Sin apuntar</button>
              </>
            ) : (
              <button type="button" className="btn-ghost col-span-2 text-sm" onClick={() => setGoal(cur, { ...g, assist: "" }, true)}>Sin asistencia</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Elegir portero. «Cambiar portero»: el elegido pasa a ser el único. 5.1.0 · «Hubo cambio de portero»:
 * se añade otro (un jugador de campo que se puso los guantes, o el portero que volvió a la portería).
 */
function KeeperPicker({ played, apps, onPick, onAdd }: { played: ExpressPlayer[]; apps: Record<string, DraftApp>; onPick: (id: string) => void; onAdd: (id: string) => void }) {
  const any = played.some((p) => apps[p.id].goalkeeper);
  const [mode, setMode] = useState<"pick" | "add" | null>(any ? null : "pick");
  if (!mode) {
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" onClick={() => setMode("add")} className="text-sm font-bold text-rojo hover:underline">🔁 Hubo cambio de portero</button>
        <button type="button" onClick={() => setMode("pick")} className="text-sm font-bold text-negro/60 hover:text-rojo hover:underline">Cambiar portero</button>
      </div>
    );
  }
  const list = mode === "add" ? played.filter((p) => !apps[p.id].goalkeeper) : played;
  return (
    <div className="space-y-1.5">
      {mode === "add" && <p className="text-sm font-semibold">¿Quién se puso también de portero?</p>}
      <ul className="grid grid-cols-3 gap-1.5">
        {list.map((p) => (
          <li key={p.id}><Chip compact p={p} on={apps[p.id].goalkeeper} keeper={apps[p.id].goalkeeper}
            onClick={() => { (mode === "add" ? onAdd : onPick)(p.id); setMode(null); }} label={`${mode === "add" ? "También de portero" : "Portero"}: ${p.name}`} /></li>
        ))}
      </ul>
      {any && <button type="button" onClick={() => setMode(null)} className="text-sm font-bold text-negro/60 hover:underline">Cancelar</button>}
    </div>
  );
}
