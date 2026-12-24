"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, MessageSquareText, Pencil, Search } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { voteGala } from "@/app/(app)/votaciones/rayos-de-oro/actions";
import { matchesWords, searchWords } from "@/lib/comun/search";
import { fecha } from "@/lib/comun/format";
import { AWARDS, goalId, MAX_REASON, type AwardKey } from "@/lib/temporada/rayos-oro";
import type { GoalOption, MyVote } from "@/lib/temporada/rayos-oro-server";

export type Candidate = { id: string; name: string; photo: string | null; number: number | null; me: boolean };
type Pick = { player: string; match: string | null; nth: number | null; reason: string };
type State = "saving" | "saved" | "error";
const FIRST_GOALS = 6;
const fromServer = (votes: MyVote[]): Partial<Record<AwardKey, Pick>> =>
  Object.fromEntries(votes.map((v) => [v.award, { player: v.player_id, match: v.match_id, nth: v.nth, reason: v.reason ?? "" }]));
/** El primer premio sin votar; con todo votado, el resumen. */
const firstMissing = (votes: MyVote[]) => { const i = AWARDS.findIndex((a) => !votes.some((v) => v.award === a.key)); return i < 0 ? AWARDS.length : i; };

/** Un jugador para votar: cromo con dorsal, foto y nombre. Uno mismo sale apagado: no vale votarse. */
function VoteCard({ c, on, onPick }: { c: Candidate; on: boolean; onPick: () => void }) {
  return (
    <button type="button" disabled={c.me} aria-pressed={on} onClick={onPick}
      className={`relative flex w-full flex-col items-center gap-1.5 rounded-xl px-1 pb-2 pt-3 text-negro transition active:scale-95 disabled:opacity-40 ${on ? "siempre-claro bg-[linear-gradient(160deg,#fbeaa6_0%,#e3c255_40%,#b8901f_100%)] ring-[3px] ring-rojo" : "bg-gris ring-1 ring-black/10"}`}>
      {c.number != null && <span aria-hidden className="sport absolute left-2 top-1.5 text-xl font-black leading-none">{c.number}</span>}
      {on && <span aria-hidden className="absolute -right-1.5 -top-1.5 grid h-7 w-7 place-items-center rounded-full bg-rojo text-white ring-2 ring-white"><Check size={16} strokeWidth={3} /></span>}
      <Avatar name={c.name} url={c.photo} size={68} />
      <span className="sport line-clamp-2 w-full break-words text-center text-[17px] font-black leading-none">{c.me ? "Tú" : c.name}</span>
    </button>
  );
}

/**
 * 5.4.0 · Votar los Rayos de Oro: un premio por pantalla. Cada toque se guarda solo (y se puede cambiar hasta el
 * cierre); la frase, al parar de escribir, salir de la caja o pasar de premio. Empieza por el primero que falte.
 * 5.7.0 · Los jugadores, en cromos por líneas; abajo, siempre a la vista, a quién llevas y «Siguiente».
 */
export function RayosVoter({ year, lines, goals, votes, until }: { year: number; lines: { label: string; players: Candidate[] }[]; goals: GoalOption[]; votes: MyVote[]; until: string }) {
  const candidates = lines.flatMap((l) => l.players);
  const [picks, setPicks] = useState(() => fromServer(votes));
  // Lo último que confirmó el servidor: si algo falla, se vuelve a esto
  const [kept, setKept] = useState(picks);
  const saved = useRef(picks);
  useEffect(() => { saved.current = kept; }, [kept]);
  const [state, setState] = useState<Partial<Record<AwardKey, State>>>({});
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(() => firstMissing(votes));
  // Lo que se ha tocado en esta visita (null: nada, ni siquiera pasar de premio)
  const [touched, setTouched] = useState<Set<AwardKey> | null>(null);
  // Al abrir al momento (public/sw.js) se ve primero la copia guardada y luego llegan los votos de verdad: se ponen,
  // sin pisar lo que se haya tocado mientras
  const [base, setBase] = useState(votes);
  if (votes !== base) {
    setBase(votes);
    const fresh = fromServer(votes);
    setPicks((x) => ({ ...fresh, ...Object.fromEntries([...(touched ?? [])].map((k) => [k, x[k]])) }));
    setKept((x) => ({ ...fresh, ...Object.fromEntries([...(touched ?? [])].map((k) => [k, x[k]])) }));
    if (!touched) setStep(firstMissing(votes));
  }
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const top = useRef<HTMLDivElement>(null);
  const why = useRef<HTMLTextAreaElement>(null);
  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const same = (a?: Pick, b?: Pick) => !!a && !!b && a.player === b.player && a.match === b.match && a.nth === b.nth && a.reason.trim() === b.reason.trim();
  // De uno en uno y en orden: dos toques seguidos no se pisan
  const save = (key: AwardKey, p: Pick) => {
    clearTimeout(typing.current); // lo que se guarda ahora ya lleva la última frase
    setState((s) => ({ ...s, [key]: "saving" }));
    setError(null);
    queue.current = queue.current.then(async () => {
      if (same(saved.current[key], p)) { setState((s) => ({ ...s, [key]: "saved" })); return; }
      const r = await voteGala({ year, award: key, player: p.player, match: p.match, nth: p.nth, reason: p.reason }).catch(() => ({ ok: false as const, error: "Sin conexión: no se ha guardado. Prueba otra vez." }));
      if (r.ok) {
        saved.current = { ...saved.current, [key]: p };
        setKept(saved.current);
        setState((s) => ({ ...s, [key]: "saved" }));
        return;
      }
      setError(r.error);
      setState((s) => ({ ...s, [key]: "error" }));
      // Se vuelve a lo guardado, sin perder la frase que estaba escribiendo
      const back = saved.current[key];
      setPicks((all) => ({ ...all, [key]: back ? { ...back, reason: p.reason } : undefined }));
    });
  };

  const done = AWARDS.filter((a) => picks[a.key]).length;
  const award = AWARDS[step];
  const mine = award ? picks[award.key] : undefined;
  const choose = (player: string, match: string | null = null, nth: number | null = null) => {
    if (!award) return;
    const p: Pick = { player, match, nth, reason: mine?.reason ?? "" };
    touch(award.key);
    setPicks((x) => ({ ...x, [award.key]: p }));
    save(award.key, p);
  };
  const touch = (key?: AwardKey) => setTouched((t) => (t && (!key || t.has(key)) ? t : new Set([...(t ?? []), ...(key ? [key] : [])])));
  const flush = () => { if (award && mine && !same(saved.current[award.key], mine)) save(award.key, mine); };
  const goTo = (i: number) => {
    flush();
    touch();
    setStep(i);
    setQ("");
    setAll(false);
    top.current?.scrollIntoView({ block: "start", behavior: "instant" });
  };

  const nameOf = (p: Pick) => {
    if (p.match) { const g = goals.find((x) => x.id === goalId({ match: p.match!, player: p.player, nth: p.nth! })); return g ? `${g.name} contra ${g.rival}` : "Un gol que ya no está en el acta"; }
    return candidates.find((c) => c.id === p.player)?.name ?? "Ya no está en la plantilla";
  };

  const words = searchWords(q);
  const found = goals.filter((g) => matchesWords(words, g.name, g.rival, g.assist));
  const chosenGoal = mine?.match ? goalId({ match: mine.match, player: mine.player, nth: mine.nth! }) : null;
  const shown = all || words.length ? found : [...found].sort((a, b) => Number(b.id === chosenGoal) - Number(a.id === chosenGoal)).slice(0, FIRST_GOALS);
  const st = award ? state[award.key] : undefined;

  return (
    <div ref={top} className="scroll-mt-24">
      <div className="franja-datos relative overflow-hidden rounded-t-2xl bg-negro px-4 py-3 text-white">
        <p className="relative text-xs font-bold uppercase tracking-[0.15em] text-dorado">{award ? `Premio ${step + 1} de ${AWARDS.length}` : "Tus votos"}</p>
        <div className="relative mt-2 flex gap-1.5">
          {AWARDS.map((a, i) => (
            <button key={a.key} type="button" onClick={() => goTo(i)} aria-label={`${a.label}${picks[a.key] ? ", votado" : ", sin votar"}`} aria-current={i === step ? "step" : undefined} className="flex-1 py-2">
              <span className={`block h-1.5 rounded-full ${picks[a.key] ? "bg-dorado" : "bg-white/30"} ${i === step ? "ring-2 ring-white" : ""}`} />
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-b-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        {award ? (
          <>
            <p aria-hidden className="text-4xl">{award.emoji}</p>
            <h2 className="sport mt-1 text-3xl font-black leading-none">{award.label}</h2>
            <p className="mt-1 text-sm text-negro/70">{award.ask}</p>

            {award.key === "golazo" ? (
              goals.length ? (
                <div className="mt-4">
                  {goals.length > FIRST_GOALS && (
                    <label className="relative mb-3 block">
                      <span className="sr-only">Buscar un gol por jugador o rival</span>
                      <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-negro/50" />
                      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por jugador o rival" className="input w-full !pl-9" />
                    </label>
                  )}
                  <ul className="space-y-2">
                    {shown.map((g) => {
                      const on = g.id === chosenGoal;
                      return (
                        <li key={g.id}>
                          <button type="button" disabled={g.mine} aria-pressed={on} onClick={() => choose(g.player, g.match, g.nth)}
                            className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition disabled:opacity-45 ${on ? "bg-dorado/15 ring-2 ring-dorado" : "ring-black/10"}`}>
                            <Avatar name={g.name} url={g.photo} size={40} />
                            <span className="min-w-0 flex-1">
                              <b className="block leading-tight">{g.name}{g.mine ? " (tú, no vale)" : ""}</b>
                              <span className="block text-sm leading-tight text-negro/70">{g.order}.º del Rayo contra {g.rival} ({g.score}){g.assist ? `, pase de ${g.assist}` : ""} · {fecha(g.date)}</span>
                            </span>
                            {on && <Check size={20} className="shrink-0 text-rojo" aria-hidden />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!shown.length && <p className="py-4 text-center text-sm text-negro/70">No hay ningún gol con eso.</p>}
                  {shown.length < found.length && <button type="button" onClick={() => setAll(true)} className="btn-ghost mt-3 w-full">Ver los {found.length} goles</button>}
                </div>
              ) : <p className="mt-4 rounded-xl bg-gris p-3 text-sm text-negro/70">Todavía no hay goles apuntados en las actas de {year}.</p>
            ) : (
              lines.map((l) => (
                <section key={l.label} className="mt-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-negro/70">{l.label}<span aria-hidden className="h-px flex-1 bg-black/10" /></h3>
                  <ul className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                    {l.players.map((c) => <li key={c.id}><VoteCard c={c} on={mine?.player === c.id} onPick={() => choose(c.id)} /></li>)}
                  </ul>
                </section>
              ))
            )}

            {mine && (
              <label className="mt-4 block rounded-xl border border-dashed border-black/25 p-3">
                <span className="block text-sm font-semibold">¿Por qué? <span className="font-normal text-negro/70">(si quieres)</span></span>
                <span className="mb-2 block text-xs text-negro/70">Puede leerse en la gala, sin decir quién la escribió.</span>
                <textarea ref={why} rows={2} maxLength={MAX_REASON} value={mine.reason} className="input w-full"
                  onBlur={flush}
                  onChange={(e) => {
                    const p = { ...mine, reason: e.target.value };
                    touch(award.key);
                    setPicks((x) => ({ ...x, [award.key]: p }));
                    // 5.7.2 · También se guarda sola al parar de escribir: con «atrás» del móvil no hay «salir de la caja»
                    clearTimeout(typing.current);
                    typing.current = setTimeout(() => save(award.key, p), 800);
                  }} />
                <span className="mt-1 block text-right text-xs tabular-nums text-negro/60">{mine.reason.length}/{MAX_REASON}</span>
              </label>
            )}
            <p role="status" className={`mt-2 min-h-5 text-sm font-semibold ${st === "error" ? "text-rojo" : "text-negro/70"}`}>
              {st === "saving" ? "Guardando…" : st === "error" ? error : mine && same(kept[award.key], mine) ? "✓ Voto guardado" : ""}
            </p>
            <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-20 -mx-2 mt-2 flex items-center gap-2 rounded-2xl bg-negro p-2 text-sm text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)] lg:bottom-4">
              <button type="button" onClick={() => goTo(step - 1)} disabled={step === 0} aria-label="Premio anterior" className="grid h-11 w-9 shrink-0 place-items-center rounded-xl disabled:opacity-30"><ChevronLeft size={20} /></button>
              <span className="min-w-0 flex-1 leading-tight">
                {mine ? <><span className="block text-xs text-white/75">Tu voto</span><b className="block truncate text-base text-dorado">{nameOf(mine)}</b></> : <span className="text-white/75">Toca al que se lo merece</span>}
              </span>
              {mine && <button type="button" aria-label={mine.reason ? "Cambiar la frase" : "Añadir una frase"} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-white/30"
                onClick={() => { why.current?.focus({ preventScroll: true }); why.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }}><MessageSquareText size={19} className={mine.reason ? "text-dorado" : ""} /></button>}
              <button type="button" onClick={() => goTo(step + 1)} className={`flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-3.5 font-black ${mine ? "bg-rojo" : "ring-1 ring-white/30"}`}>{step === AWARDS.length - 1 ? "Terminar" : mine ? "Siguiente" : "Saltar"} <ChevronRight size={17} /></button>
            </div>
          </>
        ) : (
          <>
            <h2 className="sport text-3xl font-black leading-none">{done === AWARDS.length ? "¡Todo votado!" : `Te ${AWARDS.length - done === 1 ? "falta" : "faltan"} ${AWARDS.length - done}`}</h2>
            <p className="mt-1 text-sm text-negro/70">Tus votos son secretos. Puedes cambiarlos hasta el {until}.</p>
            {error && <p role="alert" className="mt-2 text-sm font-semibold text-rojo">{error}</p>}
            <ul className="mt-3 divide-y divide-black/5">
              {AWARDS.map((a, i) => {
                const p = picks[a.key];
                return (
                  <li key={a.key}>
                    <button type="button" onClick={() => goTo(i)} className="flex w-full items-center gap-3 py-2.5 text-left">
                      <span aria-hidden className="text-2xl">{a.emoji}</span>
                      <span className="min-w-0 flex-1"><span className="block text-xs text-negro/70">{a.label}</span><b className={`block truncate ${p ? "" : "text-rojo"}`}>{p ? nameOf(p) : "Sin votar"}</b></span>
                      <Pencil size={15} className="shrink-0 text-negro/50" aria-label={p ? "Cambiar" : "Votar"} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
