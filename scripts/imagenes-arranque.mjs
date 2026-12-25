// Hace las imágenes de arranque del iPhone (public/arranque) a partir de la pantalla del escudo de la app.
// Con la app arrancada:  node scripts/imagenes-arranque.mjs [http://localhost:3000]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import { IPHONES, startupFile } from "../src/lib/sistema/startup-images.ts";

const base = process.argv[2] ?? "http://localhost:3000";
const out = join(import.meta.dirname, "..", "public");
mkdirSync(join(out, "arranque"), { recursive: true });
const browser = await chromium.launch();
for (const [width, height, ratio] of IPHONES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
  await page.route("**/_next/static/**/*.js", (r) => r.abort()); // la app no arranca y el escudo se queda
  await page.goto(`${base}/login`, { waitUntil: "load" });
  // Quieta y como queda al terminar de entrar; la barra de carga la pone después la página
  await page.addStyleTag({ content: "#splash, #splash * { animation: none !important; transition: none !important } .splash-barra span { visibility: hidden }" });
  await page.evaluate(() => document.fonts.ready);
  const png = await page.locator("#splash").screenshot();
  await sharp(png).png({ palette: true, colours: 256, dither: 1, compressionLevel: 9 }).toFile(join(out, startupFile(width, height, ratio)));
  await page.close();
}
await browser.close();
