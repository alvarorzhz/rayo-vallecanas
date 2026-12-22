import { after } from "next/server";
import { requireOn, requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { ensureBalance, fetchBalanceFacts, fetchBalanceHome, readBalancePress } from "@/lib/temporada/balance-server";
import { fallbackBalance, gradeText, type Subject } from "@/lib/temporada/balance";
import { DonRayo } from "@/components/news/don-rayo";
import { RedoBalance } from "@/components/balance/redo";
import { Empty, PageHeader } from "@/components/ui";
import { redoBalanceAction } from "./actions";

export const metadata = { title: "Don Rayo hace balance" };
export const maxDuration = 180; // la voz puede tardar; el mismo valor que otras pantallas (tope de funciones de Vercel)

/** 5.12.0 · El balance de la liga: Don Rayo con su voz, el boletín de notas del equipo y lo más destacado. */
export default async function BalancePage() {
  await requirePerm("matches", "read");
  const s = await requireOn("news");
  const supabase = await createClient();
  const b = await fetchBalanceHome(supabase);
  const press = b ? await readBalancePress(b).catch(() => null) : null;
  // Grabado: el boletín del que habla. Si aún no, se calcula ahora
  const facts = b ? press?.facts ?? await fetchBalanceFacts(b) : null;
  const back = { href: "/partidos", label: "Partidos" };
  if (!b || !facts) {
    return (
      <>
        <PageHeader title="Don Rayo hace balance" back={back} />
        <Empty art="bench" title="El presidente está en el bar">Don Rayo hace balance en el parón y al acabar cada liga. Vuelve entonces.</Empty>
      </>
    );
  }
  if (!press) after(() => ensureBalance(b));
  const { report } = facts;
  const text = press?.text ?? fallbackBalance(facts);

  return (
    <>
      <PageHeader title="Don Rayo hace balance" back={back}
        subtitle={<><b>{b.league} {b.season}</b> · {facts.played} partidos{facts.pos && <> · {facts.pos.pos}º de {facts.pos.total}</>}</>} />
      <div className="mx-auto max-w-2xl space-y-5">
        <DonRayo key={press?.audioUrl ?? "movil"} text={text} audioUrl={press?.audioUrl ?? null} cues={press?.cues ?? null} score={null} balance={{ league: b.league, ai: !!press?.ai }} />
        {/* Fuera de Don Rayo: al cambiar la voz se vuelve a montar y se perdería el «Grabado» */}
        {s.profile.role === "superadmin" && <RedoBalance action={redoBalanceAction} />}

        <section aria-labelledby="boletin" className="card">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="boletin" className="sport text-2xl font-black">Boletín de notas</h2>
            {!b.final && <span className="badge bg-dorado/20 text-negro">Provisional</span>}
          </div>
          <ul className="mt-2 divide-y divide-black/10">{report.subjects.map((x) => <Row key={x.key} s={x} />)}</ul>
          <div className="mt-1 flex items-center justify-between border-t-2 border-negro pt-3">
            <span className="font-bold">Media del equipo</span>
            <Grade n={report.average} />
          </div>
          <div className="relative mt-4 flex items-center gap-4 overflow-hidden rounded-2xl bg-negro p-4 text-white">
            <span data-testid="nota-presidente" className="anim-score sport grid h-20 w-20 shrink-0 -rotate-6 place-items-center rounded-full text-4xl font-black tabular-nums text-dorado ring-4 ring-dorado">{gradeText(report.final)}</span>
            <div className="min-w-0">
              <p className="sport text-xs font-black uppercase tracking-[0.2em] text-dorado">Nota del presidente</p>
              <p className="sport text-2xl font-black leading-tight">{report.verdict}</p>
              <p className="text-sm text-white/75">{report.final > report.average ? "Sube la media porque para eso es el presidente. No admite reclamaciones." : "No se puede subir más. Ganas no le faltan."}</p>
            </div>
          </div>
          {b.next && <p className="mt-3 text-sm text-negro/70">{b.left === 1 ? "Falta un partido" : `Faltan ${b.left} partidos`}, {b.next}. Cuando acabe la liga, Don Rayo pondrá la nota definitiva.</p>}
        </section>

        {facts.highlights.length > 0 && (
          <section aria-labelledby="cuaderno" className="card">
            <h2 id="cuaderno" className="sport text-2xl font-black">El cuaderno del presidente</h2>
            <dl className="mt-2 divide-y divide-black/10">
              {facts.highlights.map((h) => (
                <div key={h.label} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden className="text-xl">{h.emoji}</span>
                  <div className="min-w-0"><dt className="text-xs text-negro/65">{h.label}</dt><dd className="font-bold">{h.value}</dd></div>
                </div>
              ))}
            </dl>
          </section>
        )}
        <p className="text-center text-xs text-negro/60">Las notas salen de los partidos de liga. En ataque y defensa, un 5 es la media del grupo. Los resultados cuentan más que lo demás.</p>
      </div>
    </>
  );
}

function Row({ s }: { s: Subject }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span aria-hidden className="text-2xl">{s.emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight">{s.label}</p>
        <p className="text-xs text-negro/65">{s.fact}</p>
        <p className="mt-1 text-sm italic text-negro/80">«{s.note}»</p>
      </div>
      <Grade n={s.grade} />
    </li>
  );
}

const Grade = ({ n }: { n: number }) => (
  <span className={`sport w-14 shrink-0 text-right text-3xl font-black tabular-nums ${n < 5 ? "text-rojo" : ""}`}>{gradeText(n)}</span>
);
