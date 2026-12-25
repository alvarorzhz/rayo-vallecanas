import Link from "next/link";
import { Crest } from "@/components/matches/crest";
import { QuoteMark } from "@/components/news/article-body";
import { MiniFace } from "@/components/news/mini-face";
import type { StandingRow } from "@/lib/liga/league-parse";
import { aroundUs } from "@/lib/noticias/news-front";
import { fixtureTitle, frontNumber, pressColumn, type FrontNumber } from "@/lib/noticias/news-layout";
import type { Fixture, MatchSheet } from "@/lib/noticias/news-queries";
import { hhmm, longDay } from "@/lib/partidos/matches";
import { fmtScore } from "@/lib/mvp/ratings";

/** 5.41.0 · Los recuadros de La Voz que comparten la portada y las crónicas (en la app y en la web). */

export type FrontLeague = { rows: StandingRow[]; us: string };

/** La clasificación de un vistazo: el Rayo y los que tiene alrededor. */
export function LeagueBox({ league, href, title = "Así va la liga", note }: { league: FrontLeague; href: string; title?: string; note?: string | null }) {
  const rows = aroundUs(league.rows, league.us, 5);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="asi-va-la-liga">
      <h2 id="asi-va-la-liga" className="news-head text-3xl leading-none">{title}</h2>
      {note && <p className="news-deck mt-1.5 text-[15px] leading-snug text-[#141210]/80">{note}</p>}
      <table className="news-table mt-2">
        <thead><tr className="text-left text-xs text-[#141210]/70"><th scope="col"><span className="sr-only">Puesto</span></th><th scope="col">Equipo</th><th scope="col" className="text-right"><abbr title="Partidos jugados" className="no-underline">PJ</abbr></th><th scope="col" className="text-right">Puntos</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.teamId} className={r.teamId === league.us ? "us" : ""}>
              <td className="news-head w-8 text-right text-lg leading-none">{r.pos}</td>
              <td className="max-w-0 w-full truncate">{r.name}</td>
              <td className="text-right">{r.played}</td>
              <td className="news-head text-right text-lg leading-none">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link href={href} prefetch={false} className="mt-2 inline-block py-1 text-sm font-bold text-rojo hover:underline">Ver la clasificación entera</Link>
    </section>
  );
}

/** «2 puntos nos separan del Charros FC…», para acompañar la tabla de la crónica. */
export const gapNote = (league: FrontLeague) => {
  const n = frontNumber([], league);
  return n ? `${n.big} ${n.text}.` : null;
};

/** El próximo partido, en negro. */
export function FixtureBox({ f }: { f: Fixture }) {
  const time = hhmm(f.kickoff);
  const inside = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-dorado">Próximo partido{f.round ? `, ${f.round.toLowerCase()}` : ""}</span>
        <span className="news-head mt-1.5 block text-[1.9rem] leading-[0.95] text-balance">{fixtureTitle(f.rival.name, f.row)}</span>
        <span className="mt-2 block text-[15px] leading-snug text-white/85"><span className="inline-block first-letter:uppercase">{longDay(f.date)}</span>{time ? ` a las ${time}` : ""}, {f.home ? "en casa" : "fuera"}.{time ? "" : " Hora por confirmar."}</span>
      </span>
      <Crest rival={f.rival} size={64} />
    </>
  );
  const cls = "flex h-full items-center gap-4 bg-negro px-[var(--paper-x)] py-6 text-white sm:px-6";
  return f.href ? <Link href={f.href} prefetch={false} className={`${cls} group hover:bg-[#1a1a1a]`}>{inside}</Link> : <div className={cls}>{inside}</div>;
}

/** El número de la portada: una cifra enorme y lo que significa. */
export function NumberBox({ n }: { n: FrontNumber }) {
  return (
    <section aria-label="El número" className="flex h-full flex-col justify-center bg-white px-[var(--paper-x)] py-7 sm:px-6">
      <p className="flex flex-wrap items-center gap-4">
        <span className={`news-head shrink-0 leading-[0.76] tracking-[-0.03em] text-rojo ${n.big.length > 3 ? "text-[6rem]" : "text-[8rem]"}`}>{n.big}</span>
        <span className="news-head min-w-[8rem] flex-1 text-[1.65rem] leading-[0.95] text-balance">{n.text}</span>
      </p>
      {n.bars && <span aria-hidden className="mt-5 flex gap-1">{n.bars.map((on, i) => <i key={i} className={`h-3.5 flex-1 ${on ? "bg-rojo" : "bg-[#c9c6be]"}`} />)}</span>}
      {n.note && <p className="news-deck mt-2.5 text-[15px] text-[#141210]/80">{n.note}</p>}
    </section>
  );
}

/** La frase de la portada, sobre rojo. */
export function QuoteBox({ text, by, label, href }: { text: string; by: string | null; label: string; href: string }) {
  return (
    <Link href={href} className="front-quote group">
      <QuoteMark className="mb-4 h-11 w-auto text-[#080808]" />
      <span className={`news-head block leading-[0.92] text-balance group-hover:underline group-hover:decoration-4 group-hover:underline-offset-4 ${text.length <= 60 ? "text-[3.1rem]" : text.length <= 95 ? "text-[2.4rem]" : "text-[1.9rem]"}`}>{text}</span>
      <span className="mt-4 block border-t-[3px] border-white pt-2.5">
        {by && <span className="news-head block text-2xl leading-none">{by}</span>}
        <span className={`block text-[15px] font-bold ${by ? "mt-1" : ""}`}>{label}</span>
      </span>
    </Link>
  );
}

/** El principio de la columna de Don Rayo, en la portada. */
export function PressBox({ sentences, href }: { sentences: string[]; href: string }) {
  const c = pressColumn(sentences, 2);
  return (
    <section aria-label="La columna de Don Rayo" className="press-col h-full px-[var(--paper-x)] py-6 sm:px-6">
      <div className="press-col-head"><MiniFace /><div><p>La columna de Don Rayo</p><h2>{c.title}</h2></div></div>
      <p className="news-body mt-3 text-base leading-normal">{c.text}</p>
      <Link href={href} className="press-col-btn mt-4">Seguir leyendo o escucharlo</Link>
    </section>
  );
}

/** Los tres mejores del partido con su nota (solo dentro de la app, con la votación cerrada). */
export type TopPlayer = { id: string; name: string; avg: number; rank: number; mvp: boolean };
const PLACE = ["", "Primero", "Segundo", "Tercero"];
export function Podium({ top }: { top: TopPlayer[] }) {
  if (!top.length) return null;
  const three = top.slice(0, 3);
  const order = three.length === 3 ? [three[1], three[0], three[2]] : three;
  const tail = top.slice(3);
  const mvp = top.find((p) => p.mvp);
  return (
    <section aria-labelledby="los-mejores" className="mt-9">
      <h2 id="los-mejores" className="news-head text-3xl leading-none">{top.length === 1 ? "El mejor" : top.length === 2 ? "Los dos mejores" : "Los tres mejores"}</h2>
      <p className="news-deck mt-1.5 text-[15px] text-[#141210]/80">La nota la pone el equipo.{mvp ? ` ${mvp.name}, MVP del partido.` : ""}</p>
      <ol className="mt-4 flex items-end gap-1.5">
        {order.map((p) => (
          <li key={p.id} className="min-w-0 flex-1 text-center" style={{ order: order.indexOf(p) }}>
            <span className="news-head block truncate text-2xl leading-none">{p.name}</span>
            <span className={`mt-2 flex flex-col items-center justify-center ${p.rank === 1 ? "h-32 bg-dorado text-[#080808]" : p.rank === 2 ? "h-[5.75rem] bg-negro text-white" : "h-[4.75rem] bg-negro text-white"}`}>
              <span className="news-head text-[2.9rem] leading-none tabular-nums">{fmtScore(p.avg, 1)}</span>
              <span className="text-sm font-bold">{p.mvp ? "MVP" : PLACE[p.rank] ?? ""}</span>
            </span>
          </li>
        ))}
      </ol>
      {tail.length > 0 && <p className="news-meta mt-2">Con la misma nota que el tercero: {tail.map((p) => p.name).join(", ")}.</p>}
    </section>
  );
}

/** El resultado, en una franja roja pegada a la foto de la crónica. */
export function ScoreStrip({ sheet }: { sheet: MatchSheet }) {
  const { m, facts: f } = sheet;
  if (!f.played) return null;
  const goals = f.scorers.map((s) => (s.goals > 1 ? `${s.name} (${s.goals})` : s.name)).join(", ");
  const team = (us: boolean, right: boolean) => (
    <span className={`flex min-w-0 items-center gap-2.5 ${right ? "flex-row-reverse text-right" : ""}`}>
      <span className="shrink-0">{us ? <Crest us size={46} /> : <Crest rival={m.rival} size={46} />}</span>
      <span className="min-w-0">
        <span className="news-head block text-xl leading-none [overflow-wrap:anywhere]">{us ? "Rayo" : m.rival.name}</span>
        {us && goals && <span className="mt-1 block text-[13px] font-bold leading-tight">{goals}</span>}
      </span>
    </span>
  );
  return (
    <div className="rojo-fijo -mx-[var(--paper-x)] grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-rojo px-[var(--paper-x)] py-3 text-white sm:mx-0 sm:px-5">
      {team(m.is_home, false)}
      <span className="news-head whitespace-nowrap text-[3.4rem] leading-[0.85] tabular-nums">{m.is_home ? `${f.goalsFor}-${f.goalsAgainst}` : `${f.goalsAgainst}-${f.goalsFor}`}</span>
      {team(!m.is_home, true)}
    </div>
  );
}
