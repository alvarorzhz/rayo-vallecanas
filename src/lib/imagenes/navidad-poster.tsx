import "server-only";
import { Backdrop, MvpCard, ORO, ORO_CLARO, PosterFooter, PosterHeader, ROJO, SIZES, drawTree, type Format, type Pic, type PosterData } from "@/lib/imagenes/result-image";

/**
 * 5.9.0 · Felicitación de Navidad con el cromo de cada jugador. El gorro va colgado de la esquina del marco:
 * la foto no se toca. Sin patrocinadores: es una felicitación personal.
 */
export type NavidadPosterData = { crest: Pic; year: number; card: NonNullable<PosterData["mvp"]>; frase: string };

/** Copos repartidos siempre igual, en un solo trazo por tamaño (rápido de dibujar). */
function Nieve({ w, h }: { w: number; h: number }) {
  const capa = (n: number, r: number, seed: number) => {
    let d = "";
    for (let i = 1; i <= n; i++) {
      const x = Math.round(((i * 0.618034 + seed) % 1) * w), y = Math.round(((i * 0.754878 + seed * 2) % 1) * h);
      d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
    }
    return d;
  };
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", top: 0, left: 0 }}>
      <path d={capa(70, 3, 0.13)} fill="#fff" opacity="0.35" />
      <path d={capa(34, 6, 0.41)} fill="#fff" opacity="0.4" />
      <path d={capa(12, 10, 0.77)} fill="#fff" opacity="0.3" />
    </svg>
  );
}

/** Guirnalda de luces con los colores del club, de lado a lado. */
function Luces({ w }: { w: number }) {
  const tramos = 4, paso = w / tramos, caida = 34;
  let cable = "M0 6";
  const luces: { x: number; y: number; c: string }[] = [];
  for (let t = 0; t < tramos; t++) {
    cable += `Q${paso * (t + 0.5)} ${6 + caida * 2} ${paso * (t + 1)} 6`;
    [0.18, 0.5, 0.82].forEach((k, i) => luces.push({ x: paso * (t + k), y: 6 + caida * 4 * k * (1 - k), c: [ROJO, ORO, "#ffffff"][(t * 3 + i + t) % 3] }));
  }
  return (
    <svg width={w} height={90} viewBox={`0 0 ${w} 90`} style={{ position: "absolute", top: 0, left: 0 }}>
      <path d={cable} fill="none" stroke="#3a3a3a" strokeWidth="4" />
      {luces.map((l, i) => (
        <g key={i}>
          <circle cx={l.x} cy={l.y + 15} r="24" fill={l.c} opacity="0.16" />
          <rect x={l.x - 5} y={l.y - 3} width="10" height="9" fill="#555" />
          <ellipse cx={l.x} cy={l.y + 16} rx="9" ry="12" fill={l.c} />
        </g>
      ))}
    </svg>
  );
}

function Gorro({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 40 32">
      <path d="M4 25 C8 10 18 2 30 4 C34 5 37 9 38 14 L33 15 C32 11 29 9 26 10 C22 12 26 20 29 25 Z" fill={ROJO} />
      <path d="M26 10 C22 12 26 20 29 25 L33 24 C30 19 28 14 30 11 Z" fill="#A80A12" />
      <rect x="1" y="23" width="31" height="7" rx="3.5" fill="#fff" />
      <circle cx="36" cy="16" r="4" fill="#fff" />
    </svg>
  );
}

export async function drawNavidadPoster(d: NavidadPosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const cardW = story ? 560 : 400;
  const hat = cardW * 0.46;
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={ORO} glowY={story ? 0.5 : 0.52} />
      <Nieve w={W} h={H} />
      <Luces w={W} />
      <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 10 : 46 }}>
        <PosterHeader crest={d.crest} competition={`NAVIDAD ${d.year}`} day="Felices fiestas" story={story} />
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: story ? 70 : 20, fontFamily: "Display", fontSize: story ? 152 : 138, lineHeight: 1, letterSpacing: 3, color: "white", transform: "skewX(-7deg)" }}>
        ¡FELIZ <span style={{ color: ORO, marginLeft: 30 }}>NAVIDAD!</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: story ? 100 : 44 }}>
        <div style={{ display: "flex", position: "relative", width: cardW, height: Math.round(cardW * 1.39) }}>
          <MvpCard mvp={d.card} crest={d.crest} w={cardW} label={null} />
          <div style={{ display: "flex", position: "absolute", top: -hat * 0.42, left: cardW * 0.7, transform: "rotate(20deg)" }}><Gorro size={hat} /></div>
        </div>
      </div>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "center", padding: "0 80px" }}>
        <span style={{ display: "flex", justifyContent: "center", textAlign: "center", fontFamily: "Display", fontSize: story ? 68 : 50, lineHeight: 1.1, color: ORO_CLARO }}>«{d.frase}»</span>
      </div>
      <PosterFooter sponsors={[]} venue={`Y próspero ${d.year + 1}`} story={story} />
    </div>
  );
  return drawTree(tree, W, H);
}
