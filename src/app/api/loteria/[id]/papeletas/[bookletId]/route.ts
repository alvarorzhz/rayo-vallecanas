import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { createClient } from "@/lib/supabase/server";
import { publicRaffleUrl } from "@/lib/lottery/public";
import { euros } from "@/lib/comun/format";

export const runtime = "nodejs";

const ROJO = rgb(0.824, 0.051, 0.09);
const NEGRO = rgb(0.07, 0.07, 0.07);
const DORADO = rgb(0.835, 0.686, 0.196);
const GRIS = rgb(0.45, 0.45, 0.45);
const BLANCO = rgb(1, 1, 1);

/** Las fuentes estándar de PDF solo tienen caracteres latinos: se quitan emojis y espacios raros. */
const clean = (t: string) =>
  t.replace(/[  ]/g, " ").replace(/[^\x20-\x7e¡-ÿ€–—“”‘’…]/g, "").trim();

/** Recorta un texto con «…» para que quepa en el ancho dado. */
function fit(text: string, f: PDFFont, size: number, max: number) {
  let t = clean(text);
  if (f.widthOfTextAtSize(t, size) <= max) return t;
  while (t.length > 1 && f.widthOfTextAtSize(`${t}…`, size) > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

// A4 vertical: 2 columnas × 5 filas = 10 papeletas por hoja
const PAGE_W = 595.28, PAGE_H = 841.89;
const MARGIN = 18;
const COLS = 2, ROWS = 5;
const CELL_W = (PAGE_W - MARGIN * 2) / COLS;
const CELL_H = (PAGE_H - MARGIN * 2) / ROWS;
const STUB_W = 88; // matriz que se queda el vendedor

/**
 * 4.45.0 · Papeletas para imprimir del talonario de un vendedor sin acceso (un bar patrocinador…).
 * Cada papeleta tiene su matriz (para apuntar quién la compra) y la parte del comprador
 * con el número, el precio, la fecha del sorteo y el QR de la rifa pública si está publicada.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; bookletId: string }> }) {
  const { id, bookletId } = await params;
  const supabase = await createClient();
  const [{ data: camp }, { data: b }] = await Promise.all([
    supabase.from("lottery_campaigns")
      .select("name, kind, lottery_number, draw_type, draw_date, price_cents, played_cents, donation_cents, prize_text, public_enabled, public_slug, total_shares")
      .eq("id", id).single(),
    supabase.from("lottery_booklets").select("campaign_id, seller_id, from_number, to_number").eq("id", bookletId).single(),
  ]);
  if (!camp || !b || b.campaign_id !== id) return NextResponse.json({ error: "Talonario no encontrado" }, { status: 404 });
  const c = camp;
  const { data: seller } = await supabase.from("member_directory").select("full_name").eq("id", b.seller_id).single();
  const sellerName = seller?.full_name ?? "";

  const raffle = c.kind === "raffle";
  const width = String(c.total_shares).length;
  const pad = (n: number) => String(n).padStart(width, "0");
  const publicUrl = raffle && c.public_enabled && c.public_slug ? publicRaffleUrl(c.public_slug) : null;
  // Fecha corta («22 de diciembre de 2026»): la larga con el día de la semana no cabe en la papeleta
  const drawDay = c.draw_date
    ? new Date(`${c.draw_date}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : null;
  const draw = drawDay ? `Sorteo: ${drawDay}` : raffle ? "Fecha del sorteo: te avisaremos" : c.draw_type;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Papeletas ${c.name} ${b.from_number}-${b.to_number}`);
  pdf.setAuthor("Rayo Vallecañas");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const crest = await pdf.embedPng(await readFile(path.join(process.cwd(), "public", "escudo.png")));
  const qr = publicUrl
    ? await pdf.embedPng(await QRCode.toBuffer(publicUrl, { margin: 0, width: 240, color: { dark: "#121212", light: "#ffffff" } }))
    : null;

  let page: PDFPage | null = null;
  const total = b.to_number - b.from_number + 1;
  for (let i = 0; i < total; i++) {
    const slot = i % (COLS * ROWS);
    if (slot === 0) page = pdf.addPage([PAGE_W, PAGE_H]);
    const col = slot % COLS, row = Math.floor(slot / COLS);
    const x = MARGIN + col * CELL_W;
    const y = PAGE_H - MARGIN - (row + 1) * CELL_H;
    drawTicket(page!, { x, y, n: b.from_number + i });
  }

  function drawTicket(p: PDFPage, { x, y, n }: { x: number; y: number; n: number }) {
    const num = pad(n);
    // Líneas de corte
    const cut = { thickness: 0.5, color: rgb(0.75, 0.75, 0.75), dashArray: [3, 3] };
    p.drawRectangle({ x, y, width: CELL_W, height: CELL_H, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.5, borderDashArray: [3, 3] });
    p.drawLine({ start: { x: x + STUB_W, y: y + 6 }, end: { x: x + STUB_W, y: y + CELL_H - 6 }, ...cut });

    // --- Matriz (se queda el vendedor) ---
    const sx = x + 8, sw = STUB_W - 16;
    p.drawText("MATRIZ", { x: sx, y: y + CELL_H - 18, size: 6.5, font: bold, color: GRIS });
    p.drawText(raffle ? "Nº" : "Particip.", { x: sx, y: y + CELL_H - 36, size: 7, font, color: GRIS });
    let ns = 18;
    while (ns > 9 && bold.widthOfTextAtSize(num, ns) > sw) ns -= 1;
    p.drawText(num, { x: sx, y: y + CELL_H - 56, size: ns, font: bold, color: NEGRO });
    const lineAt = (label: string, ly: number) => {
      p.drawText(label, { x: sx, y: ly + 3, size: 6.5, font, color: GRIS });
      p.drawLine({ start: { x: sx, y: ly - 9 }, end: { x: sx + sw, y: ly - 9 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
    };
    lineAt("Nombre", y + CELL_H - 80);
    lineAt("Teléfono", y + CELL_H - 108);
    p.drawText(fit(euros(c.price_cents), bold, 9, sw), { x: sx, y: y + 26, size: 9, font: bold, color: NEGRO });
    if (sellerName) p.drawText(fit(sellerName, font, 6.5, sw), { x: sx, y: y + 12, size: 6.5, font, color: GRIS });

    // --- Papeleta del comprador ---
    const tx = x + STUB_W, tw = CELL_W - STUB_W;
    p.drawRectangle({ x: tx + 1, y: y + CELL_H - 34, width: tw - 2, height: 33, color: NEGRO });
    p.drawRectangle({ x: tx + 1, y: y + CELL_H - 37, width: tw - 2, height: 3, color: ROJO });
    p.drawImage(crest, { x: tx + 8, y: y + CELL_H - 31, width: 23, height: 27 });
    p.drawText("RAYO VALLECAÑAS", { x: tx + 37, y: y + CELL_H - 16, size: 10.5, font: bold, color: BLANCO });
    p.drawText(fit(c.name.toUpperCase(), font, 7, tw - 45), { x: tx + 37, y: y + CELL_H - 27, size: 7, font, color: DORADO });

    const qrSize = qr ? 50 : 0;
    const textW = tw - 16 - (qr ? qrSize + 8 : 0);
    const bx = tx + 8;
    // Número grande
    p.drawText(raffle ? "NÚMERO" : `LOTERÍA Nº ${c.lottery_number ?? ""}`, { x: bx, y: y + CELL_H - 52, size: 7, font: bold, color: GRIS });
    let size = raffle ? 34 : 26;
    const big = raffle ? num : `Particip. ${num}`;
    while (size > 12 && bold.widthOfTextAtSize(big, size) > textW) size -= 1;
    p.drawText(big, { x: bx, y: y + CELL_H - 52 - size, size, font: bold, color: ROJO });

    let ty = y + CELL_H - 60 - size - 6;
    const line = (text: string, f: PDFFont, s: number, color = NEGRO) => {
      p.drawText(fit(text, f, s, textW), { x: bx, y: ty, size: s, font: f, color });
      ty -= s + 3.5;
    };
    if (raffle && c.prize_text) {
      // El premio puede ocupar dos líneas
      const words = clean(`Premio: ${c.prize_text}`).split(/\s+/);
      let first = "";
      while (words.length && bold.widthOfTextAtSize(`${first} ${words[0]}`.trim(), 7.5) <= textW) first = `${first} ${words.shift()}`.trim();
      line(first, bold, 7.5);
      if (words.length) line(words.join(" "), bold, 7.5);
    }
    if (!raffle && c.played_cents) line(`Juega ${euros(c.played_cents)}${c.donation_cents ? ` · donativo ${euros(c.donation_cents)}` : ""}`, font, 7.5);
    line(draw, font, 7.5);
    line(`Precio: ${euros(c.price_cents)}`, bold, 8);

    if (qr) {
      p.drawImage(qr, { x: tx + tw - 8 - qrSize, y: y + 22, width: qrSize, height: qrSize });
      const lab = "Comprueba tu número";
      p.drawText(lab, { x: tx + tw - 8 - qrSize / 2 - font.widthOfTextAtSize(lab, 5.5) / 2, y: y + 14, size: 5.5, font, color: GRIS });
    }
    p.drawText(fit(sellerName ? `Vendida en ${sellerName}. ¡Gracias!` : "¡Gracias por apoyar al equipo!", font, 6.5, tw - 16 - (qr ? qrSize + 8 : 0)),
      { x: bx, y: y + 12, size: 6.5, font, color: GRIS });
    p.drawRectangle({ x: tx + 1, y: y + 1, width: (tw - 2) / 2, height: 3, color: ROJO });
    p.drawRectangle({ x: tx + 1 + (tw - 2) / 2, y: y + 1, width: (tw - 2) / 2, height: 3, color: DORADO });
  }

  const bytes = await pdf.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="papeletas-${b.from_number}-${b.to_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
