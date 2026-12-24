"use client";
import { useActionState, useMemo, useState, useTransition } from "react";
import { Bell, DownloadCloud, Star, Trash2 } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { Jersey } from "@/components/squad/jersey";
import { LINES, lineOf, shirtName } from "@/lib/plantilla/squad";
import { CLUB_NAME, type MatchRow } from "@/lib/partidos/matches";
import { emptyApp, type DraftApp, type ReportDraft, type ReportPlayer } from "@/lib/partidos/reports";
import type { PrefillResult, ReportState } from "@/app/(app)/partidos/report-actions";
import { askConfirm } from "@/components/confirm-dialog";

type A = (s: ReportState, f: FormData) => Promise<ReportState>;

function Toggle({ on, onClick, children, tone = "bg-negro text-white ring-negro", label }: { on: boolean; onClick: () => void; children: React.ReactNode; tone?: string; label?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick}
      className={`sport inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-black sm:gap-1.5 sm:px-2.5 sm:text-sm ring-1 transition active:scale-95 ${on ? tone : "bg-white text-negro/60 ring-black/15 hover:ring-black/30"}`}>
      {children}
    </button>
  );
}

function CardSwatch({ cls }: { cls: string }) {
  return <span aria-hidden className={`inline-block h-3.5 w-2.5 rounded-[2px] ring-1 ring-black/25 ${cls}`} />;
}

/** El acta: quién jugó, goles con asistencia, tarjetas y encajados. El MVP lo vota el equipo. */
export function ReportEditor({ action, prefill, match, pool, initial }: {
  action: A;
  prefill: (() => Promise<PrefillResult>) | null;
  match: MatchRow;
  pool: ReportPlayer[];
  initial: ReportDraft;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [pending, start] = useTransition();
  const [loading, startLoad] = useTransition();
  const [info, setInfo] = useState<{ error?: string; ok?: string }>();
  const [apps, setApps] = useState<Record<string, DraftApp>>(initial.apps);
  const goalsFor = match.goals_for ?? 0;
  const [goals, setGoals] = useState(() => Array.from({ length: goalsFor }, (_, i) => initial.goals[i] ?? { scorer: "", assist: "" }));

  const played = useMemo(() => pool.filter((p) => apps[p.player_id]), [pool, apps]);
  const starters = played.filter((p) => apps[p.player_id].started).length;
  const gks = played.filter((p) => apps[p.player_id].goalkeeper);
  const concededSum = gks.reduce((n, p) => n + apps[p.player_id].conceded, 0);
  const named = goals.filter((g) => g.scorer).length;

  const setApp = (id: string, patch: Partial<DraftApp>) => setApps((prev) => ({ ...prev, [id]: { ...(prev[id] ?? emptyApp()), ...patch } }));
  function togglePlayed(p: ReportPlayer) {
    const id = p.player_id;
    if (apps[id]) {
      const next = { ...apps };
      delete next[id];
      setApps(next);
      setGoals((gs) => gs.map((g) => ({ scorer: g.scorer === id ? "" : g.scorer, assist: g.assist === id ? "" : g.assist })));
    } else {
      const gk = lineOf(p.position) === "GK" && !Object.values(apps).some((a) => a.goalkeeper);
      setApps({ ...apps, [id]: { ...emptyApp(), goalkeeper: gk, conceded: gk ? match.goals_against ?? 0 : 0 } });
    }
  }
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("payload", JSON.stringify({ apps, goals } satisfies ReportDraft));
    start(() => formAction(fd));
  }
  async function loadLeague() {
    if (!prefill) return;
    if (Object.keys(apps).length && !(await askConfirm("Se sustituirá lo que hayas marcado por lo que diga la liga. ¿Seguir?"))) return;
    startLoad(async () => {
      const r = await prefill();
      setInfo({ error: r.error, ok: r.ok });
      if (r.draft) {
        setApps(r.draft.apps);
        setGoals(Array.from({ length: goalsFor }, (_, i) => r.draft!.goals[i] ?? { scorer: "", assist: "" }));
      }
    });
  }

  const option = (p: ReportPlayer) => <option key={p.player_id} value={p.player_id}>{p.number != null ? `${p.number} · ` : ""}{shirtName(p.player)}</option>;

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <section className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Quién jugó</h2>
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="badge bg-negro text-white">{played.length} jugaron</span>
              <span className={`badge ${starters > 7 ? "bg-rojo/10 text-rojo" : "bg-gris text-negro"}`}>{starters} titulares</span>
            </div>
          </div>
          {starters > 7 && <p className="text-sm font-semibold text-rojo">En fútbol 7 salen 7 de titulares: revisa los marcados.</p>}
          {LINES.map((l) => {
            const rows = pool.filter((p) => lineOf(p.position) === l.key);
            if (!rows.length) return null;
            return (
              <fieldset key={l.key}>
                <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-negro/65">{l.plural}</legend>
                <ul className="space-y-2">
                  {rows.map((p) => {
                    const a = apps[p.player_id];
                    return (
                      <li key={p.player_id} className={`rounded-2xl p-2 ring-1 transition ${a ? "bg-white ring-2 ring-negro" : "bg-gris ring-black/5"}`}>
                        <label className="flex cursor-pointer items-center gap-3">
                          <input type="checkbox" checked={!!a} onChange={() => togglePlayed(p)} className="h-5 w-5 shrink-0 accent-[var(--color-negro)]" />
                          <Jersey number={p.number} goalkeeper={a ? a.goalkeeper : l.key === "GK"} size={30} dim={!a} />
                          <span className="min-w-0 flex-1">
                            <span className="font-bold">{shirtName(p.player)}</span>
                            <span className="ml-1.5 text-xs text-negro/65">{p.position}</span>
                          </span>
                        </label>
                        {a && (
                          <div className="mt-2 flex flex-wrap items-center gap-1 sm:gap-1.5 sm:pl-8">
                            <Toggle on={a.started} onClick={() => setApp(p.player_id, { started: !a.started })}>Titular</Toggle>
                            <Toggle on={a.goalkeeper} tone="bg-dorado text-negro ring-dorado" onClick={() => setApp(p.player_id, { goalkeeper: !a.goalkeeper, conceded: a.goalkeeper ? 0 : a.conceded })}>Portero</Toggle>
                            {a.goalkeeper && (
                              <label className="order-last inline-flex items-center gap-1.5 text-xs font-bold max-sm:w-full">
                                Encajó
                                <input type="number" min={0} max={99} inputMode="numeric" value={a.conceded} aria-label={`Goles encajados por ${shirtName(p.player)}`}
                                  onChange={(e) => setApp(p.player_id, { conceded: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })}
                                  className="input sport w-14 px-2 py-1 text-center text-base font-black" />
                              </label>
                            )}
                            <Toggle on={a.yellows > 0} tone="bg-amber-400 text-negro ring-amber-500" label={`Amarillas: ${a.yellows}`}
                              onClick={() => setApp(p.player_id, { yellows: (a.yellows + 1) % 3, red: a.yellows + 1 === 2 ? true : a.red })}>
                              {/* 4.48.0 · Las tarjetas dicen lo que son, no solo el color (auditoría UX/UI, hallazgo 9) */}
                              <CardSwatch cls="bg-amber-400" /> Amarilla{a.yellows > 1 ? " ×2" : ""}
                            </Toggle>
                            <Toggle on={a.red} tone="rojo-fijo bg-rojo text-white ring-rojo" label="Roja" onClick={() => setApp(p.player_id, { red: !a.red })}><CardSwatch cls="rojo-fijo bg-rojo" /> Roja</Toggle>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            );
          })}
          {gks.length > 0 && concededSum !== (match.goals_against ?? 0) && (
            <p className="text-sm text-amber-800">Los porteros suman {concededSum} goles encajados y el marcador dice {match.goals_against}.</p>
          )}
        </section>

        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>⚽ Nuestros goles</h2>
            <span className="badge bg-gris text-negro">{named} de {goalsFor} con autor</span>
          </div>
          {goalsFor === 0 ? (
            <p className="text-sm text-negro/65">{CLUB_NAME} no marcó en este partido.</p>
          ) : played.length === 0 ? (
            <p className="text-sm text-negro/65">Marca primero quién jugó para poder elegir goleadores.</p>
          ) : (
            <ol className="space-y-2">
              {goals.map((g, i) => (
                <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)] items-end gap-2 rounded-2xl bg-gris p-2 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <span className="sport flex h-8 w-8 items-center justify-center rounded-full bg-negro text-sm font-black text-white">{i + 1}</span>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-bold uppercase tracking-wide text-negro/60" htmlFor={`g-${i}`}><span className="sr-only">Gol {i + 1}: </span>Gol</label>
                    <select id={`g-${i}`} value={g.scorer} className="input py-2"
                      onChange={(e) => setGoals((gs) => gs.map((x, k) => (k === i ? { scorer: e.target.value, assist: x.assist === e.target.value || e.target.value === "own" ? "" : x.assist } : x)))}>
                      <option value="">— Sin apuntar —</option>
                      {played.map(option)}
                      <option value="own">En propia puerta (del rival)</option>
                    </select>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="mb-0.5 block text-[11px] font-bold uppercase tracking-wide text-negro/60" htmlFor={`a-${i}`}><span className="sr-only">Gol {i + 1}: </span>Asistencia</label>
                    <select id={`a-${i}`} value={g.assist} disabled={g.scorer === "own"} className="input py-2"
                      onChange={(e) => setGoals((gs) => gs.map((x, k) => (k === i ? { ...x, assist: e.target.value } : x)))}>
                      <option value="">Sin asistencia</option>
                      {played.filter((p) => p.player_id !== g.scorer).map(option)}
                    </select>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* 4.48.0 · Guardar siempre a mano en el móvil (antes quedaba tras unas tres pantallas de jugadores) */}
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-20 flex items-center gap-3 rounded-2xl bg-negro p-2 pl-4 text-sm text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)] lg:hidden">
          <span className="min-w-0 flex-1 truncate"><b>{played.length}</b> jugaron{goalsFor > 0 ? <> · <b>{named}/{goalsFor}</b> goles</> : null}</span>
          <button type="submit" disabled={pending} className="btn-primary shrink-0">{pending ? "Guardando…" : match.report_saved_at ? "Guardar cambios" : "Guardar acta"}</button>
        </div>
      </div>

      <aside className="space-y-4">
        <section className="franja-datos relative overflow-hidden rounded-2xl bg-negro p-4 text-white">
          <div className="relative space-y-1.5">
            <h2 className="flex items-center gap-2 text-white"><Star size={18} className="fill-dorado text-dorado" /> MVP</h2>
            <p className="text-sm text-white/80">Lo vota el equipo. Al guardar el acta se abre la votación entre los que jugaron, hasta las 23:59 de hoy (si lo guardas pasadas las 18:00, hasta las 23:59 de mañana), y le llega un aviso a todos.</p>
          </div>
        </section>

        {prefill && (
          <section className="card space-y-2">
            <h2>Desde la liga</h2>
            <p className="text-xs text-negro/65">Trae quién jugó, los goles que tenga apuntados, lo que encajó el portero y las tarjetas. Titulares y asistencias los pones tú.</p>
            <button type="button" onClick={loadLeague} disabled={loading} className="btn-ghost w-full"><DownloadCloud size={16} className="text-rojo" /> {loading ? "Leyendo la liga…" : "Rellenar con la liga"}</button>
            <FormMessage state={info} />
          </section>
        )}

        <section className="card space-y-3">
          {!match.report_saved_at && (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="notify" defaultChecked className="h-4 w-4 accent-[var(--color-rojo)]" />
              <Bell size={15} className="text-rojo" /> Avisar al equipo (resultado y goleadores)
            </label>
          )}
          <FormMessage state={state} />
          {/* En el móvil ya está en la barra fija de abajo */}
          <button type="submit" disabled={pending} className="btn-primary hidden w-full lg:inline-flex">{pending ? "Guardando…" : match.report_saved_at ? "Guardar cambios" : "Guardar acta"}</button>
          <p className="text-xs text-negro/65">Las estadísticas de los cromos se recalculan solas al guardar.</p>
        </section>
      </aside>
    </form>
  );
}

export function DeleteReportButton({ action }: { action: () => Promise<ReportState> }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ReportState>();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} className="btn-ghost text-rojo"
        onClick={async () => { if ((await askConfirm("¿Borrar el acta? Las estadísticas de este partido dejarán de contar."))) start(async () => setState(await action())); }}>
        <Trash2 size={16} /> {pending ? "Borrando…" : "Borrar acta"}
      </button>
      <FormMessage state={state} />
    </div>
  );
}
