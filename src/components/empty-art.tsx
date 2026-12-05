/**
 * 4.54.0 · Dibujos de las pantallas vacías: cada pantalla sin datos tiene el suyo (banquillo, portería, hucha…).
 * SVG en línea de 80×56, trazo negro de 2 px como los iconos del club, detalles en rojo y dorado.
 * Solo se mueve una pieza pequeña de cada dibujo (transform, sin repintar), y nada con «reducir movimiento».
 * Estilos .ea-* en globals.css.
 */
export type EmptyArtKind =
  | "ball"
  | "bench"
  | "goal"
  | "calendar"
  | "piggy"
  | "ticket"
  | "flag"
  | "trophy"
  | "megaphone"
  | "ballot"
  | "notebook"
  | "billboard"
  | "shirt"
  | "whistle"
  | "shield";

const N = "#080808";
const R = "#D20D17";
const G = "#D5AF32";

function Ground() {
  return <path d="M8 51h64" stroke={N} strokeOpacity={0.14} strokeWidth={2} strokeLinecap="round" />;
}

function BallMini({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" stroke={N} strokeWidth={1.6} />
      <path d={`M${x} ${y - r * 0.45}l${r * 0.43} ${r * 0.31}-${r * 0.16} ${r * 0.5}h-${r * 0.54}l-${r * 0.16}-${r * 0.5}z`} fill={N} />
    </g>
  );
}

const ART: Record<EmptyArtKind, React.ReactNode> = {
  ball: (
    <>
      <Ground />
      <g className="ea-bounce">
        <BallMini x={40} y={34} r={11} />
      </g>
      <ellipse className="ea-shadow" cx={40} cy={51} rx={10} ry={1.6} fill={N} />
    </>
  ),
  /* Banquillo vacío: el banco y la toalla del club colgada */
  bench: (
    <>
      <Ground />
      <path d="M14 22h52M14 36h52" stroke={N} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M18 22v29M62 22v29M22 36v15M58 36v15" stroke={N} strokeWidth={2} strokeLinecap="round" />
      <path d="M12 16q28-5 56 0v6H12z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <g className="ea-sway" style={{ transformOrigin: "47px 36px" }}>
        <path d="M43 36h9v11l-4.5-2-4.5 2z" fill={R} stroke={N} strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M43 39.5h9" stroke={G} strokeWidth={1.4} />
      </g>
      <rect x={26} y={44} width={5} height={7} rx={1.2} fill={G} stroke={N} strokeWidth={1.4} />
    </>
  ),
  /* Sin goles… de momento: la portería con su red y el balón quieto */
  goal: (
    <>
      <Ground />
      <path d="M22 51V14h44v37" fill="none" stroke={N} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M28 14v37M34 14v37M40 14v37M46 14v37M52 14v37M58 14v37M22 21h44M22 28h44M22 35h44M22 42h44" stroke={N} strokeOpacity={0.16} strokeWidth={1} />
      <g className="ea-nudge">
        <BallMini x={14} y={46} r={5} />
      </g>
    </>
  ),
  /* Sin partidos a la vista: la hoja del calendario con un balón en un día */
  calendar: (
    <g className="ea-float">
      <rect x={20} y={10} width={40} height={40} rx={5} fill="#fff" stroke={N} strokeWidth={2} />
      <path d="M20 15a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5v6H20z" fill={R} stroke={N} strokeWidth={2} />
      <path d="M30 6v8M50 6v8" stroke={N} strokeWidth={2.4} strokeLinecap="round" />
      {[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => (c === 2 && r === 1 ? null : <circle key={`${c}${r}`} cx={28 + c * 8} cy={29 + r * 7} r={1.5} fill={N} fillOpacity={0.22} />)))}
      <BallMini x={44} y={36} r={3.6} />
    </g>
  ),
  /* Caja en calma: la hucha esperando la próxima moneda */
  piggy: (
    <>
      <Ground />
      <g className="ea-coin">
        <circle cx={40} cy={8} r={5} fill={G} stroke={N} strokeWidth={1.6} />
        <path d="M40 5.5v5" stroke={N} strokeWidth={1.2} strokeLinecap="round" />
      </g>
      <path d="M17 33c0-10 10-16 23-16s24 6 24 16c0 6-3 10-7 12v6h-6v-4c-3 1-7 1-11 1s-8 0-11-1v4h-6v-6c-3-2-6-5-6-12z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M36 21h8" stroke={N} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M64 30h4v6h-4" fill={R} stroke={N} strokeWidth={1.6} strokeLinejoin="round" />
      <circle cx={55} cy={28} r={1.6} fill={N} />
      <path d="M22 26l-4-6 7 2" fill={R} stroke={N} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M28 38h24" stroke={R} strokeWidth={2.2} strokeOpacity={0.85} />
    </>
  ),
  /* Talonario sin estrenar: el boleto con el rayo */
  ticket: (
    <g className="ea-tilt" style={{ transformOrigin: "40px 30px" }}>
      <path d="M12 14h56v9a5 5 0 0 0 0 10v9H12v-9a5 5 0 0 0 0-10z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M50 16v24" stroke={N} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="2.5 3" />
      <path d="M31 17l-7 12h6l-3 10 9-14h-6l4-8z" fill={G} stroke={N} strokeWidth={1.4} strokeLinejoin="round" />
      <path d="M38 24h8M38 30h6" stroke={N} strokeOpacity={0.3} strokeWidth={2} strokeLinecap="round" />
      <path d="M55 24h8M55 30h8" stroke={R} strokeWidth={2} strokeLinecap="round" />
    </g>
  ),
  /* El linier no ve nada: el banderín, quieto */
  flag: (
    <>
      <Ground />
      <path d="M30 51V8" stroke={N} strokeWidth={2.4} strokeLinecap="round" />
      <g className="ea-wave" style={{ transformOrigin: "30px 10px" }}>
        <path d="M30 9h26v18H30z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
        <path d="M30 9h6.5v4.5H30zM43 9h6.5v4.5H43zM36.5 13.5H43V18h-6.5zM49.5 13.5H56V18h-6.5zM30 18h6.5v4.5H30zM43 18h6.5v4.5H43zM36.5 22.5H43V27h-6.5zM49.5 22.5H56V27h-6.5z" fill={R} />
        <path d="M30 9h26v18H30z" fill="none" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      </g>
    </>
  ),
  /* ¡Todo en regla!: la copa con su brillo */
  trophy: (
    <>
      <Ground />
      <path d="M28 10h24v10a12 12 0 0 1-24 0z" fill={G} stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M28 14h-6a6 6 0 0 0 7 9M52 14h6a6 6 0 0 1-7 9" fill="none" stroke={N} strokeWidth={2} strokeLinecap="round" />
      <path d="M40 32v8M32 46h16l-2-6H34z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M30 51h20" stroke={N} strokeWidth={2.4} strokeLinecap="round" />
      <path className="ea-twinkle" style={{ transformOrigin: "58px 8px" }} d="M58 3v10M53 8h10" stroke={G} strokeWidth={2} strokeLinecap="round" />
      <path d="M34 14v6" stroke="#fff" strokeOpacity={0.7} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  /* Megáfono en silencio */
  megaphone: (
    <>
      <Ground />
      <path d="M22 24h8l22-11v32L30 34h-8a4 4 0 0 1-4-4v-2a4 4 0 0 1 4-4z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M26 34l3 11h6l-3-11" fill={R} stroke={N} strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M52 13v32" stroke={N} strokeWidth={2.6} strokeLinecap="round" />
      <g className="ea-zz">
        <path d="M58 17h6l-6 6h6" fill="none" stroke={G} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M64 6h4l-4 4h4" fill="none" stroke={G} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
      </g>
    </>
  ),
  /* Urna vacía: la papeleta espera encima */
  ballot: (
    <>
      <Ground />
      <g className="ea-float">
        <rect x={33} y={6} width={14} height={14} rx={1.5} fill="#fff" stroke={N} strokeWidth={1.6} />
        <path d="M36.5 13l2.5 2.5 4.5-5" fill="none" stroke={R} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M18 26h44l-4 25H22z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M16 22h48v6H16z" fill={N} />
      <path d="M33 25h14" stroke={G} strokeWidth={2} strokeLinecap="round" />
      <path d="M30 38h20" stroke={R} strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  /* Libreta en blanco: la del árbitro, con su lápiz */
  notebook: (
    <g className="ea-float">
      <rect x={20} y={8} width={34} height={42} rx={3} fill="#fff" stroke={N} strokeWidth={2} />
      <path d="M20 8h7v42h-7z" fill={R} stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M32 18h16M32 25h16M32 32h12M32 39h14" stroke={N} strokeOpacity={0.14} strokeWidth={2} strokeLinecap="round" />
      <path d="M62 14l4 4-18 18-6 2 2-6z" fill={G} stroke={N} strokeWidth={1.6} strokeLinejoin="round" />
    </g>
  ),
  /* Valla libre: la valla publicitaria del campo, esperando patrocinador */
  billboard: (
    <>
      <Ground />
      <path d="M22 40v11M58 40v11" stroke={N} strokeWidth={2.2} strokeLinecap="round" />
      <rect x={10} y={16} width={60} height={24} rx={3} fill="#fff" stroke={N} strokeWidth={2} />
      <path d="M12 18h56v20H12z" fill="none" stroke={N} strokeOpacity={0.25} strokeWidth={1.4} strokeDasharray="3 3" />
      <path d="M17 34l10-14h5L22 34z" fill={R} opacity={0.9} />
      <path d="M24 34l10-14h2L26 34z" fill={G} />
      <path className="ea-twinkle" style={{ transformOrigin: "52px 28px" }} d="M52 23v10M47 28h10" stroke={G} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  /* Vestuario vacío: la camiseta del Rayo colgada en su percha */
  shirt: (
    <g className="ea-sway" style={{ transformOrigin: "40px 6px" }}>
      <path d="M40 4v4M34 12q6-6 12 0" fill="none" stroke={N} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M33 12l-12 6 4 10 5-2v24h20V26l5 2 4-10-12-6q-3 4-7 4t-7-4z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M30 40l20-20v6L30 46z" fill={R} />
      <path d="M30 46l20-20v2L30 48z" fill={G} />
      <path d="M33 12l-12 6 4 10 5-2v24h20V26l5 2 4-10-12-6q-3 4-7 4t-7-4z" fill="none" stroke={N} strokeWidth={2} strokeLinejoin="round" />
    </g>
  ),
  /* Partido parado: el silbato descansando */
  whistle: (
    <>
      <Ground />
      <g className="ea-tilt" style={{ transformOrigin: "40px 36px" }}>
        <circle cx={34} cy={36} r={11} fill="#fff" stroke={N} strokeWidth={2} />
        <path d="M38 25h26v9H43" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={34} cy={36} r={3.5} fill={R} />
        <path d="M44 25v-3h6v3" fill="none" stroke={N} strokeWidth={1.8} strokeLinejoin="round" />
      </g>
      <path d="M23 34q-8-6-6-18" fill="none" stroke={G} strokeWidth={2} strokeLinecap="round" strokeDasharray="1 4" />
    </>
  ),
  /* Sin rivales todavía: un escudo en blanco con interrogante */
  shield: (
    <g className="ea-float">
      <path d="M40 6l18 6v14c0 12-8 20-18 24-10-4-18-12-18-24V12z" fill="#fff" stroke={N} strokeWidth={2} strokeLinejoin="round" />
      <path d="M34 22a6 6 0 1 1 8 5.6c-1.4.6-2 1.6-2 3v1.4" fill="none" stroke={R} strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={40} cy={38} r={1.8} fill={R} />
      <path d="M28 14l12-4 12 4" fill="none" stroke={G} strokeWidth={1.6} strokeLinecap="round" />
    </g>
  ),
};

export function EmptyArt({ kind = "ball" }: { kind?: EmptyArtKind }) {
  return (
    <svg aria-hidden viewBox="0 0 80 56" className="empty-art h-14 w-20 overflow-visible sm:h-[67px] sm:w-24" fill="none">
      {ART[kind]}
    </svg>
  );
}
