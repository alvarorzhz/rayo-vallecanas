"use client";
import { usePlayOnce } from "./play";

/**
 * 4.50.0 · Inicio, el día que se cumplen años desde que llegó al club («En el club desde» de su ficha):
 * una bufanda rojinegra que se despliega (la primera vez que lo ve ese día) y los años que lleva.
 */
export function ClubAnniversary({ years, since, firstName, playKey }: { years: number; since: string; firstName: string; playKey: string }) {
  const play = usePlayOnce(playKey);
  return (
    <section className="card mb-6 overflow-hidden text-center" aria-label="Aniversario en el club">
      <div className={`scarf ${play ? "is-playing" : ""}`} aria-hidden>
        <b>RAYO VALLECAÑAS</b>
      </div>
      <p className="sport mt-3 text-2xl font-black leading-tight">
        {years === 1 ? "¡Un año" : `¡${years} años`} en el Rayo, {firstName}!
      </p>
      <p className="text-sm text-negro/65">En el club desde el {since}. Gracias por seguir aquí.</p>
    </section>
  );
}
