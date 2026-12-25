import { inline } from "@/lib/noticias/news";
import { layoutBody, shirtOf, who, type QuoteBlock, type Speaker, type Speakers } from "@/lib/noticias/news-layout";

function Inline({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => (x.bold ? <strong key={i}>{x.text}</strong> : <span key={i}>{x.text}</span>))}</>;
}

/** El botón de compartir de cada cita (solo dentro de la app). */
type QuoteShare = (n: number) => React.ReactNode;

/**
 * El texto de la noticia con su formato (párrafos, ladillos, citas, preguntas y fotos).
 * 5.41.0 · Las citas dicen de quién son y cambian de forma según lo que las rodea (lib/noticias/news-layout.ts).
 */
export function ArticleBody({ body, drop = true, speakers, share, title }: { body: string; drop?: boolean; speakers?: Speakers; share?: QuoteShare; /** Título de las claves. */ title?: string }) {
  const speaker = (by?: string) => (by ? speakers?.[who(by)] : undefined);
  return (
    <div className={`article-text news-body ${drop ? "drop" : ""}`}>
      {layoutBody(body).map((b, i) => {
        switch (b.t) {
          case "h": return <h2 key={i}><Inline text={b.text} /></h2>;
          case "keys": return <Keys key={i} items={b.items} title={title} />;
          case "big":
            return (
              <figure key={i} className="quote-big">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.url} alt={b.caption || "Foto de la noticia"} loading="lazy" />
                <figcaption>
                  <QuoteMark className="h-9 w-auto text-rojo" />
                  <blockquote className={b.quote.text.length > 90 ? "long" : undefined}><Inline text={b.quote.text} /></blockquote>
                  {(b.quote.by || share) && <p className="quote-by"><span>{b.quote.by}</span>{share?.(b.quote.n)}</p>}
                </figcaption>
              </figure>
            );
          case "duel":
            return (
              <div key={i} className="quote-duel">
                {[b.a, b.b].map((q) => <DuelSide key={q.n} q={q} s={speaker(q.by)} share={share} />)}
              </div>
            );
          case "quote": return <PlainQuote key={i} q={b} s={speaker(b.by)} share={share} />;
          case "q": return <p key={i} className="qa-q"><Inline text={b.text} /></p>;
          case "a": return <p key={i} className="qa-a"><Inline text={b.text} /></p>;
          case "img":
            return (
              <figure key={i}>
                <div className="news-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.url} alt={b.text || "Foto de la noticia"} loading="lazy" className="block h-auto w-full" />
                </div>
                {b.text && <figcaption className="news-caption mt-1.5">{b.text}</figcaption>}
              </figure>
            );
          default: return <p key={i}><Inline text={b.text} /></p>;
        }
      })}
    </div>
  );
}

export const KeyBolt = ({ className = "" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 60 100" className={className} fill="currentColor"><path d="M42 0 4 56h22L14 100 58 38H34z" /></svg>
);

/** Las comillas de La Voz: dos trazos inclinados, como los del escudo del rayo de la cabecera. */
export const QuoteMark = ({ className = "" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 96 56" className={className} fill="currentColor" stroke="currentColor" strokeWidth="4" strokeLinejoin="round"><path d="M18 3h24l-8 50H3zM68 3h25l-9 50H53z" /></svg>
);

function Keys({ items, title = "El partido en 20 segundos" }: { items: { title: string; detail: string }[]; title?: string }) {
  return (
    <section aria-labelledby="claves" className="news-keys">
      <h2 id="claves">{title}</h2>
      <ul>
        {items.map((k) => (
          <li key={k.title}>
            <KeyBolt className="mt-0.5 h-6 w-auto text-rojo" />
            <div><h3>{k.title}</h3>{k.detail && <p>{k.detail}</p>}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Quien habla: su foto o, si no hay, su dorsal en grande. */
function PlainQuote({ q, s, share }: { q: QuoteBlock; s?: Speaker; share?: QuoteShare }) {
  const number = (q.by && shirtOf(q.by)) ?? s?.number ?? null;
  const side = s?.photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={s.photo} alt="" loading="lazy" className="quote-face" />
    : q.by && number != null ? <span aria-hidden className="quote-shirt">{number}</span> : null;
  return (
    <figure className={`quote-line ${side ? "" : "solo"}`}>
      {side}
      <div>
        {!side && <QuoteMark className="mb-3 h-7 w-auto text-rojo" />}
        <blockquote>{side ? <>«<Inline text={q.text} />»</> : <Inline text={q.text} />}</blockquote>
        {(q.by || share) && <figcaption className="quote-by"><span>{q.by}</span>{share?.(q.n)}</figcaption>}
      </div>
    </figure>
  );
}

function DuelSide({ q, s, share }: { q: QuoteBlock; s?: Speaker; share?: QuoteShare }) {
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {s?.photo && <img src={s.photo} alt="" loading="lazy" className="quote-face" />}
      <blockquote>«<Inline text={q.text} />»</blockquote>
      <figcaption className="quote-by"><span>{q.by}</span>{share?.(q.n)}</figcaption>
    </figure>
  );
}
