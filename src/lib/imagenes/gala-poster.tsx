import "server-only";
import { Backdrop, Kicker, MvpCard, ORO, ORO_CLARO, PosterFooter, PosterHeader, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/** 5.4.0 · Imagen del palmarés de los Rayos de Oro, con el estilo póster de las demás. Sin número de votos. */
export type GalaPosterData = {
  crest: Pic;
  sponsors: Pic[];
  year: number;
  /** El Rayo de Oro, con su cromo (null si es compartido o no se votó: sale con letras). */
  star: { name: string; number: number | null; position: string; goalkeeper: boolean; photo: Pic | null; goals: number; assists: number } | null;
  starNames: string | null;
  rows: { label: string; names: string }[];
  /** Los premios de las cifras, en dos columnas. */
  numbers: { label: string; names: string }[];
  /** 5.8.0 · Nombres de las menciones de oro. */
  mentions: string[];
};

const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

export async function drawGalaPoster(d: GalaPosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  // Pueden salir hasta 8 premios de cifras (4 filas): cuantas más filas, más pequeño el cromo, para que nada pise el pie.
  const lines = Math.ceil(d.numbers.length / 2);
  // Las menciones ocupan hasta dos renglones más: se los dejan el cromo y el aire entre premios.
  const tight = d.mentions.length > 0;
  const cardW = (tight ? (story ? -50 : -25) : 0) + (story ? (lines > 3 ? 270 : lines > 2 ? 330 : 380) : lines > 3 ? 160 : lines > 2 ? 215 : 250);
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={ORO} glowY={story ? 0.32 : 0.36} />
      <PosterHeader crest={d.crest} competition="GALA" day="Premios de fin de año" story={story} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? (lines > 2 ? 30 : 56) : 14 }}>
        <Kicker text="PALMARÉS" />
        <div style={{ display: "flex", fontFamily: "Display", fontSize: story ? 128 : 96, lineHeight: 1, letterSpacing: 3, color: ORO, transform: "skewX(-7deg)", marginTop: 4 }}>RAYOS DE ORO {d.year}</div>
      </div>
      {d.star ? (
        <div style={{ display: "flex", justifyContent: "center", marginTop: story ? (lines > 2 ? 34 : 50) : 20 }}>
          <MvpCard mvp={d.star} crest={d.crest} w={cardW} label="RAYO DE ORO" />
        </div>
      ) : d.starNames ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? 70 : 36, padding: "24px 40px", borderRadius: 26, border: `4px solid ${ORO}`, alignSelf: "center", maxWidth: W - 140, background: "rgba(213,175,50,0.14)" }}>
          <span style={{ fontSize: 26, letterSpacing: 7, color: ORO_CLARO }}>RAYO DE ORO COMPARTIDO</span>
          <span style={{ display: "flex", textAlign: "center", fontFamily: "Display", fontSize: d.starNames.length > 24 ? 60 : 84, lineHeight: 1.05 }}>{fit(d.starNames, 60).toUpperCase()}</span>
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", padding: "0 70px" }}>
        {d.rows.map((r, i) => (
          <div key={r.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${story ? (tight ? 8 : 13) : tight ? 3 : 6}px 6px`, borderTop: i ? "2px solid rgba(255,255,255,0.13)" : "none" }}>
            <span style={{ display: "flex", fontSize: story ? 31 : 26, color: "rgba(255,255,255,0.8)" }}>{r.label}</span>
            <span style={{ display: "flex", fontFamily: "Display", fontSize: (r.names.length > 22 ? 0.78 : 1) * (story ? 46 : 38), lineHeight: 1.1, color: ORO_CLARO }}>{fit(r.names, 34)}</span>
          </div>
        ))}
        {d.numbers.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", marginTop: story ? 26 : 8 }}>
            {d.numbers.map((n) => (
              <div key={n.label} style={{ display: "flex", flexDirection: "column", width: 460, marginTop: story ? 14 : 6, padding: story ? "10px 18px" : "4px 16px", borderLeft: `4px solid ${ORO}`, background: "rgba(0,0,0,0.45)" }}>
                <span style={{ display: "flex", fontSize: story ? 23 : 19, color: "rgba(255,255,255,0.72)" }}>{fit(n.label, 46)}</span>
                <span style={{ display: "flex", fontFamily: "Display", fontSize: (n.names.length > 24 ? 0.75 : 1) * (story ? 38 : 30), lineHeight: 1.1, color: ORO_CLARO }}>{fit(n.names, 36)}</span>
              </div>
            ))}
          </div>
        )}
        {d.mentions.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? 22 : 10 }}>
            <span style={{ fontSize: story ? 21 : 17, letterSpacing: 4, color: ORO }}>MENCIONES DE ORO</span>
            <span style={{ display: "flex", textAlign: "center", fontSize: story ? 24 : 20, lineHeight: 1.25, color: "rgba(255,255,255,0.85)" }}>{fit(d.mentions.join(" · "), 200)}</span>
          </div>
        )}
      </div>
      <PosterFooter sponsors={d.sponsors} venue={null} story={story} />
    </div>
  );
  return drawTree(tree, W, H);
}
