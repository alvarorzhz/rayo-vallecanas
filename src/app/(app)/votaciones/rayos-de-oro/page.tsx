import Link from "next/link";
import { after } from "next/server";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { Empty, PageHeader } from "@/components/ui";
import { ShareImageButton } from "@/components/matches/share-image";
import { Palmares } from "@/components/gala/palmares";
import { ReasonsReview } from "@/components/gala/reasons-review";
import { TurnoutLine, TurnoutList } from "@/components/gala/turnout";
import { RayosVoter } from "@/components/gala/voter";
import { RayosCard } from "@/components/gala/home-card";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { groupByLine, shirtName } from "@/lib/plantilla/squad";
import { galaStage, justOpened, whenText } from "@/lib/temporada/rayos-oro";
import { fetchEdition, fetchGalaShow, fetchGoals, fetchMyVotes, fetchReasons, fetchTurnout, galaTick, galaTickDue } from "@/lib/temporada/rayos-oro-server";

export const metadata = { title: "Rayos de Oro" };
export const maxDuration = 60;

/** 5.4.0 · Rayos de Oro: se vota, se espera a la gala o se ve el palmarés, según el momento. */
export default async function RayosDeOroPage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const s = await requirePerm("squad");
  if (!s.can("matches")) await requirePerm("matches");
  const supabase = await createClient();
  const e = await fetchEdition(supabase);
  const back = { href: "/votaciones", label: "Votaciones" };
  if (!e) return <><PageHeader title="Rayos de Oro" back={back} /><Empty art="ballot" title="Aún no hay gala">Los premios de fin de año se votan en diciembre.</Empty></>;
  const stage = galaStage(e);
  if (galaTickDue(e, stage)) after(() => galaTick());
  const boss = s.realRole === "superadmin" && !s.viewingAs;
  const [voting, show, reasons, turnout] = await Promise.all([
    stage === "voting" ? Promise.all([fetchRoster(supabase, e.season), fetchGoals(supabase, e.year, s.user.id), fetchMyVotes(supabase, e.year, s.user.id)]) : null,
    stage === "open" ? fetchGalaShow(supabase, e, s.user.id) : null,
    boss ? fetchReasons(supabase, e.year) : null,
    stage === "voting" || (boss && stage === "counting") ? fetchTurnout(e.year) : null,
  ]);
  // 5.46.3 · El primer día, sin destripar: el palmarés va plegado hasta que se ve la gala (al salir de ella llega con ?vista=1)
  const spoiler = !!show?.awards.length && justOpened(e) && !(await searchParams).vista;
  const subtitle = stage === "voting" ? `Siete premios, un voto secreto en cada uno. Hasta el ${whenText(e.closes_at)}.`
    : stage === "counting" ? "La votación está cerrada." : "Los premios del vestuario para despedir el año.";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Rayos de Oro ${e.year}`} subtitle={subtitle} back={back} />
      {turnout && <TurnoutLine voters={turnout.voters} total={turnout.total} />}
      {voting && (
        <RayosVoter year={e.year} until={whenText(e.closes_at)} goals={voting[1]} votes={voting[2]}
          lines={groupByLine(voting[0].filter((r) => r.status !== "left")).map((g) => ({
            label: g.line.plural,
            players: g.rows.map((r) => ({ id: r.player_id, name: shirtName(r.player), photo: r.player.photo_url, number: r.number, me: r.player.user_id === s.user.id })),
          }))} />
      )}
      {stage === "counting" && <RayosCard h={{ edition: e, stage, mine: 0, voters: 0 }} />}
      {spoiler && (
        <Link href="/votaciones/rayos-de-oro/gala" className="ro-card mb-4 block rounded-2xl p-5 text-center text-white shadow-lg ring-1 ring-dorado/60">
          <span className="sport block text-2xl font-black">Se abre el telón</span>
          <span className="mt-1 block text-sm text-white/85">Don Rayo tiene los sobres. El palmarés está debajo, tapado, para no fastidiarte la sorpresa.</span>
          <span className="mt-3 inline-block rounded-full bg-dorado px-6 py-2.5 text-base font-black text-negro">🎬 Ver la gala →</span>
        </Link>
      )}
      {show && (show.awards.length ? (<Folded when={spoiler}>
        <section className="ro-card rounded-2xl p-4 text-white shadow-lg ring-1 ring-dorado/60">
          <Palmares g={show} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/votaciones/rayos-de-oro/gala" className="ro-btn ro-btn-gold">🎬 Ver la gala</Link>
            <ShareImageButton url={`/api/gala/${e.year}/imagen`} name={`rayos-de-oro-${e.year}`} title={`Rayos de Oro ${e.year}`} label="Compartir palmarés" className="ro-btn" />
          </div>
        </section></Folded>
      ) : <Empty art="ballot" title="Sin premios">Este año nadie votó. El que viene, más.</Empty>)}
      {boss && turnout && <TurnoutList t={turnout} />}
      {reasons && (stage !== "open" || reasons.length > 0) && <ReasonsReview rows={reasons} />}
    </div>
  );
}

/** Plegado con su botón, o tal cual. */
function Folded({ when, children }: { when: boolean; children: React.ReactNode }) {
  if (!when) return children;
  return (
    <details data-testid="palmares-tapado">
      <summary className="cursor-pointer rounded-xl px-2 py-3 text-center text-sm font-semibold underline">Ver el palmarés sin la gala</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
