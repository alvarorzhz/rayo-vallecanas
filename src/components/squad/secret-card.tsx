/**
 * 5.14.0 · Hueco del cromo secreto en la ficha: una silueta con «???» hasta que alguien lo consigue.
 * Entonces se destapa el nombre y quién lo tiene, pero nunca cómo se gana (ver lib/plantilla/rayo-negro.ts).
 */
const SHAPE = "polygon(12% 0, 88% 0, 100% 7%, 100% 89%, 50% 100%, 0 89%, 0 7%)";

/** El rayo del cromo, también de fondo en el propio cromo. */
export function Bolt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 100" aria-hidden className={className}>
      <path d="M38 0 L6 56 H27 L18 100 L56 38 H34 Z" fill="currentColor" />
    </svg>
  );
}

export function SecretCard({ mine, isMe, owners }: { mine: boolean; isMe: boolean; owners: string[] }) {
  const found = owners.length > 0;
  const title = found ? "El Rayo Negro" : "???";
  const text = mine
    ? `${isMe ? "Es tuyo" : "Es suyo"} para siempre.${owners.length === 1 ? " No lo tiene nadie más en el Rayo." : ""}`
    : found
      ? `Lo ${owners.length === 1 ? "tiene" : "tienen"} ${new Intl.ListFormat("es").format(owners)}. Cómo se consigue sigue siendo un secreto.`
      : "Cromo secreto. Nadie lo ha conseguido todavía.";
  return (
    <section aria-label="Cromo secreto" className="siempre-claro relative mb-6 flex items-center gap-4 overflow-hidden rounded-3xl bg-negro p-4 text-white shadow-xl ring-1 ring-dorado/40">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(213,175,50,0.22),transparent_45%)]" />
      <div aria-hidden className="relative w-16 shrink-0" style={{ aspectRatio: "0.72" }}>
        <div className={`absolute inset-0 ${found ? "bg-dorado" : "bg-white/30"}`} style={{ clipPath: SHAPE }} />
        <div className="absolute inset-[2px] grid place-items-center bg-[linear-gradient(160deg,#26231a_0%,#080808_60%)]" style={{ clipPath: SHAPE }}>
          {found
            ? <Bolt className="h-12 text-dorado" />
            : (
              <>
                {/* Silueta de un jugador cualquiera */}
                <svg viewBox="0 0 60 70" className="absolute inset-x-[14%] bottom-[14%] text-white/15">
                  <circle cx="30" cy="18" r="14" fill="currentColor" />
                  <path d="M2 70 C2 46 16 38 30 38 S58 46 58 70 Z" fill="currentColor" />
                </svg>
                <span className="sport relative text-xl font-black text-dorado">???</span>
              </>
            )}
        </div>
      </div>
      <div className="relative min-w-0">
        <h2 className="sport text-2xl font-black leading-none text-dorado">{title}</h2>
        <p className="mt-1.5 text-sm text-white/75">{text}</p>
      </div>
    </section>
  );
}
