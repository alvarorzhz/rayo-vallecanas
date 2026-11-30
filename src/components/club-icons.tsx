/**
 * 4.40.0 · Iconos propios del Rayo para el menú (barra de abajo, menú del ordenador y tutorial).
 * Mismo trazo que los de lucide (24×24, 2 px) para que convivan, pero dibujados para el club:
 * escudo con rayo, calendario con balón, la camiseta con la franja, boleto con rayo, monedas y la pizarra.
 * El detalle de cada uno (rayo, balón, franja…) se pinta con `--a`: dorado en la pestaña activa.
 */
type Props = { size?: number; className?: string };

const ACC = { color: "var(--a, currentColor)" } as const;

function Svg({ size = 24, className, children }: Props & { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

/** Inicio: el escudo con el rayo. */
export function CrestIcon(p: Props) {
  return (
    <Svg {...p}>
      <path d="M12 2.6l7.6 2.8v6.1c0 4.7-3.2 8.4-7.6 10-4.4-1.6-7.6-5.3-7.6-10V5.4z" />
      <path d="M13.2 6.6l-3.6 6h2.9l-1.3 4.9 4-6.5h-2.9z" fill="currentColor" strokeWidth={1.2} style={ACC} />
    </Svg>
  );
}

/** Partidos: calendario con un balón. */
export function MatchdayIcon(p: Props) {
  return (
    <Svg {...p}>
      <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
      <path d="M8 2.5v4M16 2.5v4M3 9h18" />
      <g style={ACC}>
        <circle cx="12" cy="15" r="3.6" stroke="currentColor" strokeWidth={1.8} />
        <path d="M12 13.4l1.4 1-.5 1.6h-1.8l-.5-1.6z" fill="currentColor" stroke="currentColor" strokeWidth={1} />
      </g>
    </Svg>
  );
}

/** Plantilla: la camiseta con la franja del club. */
export function KitIcon(p: Props) {
  return (
    <Svg {...p}>
      <path d="M8.5 3L3.5 5.8l1.8 4.1 2.2-1V21h9V8.9l2.2 1 1.8-4.1L15.5 3c-.6 1.5-1.9 2.4-3.5 2.4S9.1 4.5 8.5 3z" />
      <path d="M7.5 18.5L16.5 9.5v3.2L10.7 18.5z" fill="currentColor" stroke="none" style={ACC} />
    </Svg>
  );
}

/** Sorteos: boleto troquelado con el rayo. */
export function TicketIcon(p: Props) {
  return (
    <Svg {...p}>
      <path d="M3 7.5a2 2 0 012-2h14a2 2 0 012 2v2a2.5 2.5 0 000 5v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2.5 2.5 0 000-5z" />
      <path d="M15 5.5v13" strokeDasharray="1.6 2.2" />
      <path d="M9.8 8.2l-2.4 4.2h2l-.9 3.4 2.8-4.5h-2z" fill="currentColor" strokeWidth={1} style={ACC} />
    </Svg>
  );
}

/** Finanzas: la torre de monedas. */
export function CoinsIcon(p: Props) {
  return (
    <Svg {...p}>
      <ellipse cx="12" cy="6" rx="7" ry="2.6" style={ACC} stroke="currentColor" />
      <path d="M5 6v4.3c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" />
      <path d="M5 10.3v4.3c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4.3" />
      <path d="M5 14.6v3.6C5 19.6 8.1 21 12 21s7-1.4 7-2.8v-3.6" />
    </Svg>
  );
}

/** Gestión: la pizarra táctica del despacho. */
export function BoardIcon(p: Props) {
  return (
    <Svg {...p}>
      <rect x="2.8" y="3.5" width="18.4" height="13" rx="2" />
      <path d="M12 16.5v4.5M8 21h8" />
      <path d="M6.3 7.3l2.4 2.4M8.7 7.3l-2.4 2.4" strokeWidth={1.7} />
      <circle cx="16.8" cy="12" r="1.7" strokeWidth={1.7} />
      <path d="M9.5 11.5c2 2.2 3.8 2 5.2 1" strokeWidth={1.5} strokeDasharray="1.4 1.9" style={ACC} />
    </Svg>
  );
}
