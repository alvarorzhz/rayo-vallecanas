import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { euros } from "@/lib/comun/format";
import { loadPublicRaffle } from "./data";
import { reservedMap } from "@/lib/loteria/public";
import { madridFormat } from "@/lib/comun/dates";

// 4.44.2 · La tarjeta que sale al compartir el enlace de la rifa por WhatsApp o en redes
export const runtime = "nodejs";
export const revalidate = 120;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Rifa del Rayo Vallecañas";

const ROJO = "#D20D17";
const DORADO = "#D5AF32";
/** «6 de enero de 2027» (sin el día de la semana, para que quepa) */
const drawDay = (d: string) => madridFormat({ day: "numeric", month: "long", year: "numeric" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`));

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const r = await loadPublicRaffle((await params).slug);
  const fonts = join(process.cwd(), "src/assets/fonts");
  const [black, semi, crest] = await Promise.all([
    readFile(join(fonts, "BarlowCondensed-Black.ttf")),
    readFile(join(fonts, "Barlow-SemiBold.ttf")),
    readFile(join(process.cwd(), "public/escudo.png")),
  ]);
  const name = r?.name ?? "Rifa del Rayo";
  const free = r ? r.total - r.sold_numbers.length - r.voided_numbers.length - reservedMap(r).size : 0;
  const drawn = r?.status === "drawn" && r.winning_number != null;
  const badge = !r ? "RIFA" : r.status === "active" ? "A LA VENTA" : drawn ? (r.prize_delivered_at ? "PREMIO ENTREGADO" : "SORTEADA") : "VENTAS CERRADAS";
  const stats: [string, string][] = !r
    ? []
    : drawn
      ? [["NÚMERO GANADOR", String(r.winning_number)]]
      : r.status === "active"
        ? [["CADA NÚMERO", euros(r.price_cents)], ["QUEDAN LIBRES", `${free} de ${r.total}`]]
        : [["PARTICIPAN", `${r.sold_numbers.length} números`]];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "linear-gradient(135deg, #161616 0%, #080808 60%)", color: "#fff", fontFamily: "Barlow" }}>
        <div style={{ position: "absolute", top: -60, right: 150, width: 140, height: 800, background: ROJO, transform: "rotate(18deg)", display: "flex" }} />
        <div style={{ position: "absolute", top: -60, right: 110, width: 24, height: 800, background: DORADO, transform: "rotate(18deg)", display: "flex" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "48px 64px", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <img src={`data:image/png;base64,${crest.toString("base64")}`} width={72} height={86} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontFamily: "Barlow Condensed", fontSize: 40, letterSpacing: 1, lineHeight: 1 }}>RAYO VALLECAÑAS</span>
              <span style={{ fontSize: 18, color: DORADO, letterSpacing: 4 }}>RIFA · FÚTBOL 7</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 860 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <span style={{ background: r?.status === "active" ? "#16a34a" : drawn ? DORADO : "#fff", color: r?.status === "active" ? "#fff" : "#080808", padding: "6px 14px", fontFamily: "Barlow Condensed", fontSize: 26, letterSpacing: 2 }}>{badge}</span>
              {r?.draw_date && !drawn && (
                <span style={{ fontFamily: "Barlow Condensed", fontSize: 30, color: DORADO, letterSpacing: 1 }}>SORTEO: {drawDay(r.draw_date).toUpperCase()}</span>
              )}
            </div>
            <span style={{ marginTop: 14, fontFamily: "Barlow Condensed", fontSize: name.length > 28 ? 72 : 96, lineHeight: 0.95 }}>{name.toUpperCase()}</span>
            {r?.prize && <span style={{ marginTop: 10, fontSize: 30, color: "rgba(255,255,255,0.85)" }}>Premio: {r.prize}</span>}
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 48 }}>
            {stats.map(([label, value]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 18, letterSpacing: 3, color: DORADO }}>{label}</span>
                <span style={{ fontFamily: "Barlow Condensed", fontSize: 64, lineHeight: 1 }}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Barlow Condensed", data: black, weight: 900 }, { name: "Barlow", data: semi, weight: 600 }] },
  );
}
