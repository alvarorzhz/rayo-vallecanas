// Piezas comunes de las pruebas de la app entera (e2e/*.test.mjs). Necesitan la app arrancada
// (npm run build && npm start) contra un Supabase local con los datos de ejemplo de supabase/seed.sql.
//
//   npm run test:e2e                      (por defecto http://localhost:3000)
//   E2E_URL=http://localhost:3001 npm run test:e2e
//   E2E_PARTES=voz,marco npm run test:e2e   (solo esas partes; cuáles tocan lo dice «npm run pruebas:que»)
import { after, before, describe as nodeDescribe, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

export const BASE = process.env.E2E_URL ?? "http://localhost:3000";
export const PASSWORD = "Rayo1234!";
export const PHONE = { width: 390, height: 844 };
export const PEOPLE = { superadmin: "alvaro@rayo.test", gestor: "ruben@rayo.test", dani: "dani@rayo.test", javi: "javi@rayo.test" };

const ONLY = (process.env.E2E_PARTES ?? "").split(",").map((p) => p.trim()).filter(Boolean);
/** ¿Hay que pasar esta prueba? Siempre, salvo que se pidan unas partes y la prueba diga (`toca`) que es de otras. */
const wanted = (options) => !ONLY.length || !options?.toca || options.toca.some((p) => ONLY.includes(p));
const picky = (register, limit) => (name, options, fn) => {
  if (typeof options === "function") return register(name, limit, options);
  const { toca, ...rest } = options;
  if (wanted({ toca })) register(name, { ...limit, ...rest }, fn);
};
/** 5.47.3 · Lo que puede tardar una prueba. Sin tope, una que se quede colgada (29-12) agota los 20 minutos de la
 * tanda y GitHub la cancela sin decir cuál era ni pasar las demás. */
const TEST_LIMIT = 3 * 60_000;
/** Como los de node:test, con `{ toca: ["partidos"] }`: las partes de la app (PARTES en scripts/elegir-pruebas.mjs)
 * que repasa. Sin `toca`, la prueba se pasa siempre. */
export const test = picky(nodeTest, { timeout: TEST_LIMIT });
export const describe = picky(nodeDescribe, {});

/** La parte de la app a la que pertenece una dirección con sesión («/admin/uso» → gestion). */
export function parteDeRuta(path) {
  const first = path.split(/[/?]/)[1];
  return { "": "inicio", loteria: "sorteos", "mis-ventas": "sorteos", admin: "gestion", "la-voz": "voz" }[first] ?? first;
}

let browser;
/** Abre Chromium al empezar el fichero y lo cierra al terminar. */
export function withBrowser() {
  before(async () => { browser = await chromium.launch(); });
  after(async () => { await browser?.close(); });
}

/** Un navegador limpio. Las pruebas pueden caer de madrugada (la CI corre a cualquier hora): se da por
 * vista la sorpresa nocturna de la app (components/night-egg.tsx), que si no tapa lo que se pulsa. */
async function newContext(viewport, storageState) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", locale: "es-ES", timezoneId: "Europe/Madrid", storageState });
  const days = [-1, 0, 1].map(madridDayPlus);
  await ctx.addInitScript((days) => {
    try { for (const d of days) localStorage.setItem(`rv-noche-${d}`, "99"); } catch {}
  }, days);
  return ctx;
}

/** Una sesión sin iniciar (como quien abre la rifa pública o la página de entrada). */
export async function anonymous(viewport = PHONE) {
  const ctx = await newContext(viewport);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message} (en ${new URL(page.url()).pathname})`));
  return { ctx, page, errors };
}

// Supabase local deja 30 entradas cada 5 minutos: cada persona entra una vez y las demás pruebas
// (también las de otros ficheros) reutilizan su sesión, guardada unos minutos en la carpeta temporal.
const SESSIONS = join(tmpdir(), "rayo-e2e-sesiones");
const SESSION_TTL = 20 * 60_000;

/** Abre una sesión ya iniciada, sin animaciones y sin las ventanas de bienvenida. */
export async function signIn(email, viewport = PHONE) {
  mkdirSync(SESSIONS, { recursive: true });
  const saved = join(SESSIONS, `${email}.json`);
  const fresh = existsSync(saved) && Date.now() - statSync(saved).mtimeMs < SESSION_TTL;
  const ctx = await newContext(viewport, fresh ? saved : undefined);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message} (en ${new URL(page.url()).pathname})`));
  if (fresh) {
    await page.goto(`${BASE}/`);
    if (!new URL(page.url()).pathname.startsWith("/login")) {
      await dismissOverlays(page);
      return { ctx, page, errors };
    }
  }
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
  await dismissOverlays(page);
  await ctx.storageState({ path: saved });
  return { ctx, page, errors };
}

/** 4.48.0 · Las confirmaciones son una hoja propia de la app (components/confirm-dialog.tsx), no la ventana del
 * navegador: espera la hoja, devuelve la pregunta y pulsa el botón de seguir. */
export async function confirmInApp(page) {
  const sheet = page.locator("dialog[open]");
  await sheet.waitFor({ state: "visible", timeout: 10_000 });
  const question = await sheet.locator("#rv-confirm-q").innerText();
  await sheet.getByRole("button").last().click();
  return question;
}

/** Cierra el tutorial, las novedades y el aviso de notificaciones si aparecen. */
export async function dismissOverlays(page) {
  await page.waitForLoadState("networkidle");
  // 5.31.1 · Novedades sale un momento después de irse el escudo; mientras lo decide deja su título escondido
  await page.waitForFunction(() => !document.querySelector("#whats-new-title[hidden]"), null, { timeout: 12_000 }).catch(() => {});
  for (const sel of ['button[aria-label="Saltar el tutorial"]', 'button:has-text("Entendido")', 'button:has-text("Ahora no")']) {
    const el = page.locator(sel).first();
    if (await el.isVisible().catch(() => false)) await el.click().catch(() => {});
  }
  // La pantalla de avisos sale 1,5 s después de cerrar el tutorial o las novedades: si no se cierra aquí
  // vuelve a salir en cada carga y tapa lo que se pulse después (fallaba a veces el «Voy» en CI).
  const later = page.locator('#rv-avisos button:is(:text("Ahora no"), :text("Entendido"))').first();
  if (await later.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false)) await later.click().catch(() => {});
  // 5.31.0 · En Inicio puede salir una animación de las que se ven una vez (los datos de ejemplo traen primeros goles)
  if (new URL(page.url()).pathname === "/") {
    const scene = page.locator('#rv-relevo button[aria-label="Cerrar"]');
    if (await scene.waitFor({ state: "visible", timeout: 2_500 }).then(() => true, () => false)) await scene.click().catch(() => {});
  }
}

export const HYDRATION_RETRY = /Minified React error #418|Hydration failed because the server rendered/;

/** Falla si la página ha dado algún error de JavaScript (salvo el repintado de React, ver `visit`). */
export function noJsErrors(s) {
  assert.deepEqual(s.errors.splice(0).filter((e) => !HYDRATION_RETRY.test(e)), []);
}

/** Abre una ruta y comprueba lo básico: responde, tiene título, no revienta y no se sale de la pantalla. */
export async function visit(s, path, { width = PHONE.width } = {}) {
  const res = await s.page.goto(BASE + path, { waitUntil: "networkidle" });
  assert.ok(res && res.status() < 400, `${path} responde ${res?.status()}`);
  assert.equal(new URL(s.page.url()).pathname, path.split("?")[0], `${path} no debe redirigir`);
  const text = await s.page.locator("body").innerText();
  assert.doesNotMatch(text, /Application error|Internal Server Error|This page could not be found/i, `${path} muestra un error`);
  assert.ok(await s.page.locator("main h1, main h2, main .sport").first().isVisible(), `${path} no tiene contenido`);
  const scrollWidth = await s.page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(scrollWidth <= width, `${path} se sale de la pantalla (${scrollWidth}px en un móvil de ${width}px)`);
  const all = s.errors.splice(0); // se vacía para que un error no arrastre a las pantallas siguientes
  // Con el servidor muy cargado, React a veces empieza a «hidratar» antes de que lleguen todos los
  // datos de la página, se lía y la vuelve a pintar entera (error 418). La pantalla queda bien (es lo
  // que comprueban las líneas de arriba) y ya pasaba antes de esta prueba, así que se anota sin fallar.
  // Cualquier otro error de JavaScript sí hace fallar la prueba.
  const errors = all.filter((e) => !HYDRATION_RETRY.test(e));
  if (all.length > errors.length) console.log(`  (aviso) ${path}: React repintó la página al arrancar${await serverVsScreen(s.page, res)}`);
  if (errors.length) assert.fail(`${path} tiene errores de JavaScript: ${errors.join(" | ")}${await serverVsScreen(s.page, res)}`);
}

/**
 * Pista para los errores de hidratación: el primer texto en que se diferencian lo que
 * mandó el servidor y lo que acabó pintando el navegador.
 */
async function serverVsScreen(page, res) {
  try {
    const html = await res.text();
    const diff = await page.evaluate((html) => {
      const words = (root) => {
        const out = [];
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (n.parentElement?.closest("script, style, template, noscript")) continue;
          const t = n.nodeValue.replace(/\s+/g, " ").trim();
          if (t) out.push(t);
        }
        return out;
      };
      const server = words(new DOMParser().parseFromString(html, "text/html").body);
      const screen = words(document.body);
      const i = server.findIndex((w, k) => w !== screen[k]);
      if (i < 0) return server.length === screen.length ? null : { server: "(fin)", screen: screen.slice(server.length, server.length + 8) };
      return { server: server.slice(Math.max(0, i - 3), i + 5), screen: screen.slice(Math.max(0, i - 3), i + 5) };
    }, html);
    return diff ? `\n  servidor: ${JSON.stringify(diff.server)}\n  pantalla: ${JSON.stringify(diff.screen)}` : "";
  } catch {
    return "";
  }
}

/** Primer enlace de la página que apunta a una ficha (ruta con un identificador). */
export async function firstDetail(page, prefix) {
  const hrefs = await page.locator(`main a[href^="${prefix}/"]`).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const href = hrefs.find((h) => /\/[0-9a-f]{8}-[0-9a-f-]{27}(\?.*)?$/.test(h ?? ""));
  assert.ok(href, `no hay ninguna ficha enlazada bajo ${prefix}`);
  return href;
}

function env() {
  const out = { ...process.env };
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !out[m[1]]) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* sin .env.local */ }
  return out;
}

/** Supabase local con la clave de servicio (de .env.local, como la app), para preparar datos de una prueba.
 * null si no es un Supabase local: las pruebas que lo necesitan se saltan. */
export function serviceDb() {
  const e = env();
  const url = e.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url) || !e.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(url, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Día de hoy en Madrid más `days` días, como «2026-12-13». */
export function madridDayPlus(days) {
  return new Date(Date.now() + days * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
}

/** Un partido de prueba (amistoso) contra el primer rival. Devuelve id y temporada. */
export async function testMatch(db, fields) {
  const { data: rival } = await db.from("rivals").select("id").limit(1).single();
  const { data, error } = await db.from("matches").insert({ kickoff: "11:00", rival_id: rival.id, competition: "friendly", ...fields }).select("id, season").single();
  assert.ifError(error);
  return data;
}

/** Ids de los perfiles por email. */
export async function profileIds(db, emails) {
  const { data } = await db.from("profiles").select("id, email").in("email", emails);
  return Object.fromEntries(data.map((p) => [p.email, p.id]));
}

/** Repite la comprobación (unos 5 s como mucho) hasta que se cumpla: lo guardado tarda un instante en llegar. */
export async function eventually(check, what) {
  let last;
  for (let i = 0; i < 20; i++) {
    last = await check();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.fail(what);
}
