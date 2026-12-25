import { CalmLink as Link } from "@/components/calm-link";
import { ChevronRight, ClipboardCheck, Mic, Star, Target, Vote } from "lucide-react";
import { Jersey } from "@/components/squad/jersey";
import { ReplyBox } from "@/components/matches/callup-forms";
import { ChoiceButtons, VoteButtons } from "@/components/polls/poll-forms";
import { PorraBox } from "@/components/matches/porra-box";
import { replyCallup } from "@/app/(app)/partidos/callup-actions";
import { votePoll, votePollChoice } from "@/app/(app)/votaciones/actions";
import { savePorra } from "@/app/(app)/partidos/porra-actions";
import { REPLIES, type CallupRow } from "@/lib/convocatorias/callups";
import { hhmm, rivalShort, shortDay, type MatchRow } from "@/lib/partidos/matches";
import { lineOf } from "@/lib/plantilla/squad";
import { timeLeft, type Poll } from "@/lib/votaciones/polls";

/**
 * 4.44.0 · «Te toca»: lo que espera tu respuesta, junto y justo debajo del partido. Cada cosa se contesta
 * ahí mismo y, al contestarla, desaparece de la lista (lo ya contestado sale en una línea, `MyStatusLine`).
 */
export type TeTocaItem =
  | { kind: "callup"; m: MatchRow; mine: CallupRow }
  | { kind: "mvp"; m: MatchRow; closesAt: string; voters: number; eligible: number }
  | { kind: "poll"; p: Poll }
  | { kind: "porra"; m: MatchRow; count: number }
  | { kind: "interview"; id: string; questions: number; answered: number }
  | { kind: "zone"; id: string; question: string }
  | { kind: "acta"; m: MatchRow };

const vsRival = (m: MatchRow) => `${m.is_home ? "contra" : "en casa de"} ${m.rival.name}`;
const when = (m: MatchRow) => `${shortDay(m.match_date)}${m.kickoff ? ` · ${hhmm(m.kickoff)}` : ""}`;

function Icon({ children, gold = false }: { children: React.ReactNode; gold?: boolean }) {
  return <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${gold ? "bg-dorado/20 text-[#6b5410]" : "bg-rojo/10 text-rojo"}`}>{children}</span>;
}

function Head({ title, sub }: { title: React.ReactNode; sub: React.ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block font-bold leading-tight">{title}</span>
      <span className="block text-xs text-negro/60">{sub}</span>
    </span>
  );
}

function Item({ it }: { it: TeTocaItem }) {
  switch (it.kind) {
    case "callup":
      return (
        <li className="space-y-2.5 px-4 py-3">
          <div className="flex items-center gap-3">
            <Jersey number={it.mine.number} goalkeeper={lineOf(it.mine.position) === "GK"} size={34} />
            <Link href={`/partidos/${it.m.id}`} prefetch={false} className="min-w-0 flex-1 hover:text-rojo">
              <Head title={`¿Vas ${vsRival(it.m)}?`} sub={<>Estás convocado · {when(it.m)}{it.m.meet_time ? ` · quedamos ${hhmm(it.m.meet_time)}` : ""}</>} />
            </Link>
          </div>
          <ReplyBox compact action={replyCallup.bind(null, it.m.id)} reply={it.mine.reply} note={it.mine.reply_note} />
        </li>
      );
    case "mvp":
      return (
        <li>
          <Link href={`/partidos/${it.m.id}#mvp`} prefetch={false} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-gris/60">
            <Icon gold><Star size={18} className="fill-dorado text-dorado" /></Icon>
            <span className="min-w-0 flex-1"><Head title="¿Quién ha sido el MVP?" sub={`Voto secreto y notas · ${timeLeft(it.closesAt).toLowerCase()} · han votado ${it.voters} de ${it.eligible}`} /></span>
            <span className="btn-primary shrink-0 px-3 py-1.5 text-sm">Votar</span>
          </Link>
        </li>
      );
    case "poll": {
      const p = it.p;
      return (
        <li className="space-y-2.5 px-4 py-3">
          <div className="flex items-center gap-3">
            <Icon><Vote size={18} /></Icon>
            <Link href={`/votaciones#${p.id}`} prefetch={false} className="min-w-0 flex-1 hover:text-rojo">
              <Head title={p.question} sub={<>Votación{p.live ? " en directo" : ""} · {timeLeft(p.closes_at).toLowerCase()}</>} />
            </Link>
            <Link href={`/votaciones#${p.id}`} prefetch={false} aria-label="Ver la votación" className="hit shrink-0 text-negro/40 hover:text-rojo"><ChevronRight size={20} /></Link>
          </div>
          {p.options?.length
            ? <ChoiceButtons compact action={votePollChoice.bind(null, p.id)} options={p.options} mine={p.my_choice ?? null} />
            : <VoteButtons compact action={votePoll.bind(null, p.id)} mine={p.my_vote} />}
        </li>
      );
    }
    case "porra":
      return (
        <li className="px-4 py-3">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
              <Icon><Target size={18} /></Icon>
              <span className="min-w-0 flex-1">
                <Head title={`La porra: ${it.m.is_home ? `Rayo – ${rivalShort(it.m.rival)}` : `${rivalShort(it.m.rival)} – Rayo`}`}
                  sub={`¿Cómo acaba? Se cierra al empezar${it.count ? ` · ${it.count} ya ${it.count === 1 ? "ha jugado" : "han jugado"}` : ""}`} />
              </span>
              <span className="btn-dark shrink-0 px-3 py-1.5 text-sm group-open:hidden">Jugar</span>
            </summary>
            <div className="mt-3"><PorraBox action={savePorra.bind(null, it.m.id)} mine={null} rival={it.m.rival} isHome={it.m.is_home} count={it.count} /></div>
          </details>
        </li>
      );
    case "acta":
      // 4.66.0 · Solo a quien puede editar partidos: el acta pendiente, en un minuto
      return (
        <li>
          <Link href={`/partidos/${it.m.id}/acta-express`} prefetch={false} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-gris/60">
            <Icon><ClipboardCheck size={18} /></Icon>
            <span className="min-w-0 flex-1"><Head title="Acta express del partido" sub={`${vsRival(it.m)} · casi hecha: revisa y guarda para abrir el MVP`} /></span>
            <span className="btn-primary shrink-0 px-3 py-1.5 text-sm">Hacer</span>
          </Link>
        </li>
      );
    case "zone":
      // 5.42.0 · La zona mixta: una pregunta al salir del campo
      return (
        <li>
          <Link href={`/la-voz/zona-mixta/${it.id}`} prefetch={false} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-gris/60">
            <Icon gold><Mic size={18} /></Icon>
            <span className="min-w-0 flex-1"><Head title={it.question} sub="Zona mixta de La Voz · contesta en una frase" /></span>
            <span className="btn-dark shrink-0 px-3 py-1.5 text-sm">Contestar</span>
          </Link>
        </li>
      );
    case "interview":
      return (
        <li>
          <Link href={`/la-voz/entrevista/${it.id}`} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-gris/60">
            <Icon gold><Mic size={18} /></Icon>
            <span className="min-w-0 flex-1">
              <Head title="La Voz del Rayo quiere entrevistarte" sub={`${it.questions} pregunta${it.questions === 1 ? "" : "s"}${it.answered ? ` · llevas ${it.answered}` : ""}`} />
            </span>
            <span className="btn-dark shrink-0 px-3 py-1.5 text-sm">Contestar</span>
          </Link>
        </li>
      );
  }
}

export function TeToca({ items, openPolls }: { items: TeTocaItem[]; openPolls: number }) {
  const unvoted = items.filter((i) => i.kind === "poll").length;
  const morePolls = openPolls - unvoted;
  if (!items.length) {
    return morePolls > 0 ? (
      <Link href="/votaciones" className="mb-6 flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold shadow-sm ring-1 ring-black/5 hover:ring-rojo/40">
        <Vote size={17} className="shrink-0 text-rojo" />
        <span className="flex-1">{morePolls === 1 ? "1 votación abierta" : `${morePolls} votaciones abiertas`} · ya has votado</span>
        <ChevronRight size={18} className="shrink-0 text-rojo" />
      </Link>
    ) : null;
  }
  return (
    <section aria-label="Te toca" className="mb-6 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-1">
        <h2 className="sport flex items-center gap-2 text-xl font-black">Te toca <span className="grid h-6 min-w-6 place-items-center rounded-full bg-rojo px-1.5 text-sm text-white tabular-nums">{items.length}</span></h2>
        <span className="text-xs text-negro/60">Contesta y sale de aquí</span>
      </div>
      <ul className="divide-y divide-black/5">
        {items.map((it) => <Item key={it.kind === "poll" ? it.p.id : `${it.kind}-${"m" in it ? it.m.id : it.kind === "interview" || it.kind === "zone" ? it.id : ""}`} it={it} />)}
      </ul>
      {morePolls > 0 && (
        <Link href="/votaciones" className="flex items-center justify-between gap-2 border-t border-black/5 px-4 py-2.5 text-sm font-bold text-rojo hover:bg-gris/60">
          <span>{morePolls === 1 ? "Otra votación abierta en la que ya has votado" : `${morePolls} votaciones abiertas en las que ya has votado`}</span>
          <ChevronRight size={18} className="shrink-0" />
        </Link>
      )}
    </section>
  );
}

/**
 * Lo ya contestado del próximo partido, en una línea: tu respuesta a la convocatoria y tu porra.
 * Para cambiarlo, la ficha del partido.
 */
export function MyStatusLine({ m, reply, porra }: { m: MatchRow; reply: CallupRow["reply"] | null; porra: { goals_for: number; goals_against: number } | null }) {
  const r = reply && reply !== "pending" ? REPLIES.find((x) => x.key === reply) : null;
  if (!r && !porra) return null;
  const score = porra ? (m.is_home ? `${porra.goals_for}-${porra.goals_against}` : `${porra.goals_against}-${porra.goals_for}`) : null;
  return (
    <Link href={`/partidos/${m.id}`} prefetch={false}
      className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-4 py-2.5 text-sm shadow-sm ring-1 ring-black/5 transition hover:ring-rojo/40">
      {r && <span className="flex items-center gap-1.5"><span aria-hidden>{r.emoji}</span> Has dicho <b>{r.label}</b></span>}
      {score && <span className="flex items-center gap-1.5"><Target size={15} className="text-rojo" /> Tu porra <b className="sport text-base tabular-nums">{score}</b></span>}
      <span className="ml-auto flex items-center gap-0.5 font-bold text-rojo">Cambiar <ChevronRight size={16} /></span>
    </Link>
  );
}
