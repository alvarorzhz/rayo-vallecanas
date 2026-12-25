import { ArrowDown, ArrowUp, Minus, Sparkles, Table2 } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { MatchRow } from "@/lib/partidos/matches";
import type { ReportView } from "@/lib/partidos/reports";
import { fetchHitos, fetchJornada } from "@/lib/partidos/post-match-server";
import { deltaLabel, pct } from "@/lib/liga/league-forecast";
import type { Hito, Jornada } from "@/lib/partidos/post-match";

/**
 * 4.36.0 · Post partido: «La jornada, de un vistazo» y «Hitos del partido».
 * Va aparte (con Suspense) para no frenar la portada mientras se lee la web de la liga.
 */
export async function PostMatchBoard({ m, report, className = "mb-6", hitos = true }: {
  m: MatchRow; report: ReportView | null; className?: string;
  /** 4.44.0 · En Inicio los hitos van dentro de la tarjeta del partido (`PostMatchHitos`), no aquí. */
  hitos?: boolean;
}) {
  const supabase = await createClient();
  const [j, h] = await Promise.all([
    fetchJornada(supabase, m).catch(() => null),
    hitos ? fetchHitos(supabase, m, report).catch(() => [] as Hito[]) : Promise.resolve([] as Hito[]),
  ]);
  if (!j && !h.length) return null;
  return (
    <div className={`${className} grid gap-4 ${j && h.length ? "md:max-ancho:grid-cols-2" : ""}`}>
      {j && <JornadaCard j={j} />}
      {h.length > 0 && <HitosCard hitos={h} />}
    </div>
  );
}

function JornadaCard({ j }: { j: Jornada }) {
  const Arrow = j.move > 0 ? ArrowUp : j.move < 0 ? ArrowDown : Minus;
  const tone = j.move > 0 ? "bg-green-600" : j.move < 0 ? "rojo-fijo bg-rojo" : "bg-negro/70";
  const d = j.pUp ? deltaLabel(j.pUp.delta) : null;
  return (
    <section className="card anim-rise space-y-3" aria-label="La jornada">
      <div className="flex items-center justify-between gap-2">
        <h2 className="sport flex items-center gap-2 text-lg font-black"><Table2 size={18} className="text-rojo" /> La {j.round.toLowerCase()}</h2>
        <Link href="/partidos?ver=clasificacion" className="text-xs font-bold text-rojo hover:underline">Clasificación →</Link>
      </div>
      <div className="flex items-center gap-3">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${tone}`}><Arrow size={24} strokeWidth={3} /></span>
        <div className="min-w-0 flex-1">
          <p className="sport text-2xl font-black leading-tight">{j.headline}</p>
          <p className="text-sm text-negro/70">
            {j.move !== 0 && <><b className="text-negro">{j.pos}º</b> de {j.total} · </>}{j.points} pts{j.zoneLine && <> · {j.zoneLine}</>}
          </p>
        </div>
      </div>
      {(j.pUp || j.neighbours) && (
        <ul className="space-y-1 text-sm">
          {j.pUp && (
            <li className="flex items-center gap-2 rounded-xl bg-dorado/15 px-3 py-1.5 ring-1 ring-dorado/40">
              <span aria-hidden>🔮</span>
              <span className="flex-1">Probabilidad de subir: <b>{pct(j.pUp.now, j.pUp.sure, j.pUp.gone)}</b></span>
              {d && <b className={d.up ? "text-green-700" : "text-rojo"} title="Cambio en esta jornada">{d.text}</b>}
            </li>
          )}
          {j.neighbours && <li className="flex items-center gap-2 rounded-xl bg-gris px-3 py-1.5"><span aria-hidden>👀</span> {j.neighbours}</li>}
        </ul>
      )}
      {j.others.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-negro/65">El resto del grupo</h3>
          <ul className="divide-y divide-black/5 text-sm">
            {j.others.map((g, i) => (
              <li key={i} className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-1 ${g.near ? "font-bold" : "text-negro/75"}`}>
                <span className="truncate text-right">{g.home}{g.homePos && <span className="ml-1 text-[11px] font-bold text-negro/60">{g.homePos}º</span>}</span>
                <span className="sport w-12 rounded bg-negro px-1 text-center font-black tabular-nums text-white">{g.gh != null && g.ga != null ? `${g.gh}-${g.ga}` : "—"}</span>
                <span className="truncate">{g.awayPos && <span className="mr-1 text-[11px] font-bold text-negro/60">{g.awayPos}º</span>}{g.away}</span>
              </li>
            ))}
          </ul>
          {j.others.some((g) => g.near) && <p className="mt-1 text-xs text-negro/60">En negrita, los partidos de los que van cerca de nosotros.</p>}
        </div>
      )}
    </section>
  );
}

function HitosCard({ hitos }: { hitos: Hito[] }) {
  const shown = hitos.slice(0, 6);
  return (
    <section className="franja-datos anim-rise relative overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg" aria-label="Hitos del partido" style={{ animationDelay: "80ms" }}>
      <h2 className="sport relative mb-2 flex items-center gap-2 text-lg font-black"><Sparkles size={18} className="text-dorado" /> Hitos del partido</h2>
      <ul className="relative space-y-1.5">
        {shown.map((h) => (
          <li key={h.text} className="flex items-start gap-2.5 rounded-xl bg-negro/85 px-3 py-2 ring-1 ring-white/15 backdrop-blur-sm">
            <span aria-hidden className="text-lg leading-none">{h.icon}</span>
            <span className="text-sm font-semibold leading-snug">{h.text}</span>
          </li>
        ))}
      </ul>
      {hitos.length > shown.length && <p className="relative mt-2 text-xs text-white/60">Y {hitos.length - shown.length} más.</p>}
    </section>
  );
}

/**
 * 4.44.0 · Los hitos dentro de la tarjeta del partido de Inicio: los tres primeros a la vista y el resto al tocar.
 * Va con Suspense, como antes, para no frenar la portada.
 */
export async function PostMatchHitos({ m, report }: { m: MatchRow; report: ReportView | null }) {
  const supabase = await createClient();
  const hitos = await fetchHitos(supabase, m, report).catch(() => [] as Hito[]);
  if (!hitos.length) return null;
  const row = (h: Hito) => (
    <li key={h.text} className="flex items-start gap-2.5">
      <span aria-hidden className="w-5 shrink-0 text-center text-base leading-snug">{h.icon}</span>
      <span className="text-sm font-semibold leading-snug">{h.text}</span>
    </li>
  );
  return (
    <div className="halfway pt-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-negro/65"><Sparkles size={14} className="text-dorado" /> Hitos del partido</h3>
      <ul className="space-y-1.5">{hitos.slice(0, 3).map(row)}</ul>
      {hitos.length > 3 && (
        <details className="group mt-1.5">
          <summary className="cursor-pointer list-none text-sm font-bold text-rojo hover:underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Ver {hitos.length - 3 === 1 ? "1 hito más" : `${hitos.length - 3} hitos más`}</span>
            <span className="hidden group-open:inline">Ver menos</span>
          </summary>
          <ul className="mt-1.5 space-y-1.5">{hitos.slice(3).map(row)}</ul>
        </details>
      )}
    </div>
  );
}
