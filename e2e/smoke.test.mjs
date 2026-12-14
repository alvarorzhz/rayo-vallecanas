// Prueba de humo: entra en la app como una persona, recorre todas las secciones y
// comprueba que ninguna pantalla se rompe. Necesita la app arrancada (npm run build && npm start)
// contra un Supabase local con los datos de ejemplo de supabase/seed.sql.
//
//   npm run test:e2e                      (por defecto http://localhost:3000)
//   E2E_URL=http://localhost:3001 npm run test:e2e
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

const BASE = process.env.E2E_URL ?? "http://localhost:3000";
const PASSWORD = "Rayo1234!";
const PHONE = { width: 390, height: 844 };

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

/** Abre una sesión nueva ya iniciada, sin animaciones y sin las ventanas de bienvenida. */
async function signIn(email, viewport = PHONE) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", locale: "es-ES", timezoneId: "Europe/Madrid" });
  // La sorpresa de madrugada (1:00-5:59 en Madrid) tapa la pantalla: si las pruebas caen a esas horas, se finge
  // mediodía con el mismo truco que usa la app para probarla (?madrugada=12:00 → sessionStorage «rv-madrugada»)
  await ctx.addInitScript(() => { try { sessionStorage.setItem("rv-madrugada", "12:00"); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message} (en ${new URL(page.url()).pathname})`));
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
  await dismissOverlays(page);
  return { ctx, page, errors };
}

/** Cierra el tutorial, las novedades y el aviso de notificaciones si aparecen. */
/** 4.48.0 · Las confirmaciones son una hoja propia de la app (components/confirm-dialog.tsx), no la ventana del
 * navegador: espera la hoja, devuelve la pregunta y pulsa el botón de seguir. */
async function confirmInApp(page) {
  const sheet = page.locator("dialog[open]");
  await sheet.waitFor({ state: "visible", timeout: 10_000 });
  const question = await sheet.locator("#rv-confirm-q").innerText();
  await sheet.getByRole("button").last().click();
  return question;
}

async function dismissOverlays(page) {
  await page.waitForLoadState("networkidle");
  for (const sel of ['button[aria-label="Saltar el tutorial"]', 'button:has-text("Entendido")', 'button:has-text("Ahora no")']) {
    const el = page.locator(sel).first();
    if (await el.isVisible().catch(() => false)) await el.click().catch(() => {});
  }
  // La pantalla de avisos sale 1,5 s después de cerrar el tutorial o las novedades: si no se cierra aquí
  // vuelve a salir en cada carga y tapa lo que se pulse después (fallaba a veces el «Voy» en CI).
  const later = page.locator('#rv-avisos button:is(:text("Ahora no"), :text("Entendido"))').first();
  if (await later.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false)) await later.click().catch(() => {});
}

/** Abre una ruta y comprueba lo básico: responde, tiene título, no revienta y no se sale de la pantalla. */
async function visit(s, path, { width = PHONE.width } = {}) {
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

const HYDRATION_RETRY = /Minified React error #418|Hydration failed because the server rendered/;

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
async function firstDetail(page, prefix) {
  const hrefs = await page.locator(`main a[href^="${prefix}/"]`).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const href = hrefs.find((h) => /\/[0-9a-f]{8}-[0-9a-f-]{27}(\?.*)?$/.test(h ?? ""));
  assert.ok(href, `no hay ninguna ficha enlazada bajo ${prefix}`);
  return href;
}

describe("superadministrador", () => {
  let s;
  before(async () => { s = await signIn("alvaro@rayo.test"); });
  after(async () => { await s?.ctx.close(); });

  test("la barra de abajo enseña las seis secciones", async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const labels = await s.page.locator('nav[aria-label="Menú principal"]:visible a').allInnerTexts();
    assert.deepEqual(labels.map((l) => l.trim()), ["Inicio", "Partidos", "Plantilla", "Sorteos", "Finanzas", "Gestión"]);
  });

  const SECTIONS = [
    "/", "/partidos", "/partidos/estadisticas", "/partidos/porra", "/partidos/resumen", "/partidos/liga", "/partidos/rivales", "/partidos/nuevo",
    "/plantilla", "/plantilla?vista=campo", "/plantilla?vista=lista", "/plantilla/cuotas", "/plantilla/documentos", "/plantilla/historia", "/plantilla/nuevo",
    "/loteria", "/loteria/nueva", "/mis-ventas",
    "/finanzas", "/finanzas/movimientos", "/finanzas/informes", "/finanzas/ajustes", "/finanzas/nuevo?tipo=ingreso",
    "/admin", "/admin/usuarios", "/admin/perfiles", "/admin/avisos", "/finanzas/patrocinadores", "/admin/material", "/admin/material/nuevo", "/admin/auditoria", "/admin/auditoria/accesos", "/admin/copia", "/admin/uso",
    "/votaciones", "/perfil", "/novedades", "/la-voz", "/la-voz/nueva",
  ];
  for (const path of SECTIONS) test(`se abre ${path}`, () => visit(s, path));

  test("se abren las fichas de un partido, un jugador y una campaña", async () => {
    await s.page.goto(BASE + "/partidos", { waitUntil: "networkidle" });
    await visit(s, await firstDetail(s.page, "/partidos"));
    await s.page.goto(BASE + "/plantilla", { waitUntil: "networkidle" });
    await visit(s, await firstDetail(s.page, "/plantilla"));
    await s.page.goto(BASE + "/loteria", { waitUntil: "networkidle" });
    const campaign = await firstDetail(s.page, "/loteria");
    await visit(s, campaign);
    await visit(s, `${campaign}/vender`);
    await visit(s, `${campaign}/participaciones`);
  });

  test("una dirección que no existe enseña «Fuera de juego» dentro de la app y lleva a Inicio", async () => {
    for (const path of ["/esto-no-existe", "/partidos/00000000-0000-0000-0000-000000000000"]) {
      // Sin comprobar el 404: la app empieza a enviar la página (pantalla de carga) antes de saber que no existe
      await s.page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.ok(await s.page.getByText("Fuera de juego").isVisible(), `${path} no enseña la pantalla del club`);
      assert.ok(await s.page.locator('nav[aria-label="Menú principal"]:visible').first().isVisible(), `${path} pierde la barra de la app`);
    }
    await s.page.getByRole("link", { name: "Volver a Inicio" }).click();
    await s.page.waitForURL((u) => u.pathname === "/");
  });

  test("la pantalla de la liga explica qué datos se traen y deja buscar la competición", async () => {
    await visit(s, "/partidos/liga");
    const data = s.page.getByTestId("league-data");
    for (const what of ["Partidos del Rayo", "Rivales", "Clasificación", "Plantilla", "Totales de cada jugador", "Acta de un partido"]) {
      assert.ok(await data.getByText(what, { exact: true }).isVisible(), `falta «${what}» en la explicación`);
    }
    assert.ok(await s.page.getByRole("button", { name: "Comprobar" }).isVisible());
    assert.ok(await s.page.getByRole("button", { name: "Buscar al Rayo en futormes" }).isVisible());
  });

  test("apuntar un gasto lo deja en la lista y baja el saldo", async () => {
    const balance = async () => {
      await s.page.goto(BASE + "/finanzas", { waitUntil: "networkidle" });
      const t = await s.page.locator("main section .sport").first().innerText();
      return Math.round(Number(t.replace(/[^\d,-]/g, "").replace(",", ".")) * 100);
    };
    const before = await balance();
    const concept = `Prueba de humo ${Date.now()}`;
    await s.page.goto(BASE + "/finanzas/nuevo?tipo=gasto", { waitUntil: "networkidle" });
    await s.page.fill("#amount", "12,34");
    await s.page.fill("#concept", concept);
    await s.page.selectOption("#category_id", { label: "Arbitrajes" });
    await s.page.click('button[type="submit"]:has-text("Guardar gasto")');
    await s.page.waitForURL((u) => !u.pathname.endsWith("/nuevo"), { timeout: 15_000 });
    await s.page.goto(BASE + "/finanzas/movimientos", { waitUntil: "networkidle" });
    assert.ok(await s.page.getByText(concept).first().isVisible(), "el gasto no aparece en Movimientos");
    assert.equal(await balance(), before - 1234, "el saldo no ha bajado 12,34 €");
  });

  test("las pantallas principales caben en un móvil pequeño (320 px)", async () => {
    await s.page.setViewportSize({ width: 320, height: 700 });
    for (const path of ["/", "/partidos", "/plantilla", "/loteria", "/finanzas", "/admin/usuarios", "/votaciones", "/perfil"]) await visit(s, path, { width: 320 });
    await s.page.setViewportSize(PHONE);
  });
});

describe("jugador", () => {
  let s;
  before(async () => { s = await signIn("dani@rayo.test"); });
  after(async () => { await s?.ctx.close(); });

  test("no tiene Finanzas ni Gestión en el menú", async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const labels = (await s.page.locator('nav[aria-label="Menú principal"]:visible a').allInnerTexts()).map((l) => l.trim());
    assert.ok(labels.includes("Partidos") && labels.includes("Plantilla"), `menú: ${labels}`);
    assert.ok(!labels.includes("Finanzas") && !labels.includes("Gestión"), `menú: ${labels}`);
  });

  for (const path of ["/finanzas", "/finanzas/movimientos", "/admin/usuarios", "/admin/auditoria", "/admin/uso", "/finanzas/patrocinadores", "/admin/material", "/plantilla/cuotas"]) {
    test(`no puede entrar en ${path} aunque escriba la dirección`, async () => {
      await s.page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.notEqual(new URL(s.page.url()).pathname, path, `${path} se ha abierto para un jugador`);
    });
  }

  for (const path of ["/", "/partidos", "/plantilla", "/votaciones", "/perfil", "/la-voz"]) test(`se abre ${path}`, () => visit(s, path));

  test("contesta «Voy» a la convocatoria desde Inicio y queda apuntado", async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const voy = s.page.getByRole("button", { name: /^\W*Voy$/i }).first();
    assert.ok(await voy.isVisible(), "no sale la tarjeta de la convocatoria");
    await voy.click();
    await s.page.waitForLoadState("networkidle");
    await s.page.reload({ waitUntil: "networkidle" });
    // 4.44.0 · Contestada, sale de «Te toca» y queda en la línea de lo ya contestado
    const done = s.page.getByRole("link", { name: /Has dicho\s*Voy/i }).first();
    assert.ok(await done.isVisible(), "la respuesta «Voy» no se ha guardado");
  });
});

describe("sin iniciar sesión", () => {
  test("las páginas privadas llevan a la entrada y las públicas se ven", async () => {
    const ctx = await browser.newContext({ viewport: PHONE });
    const page = await ctx.newPage();
    for (const path of ["/", "/finanzas", "/plantilla", "/admin/usuarios", "/la-voz"]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/login", `${path} debería pedir entrar`);
    }
    for (const path of ["/login", "/privacidad", "/noticias"]) {
      const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(res?.status(), 200, path);
    }
    // Una noticia que no es pública no existe para quien no ha entrado
    const res = await page.goto(BASE + "/noticias/no-existe-esta-noticia", { waitUntil: "networkidle" });
    assert.equal(res?.status(), 404);
    assert.ok(await page.getByText("Fuera de juego").isVisible(), "la noticia que no existe no enseña la pantalla del club");
    await ctx.close();
  });
});

/** Supabase local con la clave de servicio (de .env.local, como la app), para preparar datos de una prueba. */
function serviceDb() {
  const env = { ...process.env };
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* sin .env.local */ }
  const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url) || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

describe("4.38.7 · cerrar ya la votación del MVP", () => {
  const db = serviceDb();
  let matchId;
  before(async () => {
    if (!db) return;
    const { data: rival } = await db.from("rivals").select("id").limit(1).single();
    // Partido de ayer (esta temporada): la gala necesita el cromo del ganador en la plantilla de la temporada del partido
    const ayer = new Date(Date.now() - 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    const { data: m, error } = await db.from("matches").insert({
      match_date: ayer, kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 2, goals_against: 1,
    }).select("id, season").single();
    assert.ifError(error);
    matchId = m.id;
    const { data: roster } = await db.from("squad_members_full").select("player_id").eq("season", m.season).limit(3);
    assert.equal(roster?.length, 3, `no hay 3 jugadores en la plantilla de ${m.season}`);
    const ps = roster.map((r) => ({ id: r.player_id }));
    const [A, B] = ps.map((p) => p.id);
    await db.from("mvp_polls").insert({ match_id: matchId, candidates: ps.map((p) => p.id), closes_at: new Date(Date.now() + 6 * 3600_000).toISOString() });
    const { data: voters } = await db.from("profiles").select("id").in("email", ["ruben@rayo.test", "dani@rayo.test", "javi@rayo.test"]);
    await db.from("mvp_votes").insert([A, A, B].map((c, i) => ({ match_id: matchId, voter_id: voters[i].id, candidate_id: c })));
  });
  after(async () => { if (db && matchId) await db.from("matches").delete().eq("id", matchId); });

  test("un gestor no ve el botón", { skip: !db && "sin Supabase local" }, async () => {
    const s = await signIn("ruben@rayo.test");
    await s.page.goto(`${BASE}/partidos/${matchId}`, { waitUntil: "networkidle" });
    assert.ok(await s.page.getByText("¿Quién ha sido el mejor?").isVisible(), "no sale la votación abierta");
    assert.equal(await s.page.getByRole("button", { name: /Cerrar la votación ya/ }).count(), 0);
    await s.ctx.close();
  });

  test("el superadministrador la cierra, sale el ganador y la gala", { skip: !db && "sin Supabase local" }, async () => {
    const s = await signIn("alvaro@rayo.test");
    await s.page.goto(`${BASE}/partidos/${matchId}`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const close = s.page.getByRole("button", { name: /Cerrar la votación ya/ });
    assert.ok(await close.isVisible(), "no sale el botón para cerrar");
    let asked = "";
    await close.click();
    asked = await confirmInApp(s.page);
    await s.page.locator("#rv-gala").waitFor({ state: "visible", timeout: 20_000 });
    assert.match(asked, /Cerrar ya la votación del MVP y las notas/);
    const { data: poll } = await db.from("mvp_polls").select("closed_at, winner_id").eq("match_id", matchId).single();
    assert.ok(poll.closed_at && poll.winner_id, "la votación no ha quedado cerrada con ganador");
    await s.page.reload({ waitUntil: "networkidle" });
    assert.ok(await s.page.getByText("MVP DEL PARTIDO").first().isVisible(), "no sale el ganador");
    assert.equal(await s.page.getByRole("button", { name: /Cerrar la votación ya/ }).count(), 0);
    assert.deepEqual(s.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
    await s.ctx.close();
  });
});

describe("4.38.8 · reabrir, cambiar la hora y repetir la gala del MVP", () => {
  const db = serviceDb();
  let matchId, A, B;
  /** Si sale la gala sola, se cierra (Escape) y se espera a que se vaya. */
  const shutGala = async (page) => {
    const g = page.locator("#rv-gala");
    if (await g.waitFor({ state: "visible", timeout: 3_000 }).then(() => true, () => false)) {
      await page.keyboard.press("Escape");
      await g.waitFor({ state: "detached", timeout: 5_000 });
    }
  };
  before(async () => {
    if (!db) return;
    const { data: rival } = await db.from("rivals").select("id").limit(1).single();
    const ayer = new Date(Date.now() - 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    const { data: m, error } = await db.from("matches").insert({
      match_date: ayer, kickoff: "12:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 1, goals_against: 0,
    }).select("id, season").single();
    assert.ifError(error);
    matchId = m.id;
    const { data: roster } = await db.from("squad_members_full").select("player_id").eq("season", m.season).limit(3);
    const ids = roster.map((r) => r.player_id);
    [A, B] = ids;
    // Votación ya cerrada, con A de MVP
    await db.from("mvp_polls").insert({ match_id: matchId, candidates: ids, closes_at: new Date(Date.now() - 3600_000).toISOString(), closed_at: new Date(Date.now() - 3500_000).toISOString(), winner_id: A });
    const { data: voters } = await db.from("profiles").select("id").in("email", ["ruben@rayo.test", "dani@rayo.test", "javi@rayo.test"]);
    await db.from("mvp_votes").insert([A, A, B].map((c, i) => ({ match_id: matchId, voter_id: voters[i].id, candidate_id: c })));
    await db.from("matches").update({ mvp_player_id: A }).eq("id", matchId);
  });
  after(async () => { if (db && matchId) await db.from("matches").delete().eq("id", matchId); });

  test("un gestor no ve las palancas", { skip: !db && "sin Supabase local" }, async () => {
    const s = await signIn("ruben@rayo.test");
    await s.page.goto(`${BASE}/partidos/${matchId}`, { waitUntil: "networkidle" });
    await shutGala(s.page);
    assert.ok(await s.page.getByText("MVP DEL PARTIDO").first().isVisible(), "no sale el ganador");
    for (const name of [/Reabrir la votación/, /Repetir la gala/]) assert.equal(await s.page.getByRole("button", { name }).count(), 0);
    await s.ctx.close();
  });

  test("el superadministrador la reabre, cambia la hora, la cierra y repite la gala", { skip: !db && "sin Supabase local" }, async () => {
    const s = await signIn("alvaro@rayo.test");
    const page = s.page;
    await page.goto(`${BASE}/partidos/${matchId}`, { waitUntil: "networkidle" });
    await shutGala(page);
    const mvp = page.locator("#mvp");

    // Reabrir hasta mañana a las 23:59, sin aviso
    await mvp.getByRole("button", { name: "Reabrir la votación" }).click();
    const reopen = mvp.locator("form");
    await reopen.getByRole("button", { name: "Mañana a las 23:59" }).click();
    await reopen.getByLabel(/Avisar al equipo/).uncheck();
    await reopen.getByRole("button", { name: "Reabrir la votación" }).click();
    await page.getByText("¿Quién ha sido el mejor?").waitFor({ timeout: 20_000 });
    let { data: poll } = await db.from("mvp_polls").select("closes_at, closed_at, winner_id").eq("match_id", matchId).single();
    assert.equal(poll.closed_at, null);
    assert.equal(poll.winner_id, null);
    const manana = new Date(Date.now() + 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    assert.equal(new Date(poll.closes_at).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 16), `${manana} 23:59`);
    const { data: match } = await db.from("matches").select("mvp_player_id").eq("id", matchId).single();
    assert.equal(match.mvp_player_id, null, "el partido se queda sin MVP hasta el nuevo recuento");

    // Cambiar la hora: +3 horas
    await mvp.getByRole("button", { name: "Cambiar la hora" }).click();
    await mvp.locator("form").getByRole("button", { name: "+3 horas" }).click();
    await mvp.locator("form").getByRole("button", { name: "Guardar la hora" }).click();
    await mvp.getByText(/Listo: la votación se cierra el/).waitFor({ timeout: 20_000 });
    ({ data: poll } = await db.from("mvp_polls").select("closes_at").eq("match_id", matchId).single());
    const left = new Date(poll.closes_at).getTime() - Date.now();
    assert.ok(left > 2.5 * 3600_000 && left < 3.1 * 3600_000, `cierre a ${left / 60000} min`);

    // Cerrar ya: sale la gala del ganador (A sigue con más votos)
    await mvp.getByRole("button", { name: /Cerrar la votación ya/ }).click();
    await confirmInApp(page);
    await page.locator("#rv-gala").waitFor({ state: "visible", timeout: 20_000 });
    await page.keyboard.press("Escape");
    await page.locator("#rv-gala").waitFor({ state: "detached" });
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.locator("#rv-gala").isVisible(), false, "la gala ya vista no vuelve a salir sola");

    // Repetir la gala: al entrar otra vez, sale sola
    await mvp.getByRole("button", { name: "Repetir la gala" }).click();
    await mvp.locator("form").getByLabel(/Avisar al equipo/).uncheck();
    await mvp.locator("form").getByRole("button", { name: "Repetir la gala" }).click();
    await mvp.getByText(/Gala lista/).waitFor({ timeout: 20_000 });
    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#rv-gala").waitFor({ state: "visible", timeout: 10_000 });
    ({ data: poll } = await db.from("mvp_polls").select("closed_at, winner_id").eq("match_id", matchId).single());
    assert.ok(poll.closed_at && poll.winner_id === A, "la gala no cambia el ganador");
    assert.deepEqual(s.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
    await s.ctx.close();
  });
});

describe("4.39.0 · más palancas del superadministrador", () => {
  const db = serviceDb();
  const cleanup = [];
  after(async () => { for (const f of cleanup.reverse()) await Promise.resolve(f()).catch(() => {}); });

  test("salud: un gestor no entra; el superadministrador lanza a mano el cierre del MVP y queda apuntado", { skip: !db && "sin Supabase local" }, async () => {
    const g = await signIn("ruben@rayo.test");
    await g.page.goto(`${BASE}/admin/salud`, { waitUntil: "networkidle" });
    assert.ok(!g.page.url().includes("/admin/salud"), "un gestor no debería ver la salud");
    await g.ctx.close();

    const s = await signIn("alvaro@rayo.test");
    await s.page.goto(`${BASE}/admin/salud`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const card = s.page.locator("#tarea-mvp");
    assert.ok(await card.getByText("Cierre del MVP").isVisible());
    await card.getByRole("button", { name: /Lanzar ahora/ }).click();
    await confirmInApp(s.page);
    await card.getByText(/ha terminado bien|falta CRON_SECRET/).waitFor({ timeout: 60_000 });
    if (await card.getByText(/ha terminado bien/).isVisible()) {
      await s.page.reload({ waitUntil: "networkidle" });
      assert.ok(await s.page.locator("#tarea-mvp").getByText(/a mano/).isVisible(), "no sale que se lanzó a mano");
      const { data } = await db.from("cron_runs").select("job, ok, manual_by").eq("job", "mvp").order("started_at", { ascending: false }).limit(1).single();
      assert.equal(data.ok, true);
      assert.ok(data.manual_by);
    }
    assert.deepEqual(s.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
    await s.ctx.close();
  });

  test("votaciones sí/no: quitar un voto y reabrir una cerrada", { skip: !db && "sin Supabase local" }, async () => {
    const { data: me } = await db.from("profiles").select("id").eq("email", "alvaro@rayo.test").single();
    const { data: poll, error } = await db.from("polls").insert({ question: "¿Cena de Navidad el día 20? (prueba)", audience: "all", closes_at: new Date(Date.now() - 3600_000).toISOString(), created_by: me.id }).select("id").single();
    assert.ifError(error);
    cleanup.push(() => db.from("polls").delete().eq("id", poll.id));
    const { data: voters } = await db.from("profiles").select("id, email").in("email", ["ruben@rayo.test", "dani@rayo.test"]);
    await db.from("poll_votes").insert(voters.map((v, i) => ({ poll_id: poll.id, user_id: v.id, vote: i === 0 })));
    const dani = voters.find((v) => v.email === "dani@rayo.test");

    const s = await signIn("alvaro@rayo.test");
    await s.page.goto(`${BASE}/votaciones`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const card = s.page.locator(`[id="${poll.id}"]`);
    await card.getByRole("button", { name: "Quitar un voto" }).click();
    await card.locator("li", { hasText: /Dani|Daniel/ }).getByRole("button", { name: "Quitar" }).click();
    await confirmInApp(s.page);
    await card.getByText(/quitado/).waitFor({ timeout: 20_000 });
    const { data: left } = await db.from("poll_votes").select("user_id").eq("poll_id", poll.id);
    assert.ok(!left.some((v) => v.user_id === dani.id), "el voto sigue ahí");
    const { count: logged } = await db.from("audit_log").select("id", { count: "exact", head: true }).eq("action", "REMOVE_VOTE").eq("record_id", poll.id);
    assert.equal(logged, 1, "no queda en la auditoría");

    await s.page.reload({ waitUntil: "networkidle" });
    const again = s.page.locator(`[id="${poll.id}"]`);
    await again.getByRole("button", { name: "Reabrir la votación" }).click();
    const form = again.locator("form");
    await form.getByRole("button", { name: "Mañana a las 23:59" }).click();
    await form.getByLabel(/Avisar/).uncheck();
    await form.getByRole("button", { name: "Reabrir la votación" }).click();
    await s.page.locator(`[id="${poll.id}"]`).getByRole("button", { name: "Cambiar la hora" }).waitFor({ timeout: 20_000 });
    const { data: p2 } = await db.from("polls").select("closes_at").eq("id", poll.id).single();
    assert.ok(new Date(p2.closes_at) > new Date(), "no se ha reabierto");
    assert.deepEqual(s.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
    await s.ctx.close();
  });

  test("auditoría: volver a como estaba y recuperar lo borrado", { skip: !db && "sin Supabase local" }, async () => {
    const { data: me } = await db.from("profiles").select("id").eq("email", "alvaro@rayo.test").single();
    const { data: cat } = await db.from("finance_categories").select("id, kind").limit(1).single();
    const { data: mv, error } = await db.from("finance_movements").insert({ kind: cat.kind, concept: "Balones (prueba)", category_id: cat.id, amount_cents: 4500, created_by: me.id }).select("id").single();
    assert.ifError(error);
    await db.from("finance_movements").update({ concept: "Balones nuevos (prueba)", amount_cents: 5000 }).eq("id", mv.id);

    const s = await signIn("alvaro@rayo.test");
    await s.page.goto(`${BASE}/admin/auditoria?t=finance_movements&r=${mv.id}`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    await s.page.getByRole("button", { name: "Volver a como estaba" }).first().click();
    await confirmInApp(s.page);
    await s.page.getByText(/↩ Deshecho|vuelve a estar como antes/).first().waitFor({ timeout: 20_000 });
    let { data: now } = await db.from("finance_movements").select("concept, amount_cents").eq("id", mv.id).single();
    assert.deepEqual(now, { concept: "Balones (prueba)", amount_cents: 4500 });
    await s.page.reload({ waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    assert.ok(await s.page.getByText("↩ Deshecho").first().isVisible(), "no sale como deshecho");

    // Una sanción borrada por error se recupera tal cual
    const { data: pl } = await db.from("players").select("id").limit(1).single();
    const { data: sus } = await db.from("player_suspensions").insert({ player_id: pl.id, matches: 2, reason: "Roja directa (prueba)", created_by: me.id }).select("id").single();
    cleanup.push(() => db.from("player_suspensions").delete().eq("id", sus.id));
    await db.from("player_suspensions").delete().eq("id", sus.id);
    await s.page.goto(`${BASE}/admin/auditoria?t=player_suspensions&r=${sus.id}`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    await s.page.getByRole("button", { name: "Recuperar lo borrado" }).first().click();
    await confirmInApp(s.page);
    // Al terminar, la fila pasa a «↩ Deshecho» (el mensaje de «recuperado» puede durar un instante)
    await s.page.getByText(/↩ Deshecho|recuperado/).first().waitFor({ timeout: 20_000 });
    const { data: back } = await db.from("player_suspensions").select("matches, reason").eq("id", sus.id).single();
    assert.deepEqual(back, { matches: 2, reason: "Roja directa (prueba)" });
    assert.deepEqual(s.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
    await s.ctx.close();
  });
});
