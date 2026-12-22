import "server-only";
import type { Outcome } from "@/lib/partidos/matches";
import { Backdrop, CrestImg, Kicker, ORO, PosterFooter, PosterHeader, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/** 5.19.0 · Imagen de la clasificación, con el Rayo destacado. Mismas reglas de rendimiento que result-image.tsx. */
export type TableRow = {
  pos: number; name: string; short: string; color: string; crest: Pic | string | null; isUs: boolean;
  played: number; won: number; drawn: number; lost: number; gd: number; points: number;
  zone: string | null;           // color de la zona (ascenso, descenso…)
};
export type TablePosterData = {
  crest: Pic;
  sponsors: Pic[];
  competition: string;           // «APERTURA»
  round: string | null;          // «Jornada 8»
  me: { pos: number; points: number; note: string | null } | null;
  form: Outcome[];               // nuestros últimos resultados (el más reciente al final)
  rows: TableRow[];
  zones: { label: string; color: string }[];
};

const FORM_LETTER: Record<Outcome, string> = { W: "V", D: "E", L: "D" };
const FORM_BG: Record<Outcome, string> = { W: ORO, D: "#6b6b6b", L: ROJO };
const COLS = [["PJ", 58], ["G", 52], ["E", 52], ["P", 52], ["DG", 74], ["PTS", 96]] as const;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export async function drawTablePoster(d: TablePosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  // Las filas se reparten el hueco: con más equipos salen más bajas, pero caben todos
  const room = (story ? 1140 : 800) - 40;
  const rowH = Math.min(story ? 92 : 66, Math.floor(room / Math.max(1, d.rows.length)) - 6);
  const fs = Math.min(38, rowH * 0.58);
  const cell = (v: string | number, w: number, style: React.CSSProperties = {}, key?: string) => (
    <div key={key} style={{ display: "flex", width: w, justifyContent: "center", ...style }}>{v}</div>
  );
  const row = (r: TableRow) => {
    const values = [r.played, r.won, r.drawn, r.lost, signed(r.gd), r.points];
    return (
      <div key={r.pos + r.name} style={{ display: "flex", alignItems: "center", height: rowH, marginBottom: 6, borderRadius: 10, background: r.isUs ? `linear-gradient(90deg, ${ROJO}, #8d0910)` : "rgba(12,12,13,0.82)", border: `2px solid ${r.isUs ? ORO : "rgba(255,255,255,0.08)"}`, fontFamily: "Display", fontSize: fs, lineHeight: 1 }}>
        <div style={{ display: "flex", width: 8, height: rowH - 14, marginLeft: 6, borderRadius: 4, background: r.zone ?? "rgba(255,255,255,0)" }} />
        {cell(r.pos, 58)}
        <div style={{ display: "flex", width: 60, justifyContent: "center" }}><CrestImg crest={r.crest} short={r.short} color={r.color} size={Math.round(rowH * 0.74)} /></div>
        <div style={{ display: "flex", flexGrow: 1, marginLeft: 8, textTransform: "uppercase", fontSize: r.name.length > 21 ? fs * 0.82 : fs }}>{r.name.length > 27 ? `${r.name.slice(0, 26).trimEnd()}…` : r.name}</div>
        {COLS.map(([k, w], i) => cell(values[i], w, k === "PTS" ? { fontSize: fs * 1.12, color: r.isUs ? "white" : ORO } : { color: r.isUs ? "white" : "rgba(255,255,255,0.72)" }, k))}
      </div>
    );
  };
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={ORO} glowY={0.2} />
      <PosterHeader crest={d.crest} competition={d.competition} day={d.round ? `Tras la ${d.round.toLowerCase()}` : "Así va la liga"} story={story} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: story ? 60 : 18 }}>
        <Kicker text="CLASIFICACIÓN" />
        {d.me && (
          <div style={{ display: "flex", alignItems: "baseline", fontFamily: "Display", lineHeight: 1, marginTop: 4, transform: "skewX(-7deg)" }}>
            <span style={{ fontSize: story ? 170 : 120, color: ORO }}>{d.me.pos}º</span>
            <span style={{ fontSize: story ? 84 : 62, marginLeft: 26 }}>{d.me.points} {Math.abs(d.me.points) === 1 ? "PUNTO" : "PUNTOS"}</span>
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", marginTop: 8 }}>
          {d.me?.note && <span style={{ fontSize: story ? 30 : 25, color: "rgba(255,255,255,0.85)" }}>{d.me.note}</span>}
          {d.form.length > 0 && (
            <div style={{ display: "flex", marginLeft: d.me?.note ? 20 : 0 }}>
              {d.form.map((o, i) => <div key={i} style={{ display: "flex", width: 34, height: 34, marginLeft: 6, borderRadius: 999, alignItems: "center", justifyContent: "center", background: FORM_BG[o], color: o === "W" ? "#080808" : "white", fontFamily: "Display", fontSize: 22, lineHeight: 1 }}>{FORM_LETTER[o]}</div>)}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", padding: "0 48px" }}>
        <div style={{ display: "flex", height: 34, alignItems: "center", fontSize: 19, letterSpacing: 2, color: "rgba(255,255,255,0.6)", padding: "0 2px" }}>
          <div style={{ display: "flex", flexGrow: 1, marginLeft: 142 }}>EQUIPO</div>
          {COLS.map(([k, w]) => cell(k, w, k === "PTS" ? { color: ORO } : {}, k))}
        </div>
        {d.rows.map(row)}
        {d.zones.length > 0 && (
          <div style={{ display: "flex", marginTop: 6 }}>
            {d.zones.map((z) => (
              <div key={z.label} style={{ display: "flex", alignItems: "center", marginRight: 28, fontSize: 20, color: "rgba(255,255,255,0.7)" }}>
                <div style={{ display: "flex", width: 8, height: 20, borderRadius: 4, background: z.color, marginRight: 10 }} />{z.label}
              </div>
            ))}
          </div>
        )}
      </div>
      <PosterFooter sponsors={d.sponsors} venue={null} story={story} />
    </div>
  );
  return drawTree(tree, W, H);
}
