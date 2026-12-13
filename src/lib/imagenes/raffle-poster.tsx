import "server-only";
import { Backdrop, Kicker, NEGRO, ORO, ORO_CLARO, PosterFooter, PosterHeader, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/**
 * 4.51.0 · Imagen del número ganador de la rifa, con el mismo estilo póster que la del resultado.
 * Solo el número, la rifa y el premio: nunca el nombre del comprador (la parte pública solo enseña el número).
 */
export type RafflePosterData = {
  crest: Pic;
  sponsors: Pic[];
  day: string;              // «Martes, 6 de enero»
  name: string;             // nombre de la rifa
  number: string;           // con sus ceros («007»)
  prize: string | null;
  sold: boolean;
  soldCount: number;
  raised: string | null;    // «300,00 €» (solo si se ha cobrado algo)
  url: string | null;       // dirección de la página pública, sin https://
};

/** Una línea de texto partida en palabras para que no se salga (satori no corta palabras largas solo). */
const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

function render(d: RafflePosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const ball = story ? 560 : 470;
  const digits = d.number.length;
  const numSize = (digits >= 4 ? 0.62 : digits === 3 ? 0.78 : 0.95) * ball * 0.5;

  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={ORO} glowY={story ? 0.42 : 0.44} />
      <PosterHeader crest={d.crest} competition="RIFA" day={d.day} story={story} />

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, justifyContent: "center", padding: "0 60px" }}>
        <Kicker text="NÚMERO GANADOR" />
        <div style={{ display: "flex", marginTop: 6, fontFamily: "Display", fontSize: story ? 64 : 54, lineHeight: 1.05, textAlign: "center", textTransform: "uppercase", justifyContent: "center", maxWidth: W - 160 }}>
          {fit(d.name, 34)}
        </div>

        {/* La bola del bombo con el número */}
        <div style={{ display: "flex", position: "relative", width: ball, height: ball, marginTop: story ? 60 : 30, alignItems: "center", justifyContent: "center", borderRadius: 999, background: "radial-gradient(circle at 35% 28%, #ffffff 0%, #f4f4f4 40%, #cfcfcf 100%)", border: `14px solid ${ORO}` }}>
          <div style={{ display: "flex", position: "absolute", left: 0, top: ball * 0.5 - ball * 0.13 - 14, width: ball - 28, height: ball * 0.26, background: ROJO }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: `0 ${ball * 0.05}px`, borderRadius: 999, background: "white", fontFamily: "Display", fontSize: numSize, lineHeight: 1, color: NEGRO, letterSpacing: 4 }}>
            {d.number}
          </div>
        </div>

        <div style={{ display: "flex", marginTop: story ? 56 : 30, fontFamily: "Display", fontSize: story ? 78 : 64, lineHeight: 1, color: d.sold ? ORO : "white", transform: "skewX(-7deg)" }}>
          {d.sold ? "¡ENHORABUENA!" : "NÚMERO SIN VENDER"}
        </div>
        {d.prize && (
          <div style={{ display: "flex", marginTop: 14, padding: "10px 26px", borderRadius: 999, background: "rgba(213,175,50,0.14)", border: "2px solid rgba(213,175,50,0.55)", fontSize: story ? 34 : 30, color: ORO_CLARO, textAlign: "center" }}>
            PREMIO: {fit(d.prize, 48)}
          </div>
        )}
        {(d.soldCount > 0 || d.url) && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? 40 : 22 }}>
            {d.soldCount > 0 && (
              <span style={{ display: "flex", fontSize: story ? 30 : 26, color: "rgba(255,255,255,0.8)" }}>
                {d.soldCount} números vendidos{d.raised ? ` · ${d.raised} recaudados` : ""} · ¡Gracias!
              </span>
            )}
            {d.url && <span style={{ display: "flex", marginTop: 6, fontSize: story ? 26 : 22, color: "rgba(255,255,255,0.6)" }}>Comprueba tu número en {d.url}</span>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", marginTop: story ? 40 : 24 }} />
      <PosterFooter sponsors={d.sponsors} venue={null} story={story} />
    </div>
  );
  return { tree, width: W, height: H };
}

export async function drawRafflePoster(d: RafflePosterData, format: Format) {
  const { tree, width, height } = render(d, format);
  return drawTree(tree, width, height);
}
