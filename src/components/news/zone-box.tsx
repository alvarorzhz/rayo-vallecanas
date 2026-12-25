import { QuoteMark } from "@/components/news/article-body";
import type { ZoneQuote } from "@/lib/noticias/mixed-zone";

/** 5.42.0 · La zona mixta dentro de la crónica: lo que han dicho los jugadores, con la pregunta que se les hizo. */
export function ZoneBox({ zone, share, manage }: { zone: ZoneQuote[]; /** El botón de compartir de cada frase (solo en la app). */ share?: (z: ZoneQuote) => React.ReactNode; /** Enlace de la redacción. */ manage?: React.ReactNode }) {
  if (!zone.length) return null;
  return (
    <section id="zona-mixta" aria-labelledby="zona-mixta-titulo" className="zone">
      <h2 id="zona-mixta-titulo" className="news-head text-3xl leading-none">Zona mixta</h2>
      <p className="news-deck mt-1.5 text-[15px] leading-snug text-[#141210]/80">Lo que dicen los nuestros al salir del campo.</p>
      <ul className="mt-3">
        {zone.map((z) => (
          <li key={z.id}>
            {z.photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={z.photo} alt="" loading="lazy" className="zone-face" />
              : z.number != null ? <span aria-hidden className="zone-shirt">{z.number}</span> : <QuoteMark className="mt-1.5 h-7 w-auto text-rojo" />}
            <figure>
              <p className="text-[15px] leading-snug text-[#141210]/80">{z.question}</p>
              <blockquote className="news-head mt-1.5 text-[1.75rem] leading-[0.98] text-balance">«{z.answer}»</blockquote>
              <figcaption className="quote-by"><span>{z.name}</span>{share?.(z)}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {manage}
    </section>
  );
}
