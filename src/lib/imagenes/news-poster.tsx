import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Backdrop, Bolt, CrestImg, NEGRO, ORO, PosterFooter, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/**
 * 5.19.0 · Portada de La Voz del Rayo para compartir: la noticia como si fuera la primera página del periódico, con su
 * cabecera, la foto (o el marcador, si no lleva), el titular y la entradilla.
 */
export type NewsPosterData = {
  crest: Pic;
  sponsors: Pic[];
  kind: string;                  // «CRÓNICA»
  kicker: string | null;
  title: string;
  summary: string | null;
  date: string;                  // «Domingo, 20 de diciembre de 2026»
  byline: string;
  photo: Pic | null;
  match: { home: NewsSide; away: NewsSide; score: string | null } | null;
  /** Promoción: el logo del patrocinador, si no hay foto. */
  logo: Pic | null;
  /** Dónde leerla, solo si es pública. */
  url: string | null;
};
export type NewsSide = { name: string; short: string; color: string; crest: Pic | string | null };

const PAPER = "#f8f4ea", INK = "#141210";
const PAD = 52;
let serif: Promise<Buffer> | null = null;
const loadSerif = () => (serif ??= readFile(join(process.cwd(), "src/assets/fonts/PlayfairDisplay-Black.ttf")));

/** Alto del hueco de la foto: lo que deja libre el titular. Lo usan la ruta (para recortarla) y el dibujo. */
export function newsLayout(title: string, summary: string | null, format: Format) {
  const story = format === "story";
  const width = SIZES[format].w - PAD * 2;
  const n = title.length;
  const size = (n <= 28 ? 104 : n <= 50 ? 84 : n <= 80 ? 68 : n <= 110 ? 58 : 50) * (story ? 1.1 : 1);
  const lines = Math.max(1, Math.ceil((n * size * 0.53) / (width * 0.94)));
  const sumSize = story ? 34 : 28;
  const sumLines = summary ? Math.ceil((summary.length * sumSize * 0.53) / (width - 30)) : 0;
  const used = (story ? 90 : 34) + 205 + 62 + lines * size * 1.04 + (sumLines ? sumLines * sumSize * 1.3 + 22 : 0) + (story ? 70 : 52) + (story ? 200 : 128) + (story ? 70 : 36);
  return { size, sumSize, photo: { w: width, h: Math.round(Math.max(300, SIZES[format].h - used)) } };
}

export async function drawNewsPoster(d: NewsPosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const { size, sumSize, photo: box } = newsLayout(d.title, d.summary, format);
  const meta: React.CSSProperties = { fontSize: 19, letterSpacing: 3, color: "rgba(20,18,16,0.65)" };
  const rule = <div style={{ display: "flex", height: 9, borderTop: `4px solid ${INK}`, borderBottom: `2px solid ${INK}` }} />;
  const side = (t: NewsSide) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 300 }}>
      <CrestImg crest={t.crest} short={t.short} color={t.color} size={Math.min(210, box.h * 0.5)} />
      <span style={{ display: "flex", justifyContent: "center", textAlign: "center", marginTop: 14, fontFamily: "Display", fontSize: t.name.length > 16 ? 30 : 38, lineHeight: 1, textTransform: "uppercase" }}>{t.name}</span>
    </div>
  );
  const art = (
    <div style={{ display: "flex", position: "relative", width: box.w, height: box.h, background: NEGRO, color: "white", alignItems: "center", justifyContent: "center" }}>
      {d.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.photo.src} width={box.w} height={box.h} alt="" />
      ) : (
        <Backdrop w={box.w} h={box.h} glow={ORO} glowY={0.5} />
      )}
      {!d.photo && d.logo && (
        <div style={{ display: "flex", padding: 34, borderRadius: 28, background: "white" }}><CrestImg crest={d.logo} short="" color={ORO} size={Math.min(300, box.h * 0.6)} /></div>
      )}
      {!d.photo && !d.logo && d.match && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: box.w - 40 }}>
          {side(d.match.home)}
          <span style={{ fontFamily: "Display", fontSize: d.match.score ? 190 : 120, lineHeight: 1, color: d.match.score ? "white" : ORO, transform: "skewX(-7deg)" }}>{d.match.score ?? "VS"}</span>
          {side(d.match.away)}
        </div>
      )}
      {!d.photo && !d.logo && !d.match && <CrestImg crest={d.crest} short="RVA" color={ROJO} size={Math.min(320, box.h * 0.66)} />}
      {/* Con foto, el resultado va en una franja pegada abajo */}
      {d.photo && d.match?.score && (
        <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, alignItems: "center", padding: "12px 26px", background: NEGRO, borderTop: `5px solid ${ORO}`, fontFamily: "Display", fontSize: 40, lineHeight: 1 }}>
          <CrestImg crest={d.match.home.crest} short={d.match.home.short} color={d.match.home.color} size={52} />
          <span style={{ margin: "0 22px" }}>{d.match.score}</span>
          <CrestImg crest={d.match.away.crest} short={d.match.away.short} color={d.match.away.color} size={52} />
        </div>
      )}
    </div>
  );
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: PAPER, color: INK, fontFamily: "Text" }}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, padding: `${story ? 90 : 34}px ${PAD}px 0` }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, ...meta }}><span>PERIÓDICO DEL RAYO VALLECAÑAS</span><span>SALAMANCA</span></div>
        {rule}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 118, fontFamily: "News", fontSize: 92, lineHeight: 1, letterSpacing: -2 }}>
          LA VOZ<div style={{ display: "flex", margin: "0 6px" }}><Bolt size={74} color={ROJO} /></div>DEL RAYO
        </div>
        {rule}
        <div style={{ display: "flex", flexGrow: 1, flexDirection: "column", justifyContent: "space-around" }}>
          {art}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <span style={{ background: ROJO, color: "white", padding: "6px 16px", fontFamily: "Display", fontSize: 26, lineHeight: 1, letterSpacing: 3 }}>{d.kind}</span>
              {d.kicker && <span style={{ marginLeft: 16, fontFamily: "Display", fontSize: 30, lineHeight: 1, letterSpacing: 2, color: ROJO }}>{d.kicker.toUpperCase()}</span>}
            </div>
            <div style={{ display: "flex", marginTop: 14, fontFamily: "News", fontSize: size, lineHeight: 1.04, letterSpacing: -1 }}>{d.title}</div>
            {d.summary && <div style={{ display: "flex", marginTop: 20, paddingLeft: 20, borderLeft: `6px solid ${ORO}`, fontSize: sumSize, lineHeight: 1.3, color: "rgba(20,18,16,0.82)" }}>{d.summary}</div>}
            <div style={{ display: "flex", marginTop: 18, ...meta, letterSpacing: 1 }}>{`Por ${d.byline} · ${d.date}`}</div>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", color: "white", background: NEGRO }}>
        <PosterFooter sponsors={d.sponsors} venue={d.url ? `Léela en ${d.url}` : d.sponsors.length ? null : "Rayo Vallecañas · Fútbol 7"} story={story} />
      </div>
    </div>
  );
  return drawTree(tree, W, H, [{ name: "News", data: await loadSerif() }]);
}
