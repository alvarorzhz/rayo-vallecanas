/**
 * 4.58.0 · Los amistosos tienen portada propia, «de pretemporada»: clara (blanco y gris), con borde
 * discontinuo, sin dorado y con un sello «Amistoso», para distinguirlos de un vistazo de la portada
 * negra de los partidos oficiales. La clase .pretemporada (globals.css) pasa a oscuro los textos claros
 * de la portada; el marcador conserva su caja negra.
 */

export const isFriendly = (m: { competition: string }) => m.competition === "friendly";

/** Clases del contenedor de la portada de un amistoso. */
export const FRIENDLY_CARD = "pretemporada";

/** Fondo: las líneas del campo, a lápiz (va dentro de un contenedor relative/overflow-hidden). */
export function FriendlyBackdrop() {
  return (
    <div aria-hidden className="absolute inset-0">
      <svg className="absolute inset-0 h-full w-full opacity-[0.09]" viewBox="0 0 400 240" preserveAspectRatio="none">
        <g fill="none" stroke="#0b0b0b" strokeWidth="2" vectorEffect="non-scaling-stroke">
          <rect x="8" y="8" width="384" height="224" rx="2" />
          <line x1="200" y1="8" x2="200" y2="232" />
          <circle cx="200" cy="120" r="38" />
          <rect x="8" y="70" width="46" height="100" /><rect x="346" y="70" width="46" height="100" />
        </g>
      </svg>
    </div>
  );
}

/** Sello «Amistoso», ligeramente girado, como el de un acta. 5.0.2 · Tinta fija (no text-negro): la portada del
 * amistoso sigue clara en el modo oscuro y text-negro se vuelve claro de noche (el sello no se leía). */
export function FriendlyStamp({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-block -rotate-6 rounded-md border-2 border-[#0b0b0b]/70 px-2 py-0.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#0b0b0b]/80 ${className}`}>
      Amistoso
    </span>
  );
}
