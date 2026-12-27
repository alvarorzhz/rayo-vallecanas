import Link from "next/link";
import { StoryArt } from "@/components/news/story";
import { ShareImageButton } from "@/components/matches/share-image";
import { gradeText } from "@/lib/temporada/balance";
import { decreeOf, listOf, nextTitle, ofLeague, pointsText, specialDeck, specialTitle, type SaidQuote, type Tally } from "@/lib/noticias/special";
import type { SpecialData, SpecialRef } from "@/lib/noticias/special-server";

const specialHref = (x: Pick<SpecialRef, "competition">) => `/la-voz/especial/${x.competition}`;

/** 5.46.0 · En la portada de La Voz, por encima de todo, las tres semanas siguientes al final de la liga. */
export function SpecialBanner({ s }: { s: SpecialRef }) {
  return (
    <Link href={specialHref(s)} className="group -mx-[var(--paper-x)] flex items-center gap-4 bg-dorado px-[var(--paper-x)] py-5 text-[#080808] sm:mx-0 sm:mt-5 sm:px-6">
      <span className="min-w-0 flex-1">
        <span className="news-tag bg-negro text-dorado">Número especial</span>
        <span className="news-head mt-2 block text-[2.6rem] uppercase leading-[0.9] text-balance group-hover:underline group-hover:decoration-4 group-hover:underline-offset-4 sm:text-6xl">{specialTitle(s.league)}</span>
        <span className="mt-2 block text-[15px] font-semibold leading-snug">Los partidos, los goles, lo que se dijo y la nota de Don Rayo.</span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/escudo.png" alt="" width={84} height={100} className="w-16 shrink-0 drop-shadow-lg sm:w-24" />
    </Link>
  );
}

/** Los de ligas anteriores, al final de la portada. */
export function PastSpecials({ list }: { list: SpecialRef[] }) {
  if (!list.length) return null;
  return (
    <section aria-labelledby="especiales" className="news-rule mt-7 pt-3">
      <h2 id="especiales" className="news-head text-3xl leading-none">Números especiales</h2>
      <ul className="mt-1.5 flex flex-wrap gap-x-6">
        {list.map((s) => <li key={s.competition}><Link href={specialHref(s)} className="inline-block py-2 text-[15px] font-bold text-rojo hover:underline">{s.league} {s.season}</Link></li>)}
      </ul>
    </section>
  );
}

const FULL = "-mx-[var(--paper-x)] px-[var(--paper-x)] py-8 sm:mx-0 sm:px-8";
const H = ({ id, children }: { id: string; children: React.ReactNode }) => <h2 id={id} className="news-head text-[2.1rem] leading-none sm:text-[2.6rem]">{children}</h2>;

export function SpecialView({ d }: { d: SpecialData }) {
  const { ref, team, hero, loved, steps, scorers, mvps, quotes, grade } = d;
  return (
    <article className="mx-auto max-w-3xl sm:mt-6">
      <header className="lead -mx-[var(--paper-x)] sm:mx-0">
        <div className="press-in-2 grid">
          {hero ? <StoryArt a={hero} tall bare /> : (
            <div className="va va-rayos relative flex aspect-[4/3] items-center justify-center overflow-hidden sm:aspect-[16/9]">
              <div aria-hidden className="va-bg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/escudo.png" alt="" width={84} height={100} className="relative w-28 drop-shadow-lg" />
            </div>
          )}
        </div>
        <div className="lead-text press-in-3">
          <p><span className="news-tag bg-dorado text-[#080808]">Número especial</span></p>
          <h1 className="news-head lead-title s mt-2">{specialTitle(ref.league)}</h1>
          <p className="news-deck mt-2.5 text-[17px] leading-snug text-white/90 sm:text-xl">{specialDeck(team)}</p>
        </div>
      </header>

      <section aria-label="Los puntos" className={`${FULL} flex items-center gap-4 bg-white`}>
        <span className="news-head shrink-0 text-[8rem] leading-[0.76] tabular-nums text-rojo">{d.points}</span>
        <span className="news-head text-[1.65rem] leading-[0.95] sm:text-4xl">{pointsText(d.points, d.row)}</span>
      </section>

      <section aria-labelledby="partidos" className={FULL}>
        <H id="partidos">Partido a partido</H>
        <p className="news-deck mt-1.5 text-[15px] leading-snug text-[#141210]/80">Arriba lo ganado, abajo lo perdido, con nuestros goles delante. Toca uno para leer su crónica.</p>
        <Steps steps={steps} />
      </section>

      {loved && (
        <Link href={`/la-voz/${loved.id}`} className="group -mx-[var(--paper-x)] block bg-negro text-white sm:mx-0">
          <StoryArt a={loved} tall bare />
          <span className="block px-[var(--paper-x)] pb-5 pt-4 sm:px-8">
            <span className="block text-sm font-bold text-dorado">La crónica más celebrada {ofLeague(ref.league)}</span>
            <span className="news-head mt-1 block text-[2.1rem] leading-[0.95] text-balance group-hover:underline group-hover:decoration-dorado group-hover:decoration-4 group-hover:underline-offset-4 sm:text-5xl">{loved.title}</span>
          </span>
        </Link>
      )}

      {scorers.top.length + scorers.rest.length > 0 && (
        <section aria-labelledby="goles" className={FULL}>
          <H id="goles">Los goles</H>
          {scorers.top.length > 0 && (
            <ol className="mt-3">
              {scorers.top.map((x) => (
                <li key={x.name} className="grid grid-cols-[6.5rem_1fr_1.75rem] items-center gap-2.5 py-1.5 sm:grid-cols-[10rem_1fr_2.5rem]">
                  <span className="news-head truncate text-xl leading-tight">{x.name}</span>
                  <span aria-hidden className="h-6 bg-rojo" style={{ width: `${(x.n / scorers.top[0].n) * 100}%` }} />
                  <span className="news-head text-right text-2xl leading-none tabular-nums">{x.n}</span>
                </li>
              ))}
            </ol>
          )}
          <Rest list={scorers.rest} lead={scorers.top.length ? "También marcaron" : "Marcaron"} />
        </section>
      )}

      {quotes.length > 0 && (
        <section aria-labelledby="dicho" className={`${FULL} rojo-fijo bg-rojo text-white`}>
          <H id="dicho">Lo que se dijo</H>
          <ul className="mt-3.5">{quotes.map((q) => <li key={q.name} className="border-t border-white/35"><Quote q={q} /></li>)}</ul>
        </section>
      )}

      {mvps.top.length + mvps.rest.length > 0 && (
        <section aria-labelledby="votados" className={FULL}>
          <H id="votados">Los más votados</H>
          <p className="news-deck mt-1.5 text-[15px] text-[#141210]/80">Las veces que el equipo los eligió MVP del partido.</p>
          <Podium top={mvps.top} />
          <Rest list={mvps.rest} lead={mvps.top.length ? "También lo fueron" : "Lo fueron"} />
        </section>
      )}

      {grade && (
        <section aria-label="La nota de Don Rayo" className={`${FULL} bg-dorado text-[#080808]`}>
          <div className="flex items-center gap-4">
            <span className="news-head shrink-0 text-[6.5rem] leading-[0.78] tabular-nums">{gradeText(grade.final)}</span>
            <span>
              <span className="block text-sm font-bold">{ref.out ? "Don Rayo pone nota" : "La nota de Don Rayo, de momento"}</span>
              <span className="news-head mt-0.5 block text-[1.75rem] leading-[0.95] sm:text-4xl">{decreeOf(grade.verdict)}</span>
            </span>
          </div>
          <p className="news-body mt-4 text-[17px] leading-relaxed">{grade.text ?? `La cuenta sale a ${gradeText(grade.average)}. El resto lo pone el presidente, que para eso lo es.`}</p>
          {ref.front && <Link href="/partidos/balance" className="mt-2 inline-block py-2 text-[15px] font-bold underline underline-offset-4">Escúchalo y mira el boletín</Link>}
        </section>
      )}

      <section aria-labelledby="siguiente" className={`${FULL} bg-negro text-white`}>
        <H id="siguiente">{nextTitle(ref.league)}</H>
        <p className="mt-1.5 text-[15px] text-white/85">Guárdate este número o mándalo al grupo.</p>
        <div className="mt-4 [&_button]:!bg-white [&_button]:!text-negro">
          <ShareImageButton url={`/api/noticias/especial/${ref.competition}`} name={`la-voz-especial-${ref.league.toLowerCase()}`} title="Número especial de La Voz" label="Compartir como imagen" className="btn-ghost !px-4 !py-2.5 text-sm" />
        </div>
      </section>
    </article>
  );
}

const TONE = { W: "self-start bg-dorado text-[#080808]", D: "self-center bg-[#6f6c66] text-white", L: "self-end bg-negro text-white" } as const;
const WORD = { W: "ganado", D: "empatado", L: "perdido" } as const;
function Steps({ steps }: { steps: SpecialData["steps"] }) {
  // Con más de 11 partidos, en dos filas: así el dedo acierta
  const cols = steps.length > 11 ? Math.ceil(steps.length / 2) : steps.length;
  return (
    <ol className="mt-4 grid gap-x-1 gap-y-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {steps.map((x) => (
        <li key={x.id}>
          <Link href={x.href} aria-label={`${x.label}, ${x.rival}: ${WORD[x.outcome]} ${x.score}. ${x.report ? "Leer la crónica" : "Ver el partido"}`} className="group block text-center">
            <span className="flex h-[6.5rem]"><span className={`news-head w-full whitespace-nowrap py-3 text-[clamp(0.8rem,3.9vw,1.15rem)] leading-tight tabular-nums group-hover:brightness-110 ${TONE[x.outcome]}`}>{x.score}</span></span>
            <span className="news-meta mt-1 block">{x.label}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Quote({ q }: { q: SaidQuote }) {
  return (
    <Link href={q.href} className="group grid grid-cols-[4.5rem_1fr] items-center gap-3.5 py-3.5">
      {q.photo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={q.photo} alt="" loading="lazy" className="h-[4.5rem] w-[4.5rem] rounded-full object-cover object-top" />
        : q.number != null ? <span aria-hidden className="news-head text-center text-[4.5rem] leading-[0.8]">{q.number}</span>
          // eslint-disable-next-line @next/next/no-img-element
          : <img src="/escudo.png" alt="" className="mx-auto w-12" />}
      <span className="min-w-0">
        <span className="news-head block text-[1.6rem] leading-[0.98] text-balance group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">«{q.text}»</span>
        <span className="mt-1.5 block text-sm font-bold">{q.name}{q.round ? `, ${q.round.toLowerCase()}` : ""}</span>
      </span>
    </Link>
  );
}

function Podium({ top }: { top: Tally[] }) {
  if (!top.length) return null;
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
  return (
    <ol className="mt-4 flex items-end gap-1.5 text-center">
      {order.map((x) => (
        <li key={x.name} className="min-w-0 max-w-[14rem] flex-1">
          <span className="news-head block truncate text-2xl leading-tight">{x.name}</span>
          <span className={`mt-1.5 flex flex-col items-center justify-center ${x.n === top[0].n ? "bg-dorado text-[#080808]" : "bg-negro text-white"}`} style={{ height: `${4.5 + 3.5 * (x.n / top[0].n)}rem` }}>
            <span className="news-head text-[2.9rem] leading-none tabular-nums">{x.n}</span>
            <span className="text-[13px] font-bold">MVP</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** «También marcaron Iván (2), Castro y Javi.» */
function Rest({ list, lead }: { list: Tally[]; lead: string }) {
  if (!list.length) return null;
  const one = list.length === 1;
  return <p className="news-meta mt-3 !text-[14px] leading-snug">{one ? lead.replace("marcaron", "marcó").replace("Marcaron", "Marcó").replace("lo fueron", "lo fue").replace("Lo fueron", "Lo fue") : lead} {listOf(list.map((x) => (x.n > 1 ? `${x.name} (${x.n})` : x.name)))}.</p>;
}
