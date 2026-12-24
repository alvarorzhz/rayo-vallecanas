import Link from "next/link";
import { NEWS_NAME } from "@/lib/noticias/news";
import { madridFormat } from "@/lib/comun/dates";

const dayFmt = madridFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortFmt = madridFormat({ day: "numeric", month: "short" });

/** Texto del sello de la edición: «Recién salido» si hay pieza de las últimas 48 h; si no, la fecha de la última. */
export function editionStamp(lastPublished: string | null | undefined, now = Date.now()): string | null {
  if (!lastPublished) return null;
  const at = new Date(lastPublished);
  if (now - at.getTime() < 48 * 3_600_000) return "¡Recién salido!";
  return `Edición del ${shortFmt.format(at).replace(".", "")}`;
}

/** El nombre del periódico con su rayo (en rojo y blanco: el color lo pone la cabecera). */
export function MastheadTitle({ lit = false }: { lit?: boolean }) {
  return (
    <span className="masthead-title">
      La Voz
      <svg aria-hidden viewBox="0 0 60 100" className={`bolt${lit ? " bolt-on" : ""}`}><path d="M42 0 4 56h22L14 100 58 38H34z" /></svg>
      del Rayo
    </span>
  );
}

/**
 * La cabecera del periódico: el nombre sobre rojo, de lado a lado, y debajo la fecha y el número. Con `stamp`, el sello
 * de la edición y el rayo que se enciende. 5.25.0 · Va pegada arriba del todo del papel (`paper` sin relleno por arriba).
 */
export function Masthead({ count, size = "lg", href, stamp }: { count?: number; size?: "lg" | "sm"; href?: string; stamp?: string | null }) {
  const title = <MastheadTitle lit={stamp !== undefined} />;
  return (
    <div>
      <header className={`masthead press-in ${size}`}>
        {href ? <Link href={href} aria-label={NEWS_NAME} className="block hover:opacity-90">{title}</Link> : <h1>{title}</h1>}
      </header>
      <div className="masthead-date news-meta flex items-center justify-between gap-3 py-1.5">
        <span className="first-letter:uppercase">{dayFmt.format(new Date())}</span>
        {stamp ? <span className="news-stamp">{stamp}</span> : <span className="shrink-0">{count ? `Nº ${count}` : "Salamanca"}</span>}
      </div>
    </div>
  );
}
