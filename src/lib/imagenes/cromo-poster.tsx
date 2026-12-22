import "server-only";
import { Backdrop, Bolt, Jersey, Kicker, NEGRO, ORO, ORO_CLARO, PosterFooter, PosterHeader, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/**
 * 5.19.0 · El cromo de cada jugador como imagen, igual que en su ficha (components/squad/player-card.tsx): dorado,
 * «En forma» o El Rayo Negro, con la Bota de oro o la medalla de los N partidos. Pensado para publicarse fuera, así
 * que no dice nunca si está lesionado, de baja o sancionado: esos salen con el cromo dorado de siempre.
 */
export type CromoPosterData = {
  crest: Pic;
  sponsors: Pic[];
  season: string;
  name: string;
  number: number | null;
  position: string;
  goalkeeper: boolean;
  photo: Pic | null;
  stats: { label: string; value: number }[];
  look: "gold" | "form" | "black";
  medal: "boot" | number | null;
  armband: "C" | "2C" | null;
  /** Lo que se cuenta debajo del cromo («BOTA DE ORO»). */
  honours: string[];
};

/** Hueco de la foto en el cromo, en partes del ancho (la misma proporción que en la ficha). */
export const CROMO_PHOTO = { w: 552, h: 589 };

function Medal({ kind, size }: { kind: "boot" | number; size: number }) {
  if (kind === "boot") {
    return (
      <svg width={size} height={size} viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="21" fill={NEGRO} />
        <circle cx="22" cy="22" r="19.5" fill="none" stroke="#e3c255" strokeWidth="2" />
        <g transform="rotate(-14 22 22)">
          <path d="M7.5 16.5 Q9.5 14.6 11.8 16.4 Q14.5 18.4 17.4 15.4 L19.4 14 Q23.5 19.6 29.5 21 Q36.8 22.4 37 27.6 Q37 28.6 36 28.6 L9 28.6 Q7.6 28.6 7.5 27 Q6.4 21.5 7.5 16.5 Z" fill="#f0d061" />
          <path d="M7.4 25.8 H36.7 Q37.2 28.6 36 28.6 H9 Q7.5 28.6 7.4 25.8 Z" fill="#b8901f" />
          <path d="M18.6 19.2 L21.4 16.8 M21.4 21.4 L24 18.9 M24.6 23 L27 20.4" stroke={NEGRO} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M9.6 29.2 h3.2 l-.5 3 h-2.2 Z M14.6 29.2 h3.2 l-.5 3 h-2.2 Z M25.4 29.2 h3.2 l-.5 3 h-2.2 Z M30.6 29.2 h3.2 l-.5 3 h-2.2 Z" fill="#fbeaa6" />
        </g>
      </svg>
    );
  }
  const tails = kind >= 100 ? [ROJO, NEGRO] : kind >= 50 ? [NEGRO, NEGRO] : [ROJO, ROJO];
  return (
    <div style={{ display: "flex", position: "relative", width: size, height: size * 1.25, justifyContent: "center" }}>
      <svg width={size} height={size * 1.25} viewBox="0 0 40 50" style={{ position: "absolute", top: 0, left: 0 }}>
        <path d="M11 24 L5 48 L12 43 L17 49 L21 27 Z" fill={tails[0]} />
        <path d="M29 24 L35 48 L28 43 L23 49 L19 27 Z" fill={tails[1]} />
        <circle cx="20" cy="17" r="17" fill={NEGRO} />
        <circle cx="20" cy="17" r="15.6" fill="#e3c255" />
        <circle cx="20" cy="17" r="12.4" fill="none" stroke="#8a6a12" strokeWidth="1" strokeDasharray="2 1.6" />
      </svg>
      <span style={{ display: "flex", marginTop: size * (kind >= 100 ? 0.25 : 0.2), fontFamily: "Display", fontSize: size * (kind >= 100 ? 0.36 : 0.46), lineHeight: 1, color: NEGRO }}>{kind}</span>
    </div>
  );
}

function Cromo({ d, w }: { d: CromoPosterData; w: number }) {
  const h = Math.round(w / 0.72);
  const s = w / 240;               // la ficha lo pinta a 240 px de ancho
  const hot = d.look !== "gold";
  const shape = (i: number) => `${w * 0.12 + i * 0.4},${i} ${w * 0.88 - i * 0.4},${i} ${w - i},${h * 0.07 + i * 0.4} ${w - i},${h * 0.89 - i * 0.25} ${w / 2},${h - i * 1.15} ${i},${h * 0.89 - i * 0.25} ${i},${h * 0.07 + i * 0.4}`;
  const ink = hot ? "white" : NEGRO, accent = hot ? ORO : NEGRO;
  const photoW = Math.round(w * 0.69), photoH = Math.round(h * 0.53);
  const face = d.look === "black" ? ["#3a2f10", "#121008", "#050505"] : d.look === "form" ? ["#5a0a10", "#12060a", "#3b0609"] : ["#fbeaa6", "#e3c255", "#b8901f"];
  // Franja en diagonal a la derecha, detrás de la foto, que se apaga hacia la mitad
  const band = (a: number, b: number) => `${w * a},0 ${w * b},0 ${w * b - h * 0.27},${h * 0.58} ${w * a - h * 0.27},${h * 0.58}`;
  const fs = Math.min(27 * s, (w * 0.84) / Math.max(1, d.name.length * 0.5));
  const cols = [d.stats.slice(0, 3), d.stats.slice(3)];
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", top: 0, left: 0 }}>
        <defs>
          <linearGradient id="cf" x1="0.15" y1="0" x2="0.7" y2="1"><stop offset="0" stopColor={face[0]} /><stop offset="0.42" stopColor={face[1]} /><stop offset="1" stopColor={face[2]} /></linearGradient>
          <linearGradient id="cb" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stopColor={d.look === "black" ? ORO : ROJO} stopOpacity="0.92" /><stop offset="1" stopColor={d.look === "black" ? ORO : ROJO} stopOpacity="0" /></linearGradient>
          <linearGradient id="cn" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stopColor={d.look === "black" ? "#fff6d0" : NEGRO} stopOpacity="0.85" /><stop offset="1" stopColor={d.look === "black" ? "#fff6d0" : NEGRO} stopOpacity="0" /></linearGradient>
          <linearGradient id="cs" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stopColor="#fff" stopOpacity={hot ? 0.16 : 0.5} /><stop offset="0.35" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <radialGradient id="cg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#fff" stopOpacity={hot ? 0.16 : 0.45} /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <clipPath id="cc"><polygon points={shape(3 * s)} /></clipPath>
        </defs>
        <polygon points={shape(0)} fill={hot ? ORO : NEGRO} />
        <g clipPath="url(#cc)">
          <rect width={w} height={h} fill="url(#cf)" />
          <polygon points={band(0.86, 0.98)} fill="url(#cb)" />
          <polygon points={band(0.985, 1.015)} fill="url(#cn)" />
          {d.look === "black" && <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" fill={ORO} opacity="0.85" transform={`translate(${w * 0.24} ${-h * 0.02}) scale(${h * 0.026})`} />}
          <ellipse cx={w / 2} cy={h * 0.31} rx={w * 0.42} ry={h * 0.27} fill="url(#cg)" />
          <rect width={w} height={h} fill="url(#cs)" />
        </g>
      </svg>
      {/* Foto, o la camiseta con el dorsal */}
      {d.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.photo.src} width={photoW} height={photoH} style={{ position: "absolute", top: h * 0.05, left: w * 0.24 }} alt="" />
      ) : (
        <div style={{ display: "flex", position: "absolute", top: h * 0.05, left: 0, width: w, height: photoH, alignItems: "flex-end", justifyContent: "center" }}>
          <div style={{ display: "flex", position: "relative", marginBottom: w * 0.05 }}>
            <Jersey goalkeeper={d.goalkeeper} size={128 * s} />
            <div style={{ display: "flex", position: "absolute", top: 36 * s, left: 0, width: 128 * s, justifyContent: "center", fontFamily: "Display", fontSize: 60 * s, lineHeight: 1, color: d.goalkeeper ? NEGRO : "white" }}>{d.number ?? ""}</div>
          </div>
        </div>
      )}
      {/* Dorsal, posición, escudo y distinción */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", top: h * 0.085, left: w * 0.075, color: accent }}>
        <span style={{ fontFamily: "Display", fontSize: 34 * s, lineHeight: 0.95 }}>{d.number ?? "–"}</span>
        <span style={{ fontFamily: "Display", fontSize: 16 * s, lineHeight: 1, marginTop: 2 * s }}>{d.position}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.crest.src} width={28 * s} height={Math.round((28 * s) / d.crest.ratio)} style={{ marginTop: 6 * s }} alt="" />
        {d.medal && <div style={{ display: "flex", marginTop: 8 * s }}><Medal kind={d.medal} size={40 * s} /></div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", position: "absolute", top: h * 0.085, right: w * 0.075 }}>
        {d.look === "form" && <div style={{ display: "flex", padding: `${3 * s}px ${7 * s}px`, borderRadius: 5 * s, background: ORO, color: NEGRO, fontFamily: "Display", fontSize: 13 * s, lineHeight: 1 }}>EN FORMA</div>}
        {d.armband && <div style={{ display: "flex", marginTop: d.look === "form" ? 5 * s : 0, minWidth: 30 * s, height: 30 * s, padding: `0 ${5 * s}px`, alignItems: "center", justifyContent: "center", borderRadius: 6 * s, background: ROJO, color: "white", fontFamily: "Display", fontSize: 17 * s, lineHeight: 1 }}>{d.armband}</div>}
      </div>
      {/* Nombre y seis estadísticas */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", top: h * 0.575, left: 0, width: w, color: ink }}>
        <span style={{ fontFamily: "Display", fontSize: fs, lineHeight: 1, color: hot ? ORO : NEGRO }}>{d.name.toUpperCase()}</span>
        <div style={{ display: "flex", width: w * 0.7, height: Math.max(2, 1.2 * s), background: accent, opacity: hot ? 0.5 : 0.25, marginTop: 6 * s }} />
        <div style={{ display: "flex", marginTop: 8 * s }}>
          {cols.map((col, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", width: w * 0.35, alignItems: "center", borderLeft: i ? `${Math.max(2, 1.2 * s)}px solid ${hot ? "rgba(213,175,50,0.5)" : "rgba(8,8,8,0.25)"}` : "none" }}>
              {col.map((x) => (
                <div key={x.label} style={{ display: "flex", alignItems: "baseline", width: w * 0.24 }}>
                  <span style={{ display: "flex", width: w * 0.1, justifyContent: "flex-end", fontFamily: "Display", fontSize: 21 * s, lineHeight: 1.12 }}>{x.value}</span>
                  <span style={{ fontSize: 12.5 * s, marginLeft: 6 * s, opacity: 0.75 }}>{x.label}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export async function drawCromoPoster(d: CromoPosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const cardW = story ? 800 : d.honours.length ? 630 : 660;
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={d.look === "form" ? ROJO : ORO} glowY={0.45} />
      {d.number != null && <div style={{ display: "flex", position: "absolute", top: story ? 300 : 130, left: 0, width: W, justifyContent: "center", fontFamily: "Display", fontSize: story ? 1300 : 1000, lineHeight: 1, letterSpacing: -20, color: "rgba(255,255,255,0.05)" }}>{d.number}</div>}
      <PosterHeader crest={d.crest} competition="CROMO OFICIAL" day={`Temporada ${d.season}`} story={story} />
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, alignItems: "center", justifyContent: "center" }}>
        <Cromo d={d} w={cardW} />
        {d.honours.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? 50 : 14 }}>
            {story && <Kicker text={d.honours.length > 1 ? "DISTINCIONES" : "DISTINCIÓN"} />}
            <div style={{ display: "flex", alignItems: "center", marginTop: story ? 8 : 0, fontFamily: "Display", fontSize: (d.honours.join(" · ").length > 24 ? 0.7 : 1) * (story ? 88 : 60), lineHeight: 1, color: ORO_CLARO, transform: "skewX(-7deg)" }}>
              <Bolt size={story ? 60 : 44} /><span style={{ margin: "0 16px" }}>{d.honours.join(" · ").toUpperCase()}</span><Bolt size={story ? 60 : 44} />
            </div>
          </div>
        )}
      </div>
      <PosterFooter sponsors={d.sponsors} venue={null} story={story} />
    </div>
  );
  return drawTree(tree, W, H);
}
