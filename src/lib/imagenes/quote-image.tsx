import "server-only";
import { Bolt, CrestImg, NEGRO, ORO, PosterFooter, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/**
 * 5.41.0 · Una cita de La Voz para compartir: la foto arriba, el corte inclinado y la frase en grande sobre rojo, con
 * el nombre de quien la dice.
 */
export type QuotePosterData = { text: string; by: string | null; photo: Pic | null; crest: Pic; sponsors: Pic[]; /** Dónde leerla, solo si es pública. */ url: string | null };

const PAD = 60;
const SLOPE = 120;

/** Hasta dónde llega la foto: lo que deja libre la frase. La usan la ruta (para recortarla) y el dibujo. */
export function quoteLayout(text: string, format: Format) {
  const { w, h } = SIZES[format];
  const n = text.length;
  const size = (n <= 45 ? 128 : n <= 80 ? 104 : n <= 130 ? 84 : n <= 200 ? 66 : 52) * (format === "story" ? 1.12 : 1);
  const lines = Math.max(1, Math.ceil((n * size * 0.45) / ((w - PAD * 2) * 0.9)));
  const used = 20 + lines * size * 0.98 + 120 + (format === "story" ? 230 : 150);
  return { size, photo: { w, h: Math.round(Math.max(h * 0.3, h - used)) } };
}

export async function drawQuotePoster(d: QuotePosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const { size, photo: box } = quoteLayout(d.text, format);
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", position: "relative", width: W, height: H, background: ROJO, color: "white", fontFamily: "Text" }}>
      <div style={{ display: "flex", position: "relative", width: W, height: box.h, background: NEGRO, alignItems: "center", justifyContent: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.photo ? <img src={d.photo.src} width={box.w} height={box.h} alt="" /> : (
          <div style={{ display: "flex", marginBottom: SLOPE * 0.6 }}><CrestImg crest={d.crest} short="RVA" color={ROJO} size={Math.round(box.h * 0.5)} /></div>
        )}
        <svg width={W} height={SLOPE + 2} viewBox={`0 0 ${W} ${SLOPE + 2}`} style={{ position: "absolute", left: 0, bottom: -2 }}><path d={`M0 ${SLOPE}L${W} 0V${SLOPE + 2}H0z`} fill={ROJO} /></svg>
        <svg width={190} height={111} viewBox="0 0 96 56" style={{ position: "absolute", left: PAD - 6, bottom: 22 }}><path d="M18 3h24l-8 50H3zM68 3h25l-9 50H53z" fill={ORO} stroke={ORO} strokeWidth={4} strokeLinejoin="round" /></svg>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", padding: `0 ${PAD}px` }}>
        <div style={{ display: "flex", fontFamily: "Display", fontSize: size, lineHeight: 0.98, letterSpacing: -1, textWrap: "balance" }}>{d.text}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 32, paddingTop: 26, borderTop: "8px solid white", fontFamily: "Display", lineHeight: 1 }}>
          <span style={{ fontSize: (d.by?.length ?? 0) > 22 ? 40 : 54 }}>{d.by ?? "La frase"}</span>
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0, fontSize: 46, transform: "skewX(-9deg)" }}>LA VOZ<div style={{ display: "flex", margin: "0 5px" }}><Bolt size={38} color={ORO} /></div>DEL RAYO</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", background: NEGRO }}>
        <PosterFooter sponsors={d.sponsors} venue={d.url ? `Léela en ${d.url}` : d.sponsors.length ? null : "Rayo Vallecañas · Fútbol 7"} story={story} />
      </div>
    </div>
  );
  return drawTree(tree, W, H);
}
