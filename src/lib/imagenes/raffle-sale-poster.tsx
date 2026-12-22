import "server-only";
import QRCode from "qrcode";
import { Backdrop, Kicker, NEGRO, ORO, ORO_CLARO, PosterFooter, PosterHeader, ROJO, SIZES, drawTree, type Format, type Pic } from "@/lib/imagenes/result-image";

/**
 * 5.19.0 · Cartel de una rifa a la venta: el premio en un boleto, el precio, el día del sorteo y cómo conseguir número.
 * No pone cuántos quedan: una vez publicado, el cartel no se actualiza.
 */
export type RaffleSalePosterData = {
  crest: Pic;
  sponsors: Pic[];
  name: string;
  prize: string | null;
  price: string;                 // «2 €»
  draw: string | null;           // «6 de enero»
  drawLong: string | null;       // «Miércoles, 6 de enero»
  total: number;
  purpose: string | null;
  url: string | null;            // página pública, con https:// (para el QR)
};

const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

/** El código QR en un solo trazo (rápido de dibujar). */
function Qr({ text, size }: { text: string; size: number }) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`}><rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" /><path d={d} fill={NEGRO} /></svg>;
}

export async function drawRaffleSalePoster(d: RaffleSalePosterData, format: Format) {
  const { w: W, h: H } = SIZES[format];
  const story = format === "story";
  const tw = W - 120, th = story ? 470 : 350, cut = 26;      // boleto
  const prize = fit(d.prize ?? d.name, 90);
  const prizeSize = (prize.length <= 16 ? 118 : prize.length <= 32 ? 92 : prize.length <= 56 ? 70 : 54) * (story ? 1.1 : 1);
  const showName = !!d.prize;
  const fact = (label: string, value: string, k: number) => (
    <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, flexBasis: 0, borderLeft: k ? "2px solid rgba(255,255,255,0.16)" : "none" }}>
      <span style={{ fontSize: story ? 22 : 19, letterSpacing: 4, color: "rgba(255,255,255,0.65)" }}>{label}</span>
      <span style={{ fontFamily: "Display", fontSize: Math.min(story ? 74 : 68, 295 / (value.length * 0.48)), lineHeight: 1.1, whiteSpace: "nowrap", color: k === 0 ? ORO : "white" }}>{value}</span>
    </div>
  );
  const facts: [string, string][] = [["CADA NÚMERO", d.price], ...(d.draw ? [["SORTEO", d.draw.toUpperCase()] as [string, string]] : []), ["NÚMEROS", `1 AL ${d.total}`]];
  // Boleto con las muescas de los lados
  const mid = th / 2;
  const ticket = `M22 0H${tw - 22}Q${tw} 0 ${tw} 22V${mid - cut}A${cut} ${cut} 0 0 0 ${tw} ${mid + cut}V${th - 22}Q${tw} ${th} ${tw - 22} ${th}H22Q0 ${th} 0 ${th - 22}V${mid + cut}A${cut} ${cut} 0 0 0 0 ${mid - cut}V22Q0 0 22 0Z`;
  const tree = (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#070707", color: "white", fontFamily: "Text", position: "relative" }}>
      <Backdrop w={W} h={H} glow={ORO} glowY={0.42} />
      <PosterHeader crest={d.crest} competition="RIFA" day={d.drawLong ? `Sorteo: ${d.drawLong.toLowerCase()}` : "A la venta"} story={story} />
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, alignItems: "center", justifyContent: "space-around", padding: "0 60px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {showName && <Kicker text={fit(d.name, 30).toUpperCase()} />}
          <div style={{ display: "flex", marginTop: 6, fontFamily: "Display", fontSize: story ? 150 : 124, lineHeight: 1, letterSpacing: 2, transform: "skewX(-7deg)" }}>¡LLÉVATELO!</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: tw, height: th, color: NEGRO }}>
          <svg width={tw} height={th} viewBox={`0 0 ${tw} ${th}`} style={{ position: "absolute", top: 0, left: 0 }}>
            <defs><linearGradient id="tk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbeaa6" /><stop offset="0.45" stopColor="#e3c255" /><stop offset="1" stopColor="#b8901f" /></linearGradient></defs>
            <path d={ticket} fill="url(#tk)" />
            <rect x="46" y="22" width={tw - 92} height={th - 44} rx="12" fill="none" stroke={NEGRO} strokeOpacity="0.35" strokeWidth="3" strokeDasharray="12 9" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column", width: tw, height: th, alignItems: "center", justifyContent: "center", padding: "0 80px" }}>
            <span style={{ background: ROJO, color: "white", padding: "6px 20px", borderRadius: 6, fontFamily: "Display", fontSize: 30, lineHeight: 1, letterSpacing: 6 }}>{showName ? "PREMIO" : "RIFA"}</span>
            <div style={{ display: "flex", justifyContent: "center", textAlign: "center", marginTop: 18, fontFamily: "Display", fontSize: prizeSize, lineHeight: 1, textTransform: "uppercase" }}>{prize}</div>
          </div>
        </div>
        <div style={{ display: "flex", width: tw, padding: "16px 10px", background: "rgba(0,0,0,0.6)", border: "2px solid rgba(255,255,255,0.1)", borderRadius: 16 }}>
          {facts.map(([l, v], k) => fact(l, v, k))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          {d.url && <div style={{ display: "flex", marginRight: 30, borderRadius: 12, padding: 6, background: "white" }}><Qr text={d.url} size={story ? 210 : 150} /></div>}
          <div style={{ display: "flex", flexDirection: "column", alignItems: d.url ? "flex-start" : "center", maxWidth: 720 }}>
            <span style={{ fontFamily: "Display", fontSize: story ? 47 : 44, lineHeight: 1.05, color: ORO_CLARO }}>PIDE TU NÚMERO A CUALQUIER JUGADOR</span>
            {d.url && <span style={{ marginTop: 6, fontSize: story ? 27 : 23, color: "rgba(255,255,255,0.85)" }}>Mira los números que quedan con el código</span>}
            {d.purpose && <span style={{ marginTop: 6, fontSize: story ? 27 : 22, color: "rgba(255,255,255,0.65)" }}>{fit(d.purpose, 110)}</span>}
          </div>
        </div>
      </div>
      <PosterFooter sponsors={d.sponsors} venue={null} story={story} />
    </div>
  );
  return drawTree(tree, W, H);
}
