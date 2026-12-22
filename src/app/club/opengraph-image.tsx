import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Rayo Vallecañas, equipo de fútbol 7 de Salamanca";

/** 5.17.0 · La imagen que sale al compartir la web del club por WhatsApp o en redes. Es fija: se hace una vez al publicar. */
export default async function Image() {
  const fonts = join(process.cwd(), "src/assets/fonts");
  const [black, semi, crest] = await Promise.all([
    readFile(join(fonts, "BarlowCondensed-Black.ttf")),
    readFile(join(fonts, "Barlow-SemiBold.ttf")),
    readFile(join(process.cwd(), "public/escudo.png")),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", position: "relative", background: "linear-gradient(135deg, #3a0508 0%, #080808 55%)", color: "#fff", fontFamily: "Barlow", padding: "0 80px", gap: 64 }}>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 18, background: "#D20D17", display: "flex" }} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 18, height: 6, background: "#D5AF32", display: "flex" }} />
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img src={`data:image/png;base64,${crest.toString("base64")}`} width={330} height={391} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontFamily: "Barlow Condensed", fontSize: 126, lineHeight: 0.9 }}>RAYO</span>
          <span style={{ fontFamily: "Barlow Condensed", fontSize: 126, lineHeight: 0.9, color: "#D5AF32" }}>VALLECAÑAS</span>
          <span style={{ marginTop: 28, fontSize: 40 }}>Equipo de fútbol 7 de Salamanca</span>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Barlow Condensed", data: black, weight: 900 }, { name: "Barlow", data: semi, weight: 600 }] },
  );
}
