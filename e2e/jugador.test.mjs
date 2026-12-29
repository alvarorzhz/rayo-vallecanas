// Lo que hace un jugador: lo que no puede ver, la convocatoria, el MVP y las notas, y las votaciones.
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { seasonOf } from "../src/lib/comun/season.ts";
import { BASE, PEOPLE, dismissOverlays, eventually, madridDayPlus, noJsErrors, profileIds, serviceDb, signIn, testMatch, withBrowser, visit, describe, test, parteDeRuta } from "./helpers.mjs";

withBrowser();

/**
 * 5.47.2 · En Chrome, cerrar una pantalla mientras se guarda su copia puede dejar la caché sin contestar para siempre, y la
 * prueba siguiente se quedaba colgada hasta los 20 minutos. Antes de cerrarla, se espera a que esté guardada.
 */
const copySaved = (page) =>
  page.waitForFunction(async () => (await (await caches.open("rv-v2-pages")).match("/"))?.headers.get("x-rv-build") !== "vieja" && !!(await caches.match("/")), null, { timeout: 10_000, polling: 200 }).catch(() => {});

describe("jugador", () => {
  let s;
  before(async () => { s = await signIn("dani@rayo.test"); });
  after(async () => { await s?.ctx.close(); });

  test("no tiene Finanzas ni Gestión en el menú", { toca: ["gestion", "finanzas", "marco"] }, async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const labels = (await s.page.locator('nav[aria-label="Menú principal"]:visible a').allInnerTexts()).map((l) => l.trim());
    assert.ok(labels.includes("Partidos") && labels.includes("Plantilla"), `menú: ${labels}`);
    assert.ok(!labels.includes("Finanzas") && !labels.includes("Gestión"), `menú: ${labels}`);
  });

  for (const path of ["/finanzas", "/finanzas/movimientos", "/admin/usuarios", "/admin/auditoria", "/admin/uso", "/finanzas/patrocinadores", "/admin/material", "/plantilla/cuotas"]) {
    test(`no puede entrar en ${path} aunque escriba la dirección`, { toca: [parteDeRuta(path)] }, async () => {
      await s.page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.notEqual(new URL(s.page.url()).pathname, path, `${path} se ha abierto para un jugador`);
    });
  }

  for (const path of ["/", "/partidos", "/plantilla", "/votaciones", "/perfil", "/la-voz"]) test(`se abre ${path}`, { toca: [parteDeRuta(path), "estilos"] }, () => visit(s, path));

  test("5.44.0 · en Carnaval los cromos van disfrazados, con el mismo disfraz en la ficha, y al acabar se lo quitan", { toca: ["plantilla"] }, async () => {
    const disfraz = s.page.locator("main [data-disfraz]");
    await visit(s, "/plantilla");
    assert.equal(await disfraz.count(), 0, "fuera de Carnaval no hay disfraces");
    try {
      await s.ctx.addCookies([{ name: "rv-fiesta", value: "carnaval", url: BASE }]);
      await visit(s, "/plantilla");
      const cards = s.page.locator('main a[href^="/plantilla/"]').filter({ has: s.page.locator("[data-disfraz]") });
      assert.ok(await cards.count() > 1, "los cromos salen disfrazados");
      const key = await cards.first().locator("[data-disfraz]").getAttribute("data-disfraz");
      await visit(s, await cards.first().getAttribute("href"));
      assert.equal(await disfraz.first().getAttribute("data-disfraz"), key);
    } finally {
      await s.ctx.clearCookies({ name: "rv-fiesta" });
    }
    await visit(s, "/plantilla");
    assert.equal(await disfraz.count(), 0);
  });

  test("5.13.0 · el máximo goleador luce la Bota de oro en el cromo y en su ficha", { toca: ["plantilla"] }, async () => {
    await visit(s, "/plantilla");
    const boot = s.page.locator('a[href^="/plantilla/"]').filter({ has: s.page.getByRole("img", { name: "Bota de oro" }) });
    assert.equal(await boot.count(), 1, "la Bota de oro la luce uno solo");
    const href = await boot.getAttribute("href");
    await visit(s, href);
    const text = await s.page.locator("main").innerText();
    const goals = Number(text.match(/Máximo goleador de la temporada, con (\d+) goles/)?.[1]);
    const { data } = await serviceDb().from("squad_members_full").select("goals, season, status").eq("season", seasonOf()).neq("status", "left");
    assert.equal(goals, Math.max(...data.map((r) => r.goals)));
  });

  test("5.47.2 · si la recarga por versión nueva se pierde, la app la pide otra vez sola", { toca: ["marco", "novedades"] }, async () => {
    const page = await s.ctx.newPage();
    try {
      await page.goto(BASE + "/", { waitUntil: "networkidle" });
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload({ waitUntil: "networkidle" });
      const marked = await page.evaluate(async () => {
        const c = await caches.open("rv-v2-pages");
        const hit = await c.match("/");
        if (!hit) return false;
        const headers = new Headers(hit.headers);
        headers.set("x-rv-build", "vieja");
        await c.put("/", new Response(await hit.text(), { status: 200, headers }));
        return true;
      });
      assert.ok(marked, "la portada está guardada en el móvil");
      // La primera vez el servidor contesta, pero el navegador se queda en la página que tenía (un 204 hace justo eso)
      let asked = 0;
      await s.ctx.route(BASE + "/", async (route) => {
        const r = route.request();
        if (r.method() !== "GET" || r.headers()["x-rv-check"]) return route.continue().catch(() => {});
        if (++asked === 1) return route.fulfill({ status: 204 });
        return route.continue().catch(() => {});
      });
      await page.goto(BASE + "/");
      // Primero, que se haya vuelto a pedir: la copia vieja también está «lista» hasta que se sabe que hay versión nueva
      for (let i = 0; i < 44 && asked < 2; i++) await page.waitForTimeout(250);
      await page.waitForFunction(() => !window.__rvReloading && window.__rvReady && document.getElementById("splash")?.classList.contains("splash-gone"), null, { timeout: 11_000 });
      assert.equal(asked, 2, "se ha pedido dos veces, ni una más");
      assert.equal(await page.locator("#rv-atasco").count(), 0, "sin pantalla de error");
    } finally {
      await s.ctx.unroute(BASE + "/");
      await copySaved(page);
      await page.close();
    }
  });

  test("5.31.1 · al abrir con versión nueva no se ve la antigua: un solo escudo hasta la nueva", { toca: ["marco", "novedades"] }, async () => {
    const page = await s.ctx.newPage();
    try {
      await page.goto(BASE + "/", { waitUntil: "networkidle" });
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload({ waitUntil: "networkidle" });
      // La copia del móvil pasa a ser de «otra versión», y el servidor tarda en dar la página nueva
      const marked = await page.evaluate(async () => {
        const c = await caches.open("rv-v2-pages");
        const hit = await c.match("/");
        if (!hit) return false;
        const headers = new Headers(hit.headers);
        headers.set("x-rv-build", "vieja");
        await c.put("/", new Response(await hit.text(), { status: 200, headers }));
        localStorage.removeItem("e2e-escudo");
        sessionStorage.clear();
        return true;
      });
      assert.ok(marked, "la portada está guardada en el móvil");
      await s.ctx.route(BASE + "/", async (route) => {
        if (!route.request().headers()["x-rv-check"]) await new Promise((ok) => setTimeout(ok, 2500));
        await route.continue().catch(() => {});
      });
      // Apunta, página a página, si el escudo se ha ido
      await page.addInitScript(() => {
        const log = JSON.parse(localStorage.getItem("e2e-escudo") ?? "[]");
        const me = { fuera: false };
        log.push(me);
        const look = () => {
          const el = document.getElementById("splash");
          if (el && (el.classList.contains("splash-out") || el.classList.contains("splash-gone"))) me.fuera = true;
          localStorage.setItem("e2e-escudo", JSON.stringify(log));
          if (!me.fuera) requestAnimationFrame(look);
        };
        look();
      });
      await page.goto(BASE + "/");
      const log = () => page.evaluate(() => JSON.parse(localStorage.getItem("e2e-escudo") ?? "[]")).catch(() => []);
      let seen = [];
      for (let i = 0; i < 60 && !(seen.length === 2 && seen[1].fuera); i++) {
        await page.waitForTimeout(250);
        seen = await log();
      }
      assert.deepEqual(seen, [{ fuera: false }, { fuera: true }], "la copia vieja no se destapa; la nueva sí");
    } finally {
      await s.ctx.unroute(BASE + "/");
      await copySaved(page);
      await page.close();
    }
  });

  test("5.11.2 · el móvil no guarda como pantalla una redirección, un «no existe» ni un fallo", { toca: ["marco"] }, async () => {
    const saved = () => s.page.evaluate(async () => (await (await caches.open("rv-v2-pages")).keys()).map((r) => new URL(r.url).pathname));
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    await s.page.evaluate(() => navigator.serviceWorker.ready);
    await eventually(() => s.page.evaluate(() => !!navigator.serviceWorker.controller), "el service worker no toma el mando");
    const missing = "/plantilla/00000000-0000-4000-8000-000000000999";
    for (const path of ["/finanzas", missing, "/partidos"]) await s.page.goto(BASE + path, { waitUntil: "networkidle" });
    await eventually(async () => (await saved()).includes("/partidos"), "una pantalla buena no se guarda");
    assert.deepEqual((await saved()).filter((p) => p === "/finanzas" || p === missing), []);
    // Una copia mala de antes (o de un fallo que ya se arregló): se tira y se pide la pantalla de verdad
    await s.page.evaluate(async () => {
      const html = `<html><head></head><body>COPIA MALA<script>self.__next_f.push([1,"7:E{\\"digest\\":\\"123\\"}"])</script></body></html>`;
      await (await caches.open("rv-v2-pages")).put("/partidos", new Response(html, { headers: { "content-type": "text/html", date: new Date().toUTCString() } }));
    });
    await s.page.goto(BASE + "/partidos", { waitUntil: "networkidle" });
    assert.ok(!(await s.page.innerText("body")).includes("COPIA MALA"), "enseña la copia mala");
    await s.page.locator('nav[aria-label="Menú principal"]:visible').waitFor();
    noJsErrors(s);
  });

  test("Navidad: cambia la frase de su felicitación y prepara la imagen", { toca: ["inicio"] }, async () => {
    await s.page.goto(BASE + "/?fiesta=navidad", { waitUntil: "networkidle" });
    const card = s.page.locator("#felicitacion");
    const frase = card.locator('[aria-live="polite"]');
    const antes = await frase.innerText();
    await card.getByRole("button", { name: "Otra frase" }).click();
    assert.notEqual(await frase.innerText(), antes, "la frase no cambia");
    await card.getByRole("button", { name: "Ver y compartir" }).click();
    const img = s.page.getByRole("dialog", { name: "Tu felicitación de Navidad" }).locator("img");
    await img.waitFor({ state: "visible", timeout: 20_000 });
    await eventually(async () => (await img.evaluate((el) => el.naturalWidth)) === 1080, "la imagen no se dibuja");
    noJsErrors(s);
    // Fuera de esos dos días (y sin forzarla) ni tarjeta ni imagen
    await s.page.goto(BASE + "/?fiesta=off", { waitUntil: "networkidle" });
    if (!["12-24", "12-25"].includes(madridDayPlus(0).slice(5))) {
      assert.equal(await card.count(), 0, "la felicitación sale sin ser Navidad");
      assert.equal((await s.page.request.get(`${BASE}/api/felicitacion/0`)).status(), 404);
    }
  });

  test("5.19.0 · descarga su cromo desde su ficha, y en la de un compañero no sale el botón", { toca: ["plantilla"] }, async () => {
    await s.page.goto(BASE + "/plantilla", { waitUntil: "networkidle" });
    const { data } = await serviceDb().from("players").select("id, nickname, user_id");
    const me = data.find((p) => p.nickname === "Dani"), other = data.find((p) => p.nickname === "Javi");
    await s.page.goto(`${BASE}/plantilla/${me.id}`, { waitUntil: "networkidle" });
    await s.page.getByRole("button", { name: "Descargar mi cromo" }).click();
    const img = s.page.getByRole("dialog", { name: "Tu cromo" }).locator("img");
    await img.waitFor({ state: "visible", timeout: 20_000 });
    await eventually(async () => (await img.evaluate((el) => el.naturalWidth)) === 1080, "el cromo no se dibuja");
    await s.page.goto(`${BASE}/plantilla/${other.id}`, { waitUntil: "networkidle" });
    assert.equal(await s.page.getByRole("button", { name: "Descargar mi cromo" }).count(), 0);
    noJsErrors(s);
  });

  test("contesta «Voy» a la convocatoria desde Inicio y queda apuntado", { toca: ["inicio", "partidos"] }, async () => {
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

  // 5.0.2 · En Automático con el móvil en oscuro, la app va en oscuro; Protección de datos (pública) siempre en claro,
  // también si se llega desde la app sin recargar, y al volver atrás la app vuelve a oscuro.
  test("modo oscuro automático: la app en oscuro y Protección de datos en claro", { toca: ["estilos", "marco"] }, async () => {
    const dark = () => s.page.evaluate(() => document.documentElement.classList.contains("oscuro"));
    await s.page.emulateMedia({ colorScheme: "dark" });
    try {
      await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
      assert.ok(await dark(), "con el móvil en oscuro, la app no se pone oscura");
      await s.page.evaluate(() => { window.__sinRecargar = true; });
      await s.page.locator('a[href="/privacidad/equipo"]').first().click();
      await s.page.waitForURL(/\/privacidad\/equipo$/);
      await eventually(async () => !(await dark()), "Protección de datos sale en oscuro");
      assert.ok(await s.page.evaluate(() => window.__sinRecargar === true), "se ha recargado la página: la prueba no vale");
      await s.page.goBack();
      await s.page.waitForURL((u) => u.pathname === "/");
      await eventually(dark, "al volver a la app no vuelve el oscuro");
    } finally {
      await s.page.emulateMedia({ colorScheme: "light" });
    }
  });
});

// 5.6.0 · Sin hora puesta, la ficha lo dice y no cuenta horas ni segundos hacia un mediodía que nadie ha fijado
describe("jugador · partido sin hora", { toca: ["partidos"] }, () => {
  const db = serviceDb();
  test("la ficha dice «Hora por confirmar» y solo cuenta los días; con hora, vuelve la cuenta atrás", { skip: !db && "sin Supabase local" }, async () => {
    const s = await signIn(PEOPLE.dani);
    const m = await testMatch(db, { match_date: madridDayPlus(40), kickoff: null, is_home: true, status: "scheduled" });
    try {
      const timer = s.page.getByRole("timer");
      await visit(s, `/partidos/${m.id}`);
      assert.ok(await s.page.getByText("Hora por confirmar", { exact: true }).first().isVisible(), "la ficha no dice que falta la hora");
      assert.equal(await timer.count(), 0, "hay una cuenta atrás sin hora puesta");
      assert.ifError((await db.from("matches").update({ kickoff: "11:00" }).eq("id", m.id)).error);
      await visit(s, `/partidos/${m.id}`);
      assert.equal(await timer.count(), 1, "con hora no sale la cuenta atrás");
    } finally {
      await db.from("matches").delete().eq("id", m.id);
      await s.ctx.close();
    }
  });
});

describe("jugador · contesta, vota y puntúa", () => {
  const db = serviceDb();
  const skip = !db && "sin Supabase local";
  let s, ids, dani, javi;
  const cleanup = [];
  before(async () => {
    s = await signIn(PEOPLE.dani);
    if (!db) return;
    ids = await profileIds(db, [PEOPLE.superadmin, PEOPLE.gestor, PEOPLE.dani, PEOPLE.javi]);
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    dani = players.find((p) => p.nickname === "Dani").id;
    javi = players.find((p) => p.nickname === "Javi").id;
  });
  after(async () => {
    for (const f of cleanup.reverse()) await Promise.resolve(f()).catch(() => {});
    await s?.ctx.close();
  });

  test("5.31.0 · un fichaje tiene su bienvenida la primera vez que entra, y no vuelve a salir", { toca: ["inicio", "marco"], skip, timeout: 120_000 }, async () => {
    const { data: before } = await db.from("players").select("created_at").eq("id", dani).single();
    cleanup.push(() => db.from("players").update(before).eq("id", dani));
    await db.from("players").update({ created_at: new Date().toISOString() }).eq("id", dani);
    await db.auth.admin.updateUserById(ids[PEOPLE.dani], { user_metadata: { bienvenida: null } });
    const forget = () => s.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("rv-relevo")) localStorage.removeItem(k); });
    await s.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await forget();
    await s.page.reload({ waitUntil: "networkidle" });
    const show = s.page.locator("#rv-relevo");
    await show.getByRole("heading", { name: /Bienvenido/ }).waitFor({ timeout: 15_000 });
    // Al cerrarla se apunta en la cuenta y la respuesta trae la sesión renovada: recargar antes la perdía (fallaba a veces en CI)
    const noted = s.page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().postData()?.includes("escenas"), { timeout: 15_000 });
    await show.getByRole("button", { name: "¡Aúpa Rayo!" }).click();
    await show.waitFor({ state: "detached" });
    // `finished()` no tiene límite propio y es lo que parece dejar la CI colgada hasta los 20 minutos: se espera un poco
    // y se sigue; que ha quedado apuntado lo comprueba lo de abajo
    await Promise.race([(await noted).finished(), s.page.waitForTimeout(3_000)]);
    // Aunque el móvil lo olvide (o entre con otro), lo recuerda su cuenta
    await eventually(async () => (await db.auth.admin.getUserById(ids[PEOPLE.dani])).data.user?.user_metadata.bienvenida === "fichaje-1", "la cuenta no recuerda la bienvenida");
    await forget();
    await s.page.reload({ waitUntil: "networkidle" });
    await s.page.waitForTimeout(2500);
    assert.equal(await show.getByRole("heading", { name: /Bienvenido/ }).count(), 0, "la bienvenida sale otra vez");
    await dismissOverlays(s.page);
    noJsErrors(s);
  });

  test("contesta «No voy» con un comentario desde el partido", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(6), status: "scheduled", callup_published_at: new Date().toISOString() });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    await db.from("match_callups").insert([{ match_id: m.id, player_id: dani }, { match_id: m.id, player_id: javi }]);

    await s.page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const box = s.page.getByRole("group", { name: "¿Vas al partido?" });
    await s.page.fill("#reply-note", "Estoy de boda (prueba)");
    await box.getByRole("button", { name: /No voy/ }).click();
    await s.page.getByText("Anotado. ¡Otra vez será!").waitFor({ timeout: 15_000 });
    const { data: row } = await db.from("match_callups").select("reply, reply_note").eq("match_id", m.id).eq("player_id", dani).single();
    assert.deepEqual(row, { reply: "no", reply_note: "Estoy de boda (prueba)" });
    await s.page.reload({ waitUntil: "networkidle" });
    assert.ok(await s.page.getByText("Tu respuesta: no va").isVisible(), "la respuesta no se queda guardada al volver");
    assert.ok(await s.page.getByText("«Estoy de boda (prueba)»").isVisible(), "el comentario no sale en la lista");
    // 5.38.0 · La tarjeta va en otro sitio según el ancho, pero solo hay una
    const size = s.page.viewportSize();
    for (const width of [1280, 820, 390]) {
      await s.page.setViewportSize({ width, height: 844 });
      await s.page.waitForFunction(() => document.querySelectorAll("#reply-note").length === 1 && document.querySelector("#reply-note").checkVisibility(), null, { timeout: 5000 });
    }
    await s.page.setViewportSize(size);
    noJsErrors(s);
  });

  test("vota al MVP y pone notas a los compañeros, pero no a sí mismo", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "played", competition: "cup", goals_for: 1, goals_against: 0, report_saved_at: new Date().toISOString() });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: roster } = await db.from("squad_members_full").select("player_id").eq("season", m.season).not("player_id", "in", `(${dani},${javi})`).limit(1);
    const third = roster[0].player_id;
    const candidates = [dani, javi, third];
    await db.from("match_appearances").insert(candidates.map((p) => ({ match_id: m.id, player_id: p, started: true })));
    const { error } = await db.from("mvp_polls").insert({ match_id: m.id, candidates, closes_at: new Date(Date.now() + 6 * 3600_000).toISOString() });
    assert.ifError(error);

    await s.page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const vote = s.page.getByRole("radiogroup", { name: "Tu voto al MVP" });
    assert.ok(await vote.getByRole("radio", { name: /Dani/ }).isDisabled(), "puede votarse a sí mismo");
    await vote.getByRole("radio", { name: /Javi/ }).click();
    await s.page.getByText(/Has votado a\s*Javi/).waitFor({ timeout: 15_000 });
    const { data: v } = await db.from("mvp_votes").select("candidate_id").eq("match_id", m.id).eq("voter_id", ids[PEOPLE.dani]).single();
    assert.equal(v.candidate_id, javi);

    await s.page.getByRole("group", { name: "Nota para Javi" }).getByRole("button", { name: "7", exact: true }).click();
    await s.page.getByRole("button", { name: "Subir medio punto a Javi" }).click();
    await s.page.waitForLoadState("networkidle");
    assert.equal(await s.page.getByRole("group", { name: "Nota para Dani" }).count(), 0, "puede ponerse nota a sí mismo");
    await eventually(async () => {
      const { data } = await db.from("player_ratings").select("score").eq("match_id", m.id).eq("voter_id", ids[PEOPLE.dani]).eq("player_id", javi).maybeSingle();
      return Number(data?.score) === 7.5;
    }, "la nota de Javi no ha quedado en 7,5");
    noJsErrors(s);
  });

  test("vota en una votación de sí o no, cambia el voto y elige en una de varias opciones", { toca: ["votaciones"], skip }, async () => {
    const closes = new Date(Date.now() + 864e5).toISOString();
    const { data: polls, error } = await db.from("polls").insert([
      { question: "¿Cena de Navidad el día 20? (prueba)", audience: "all", closes_at: closes, created_by: ids[PEOPLE.gestor] },
      { question: "¿Qué día entrenamos? (prueba)", audience: "all", closes_at: closes, created_by: ids[PEOPLE.gestor], options: ["Martes", "Jueves", "Viernes"] },
    ]).select("id");
    assert.ifError(error);
    cleanup.push(() => db.from("polls").delete().in("id", polls.map((p) => p.id)));
    const [yesNo, multi] = polls.map((p) => p.id);
    const myVote = async (id) => (await db.from("poll_votes").select("vote, choice").eq("poll_id", id).eq("user_id", ids[PEOPLE.dani]).maybeSingle()).data;

    await s.page.goto(`${BASE}/votaciones`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    const card = s.page.locator(`[id="${yesNo}"]`);
    await card.getByRole("group", { name: "Tu voto" }).getByRole("button", { name: /Sí/ }).click();
    await card.getByText("Has votado SÍ").waitFor({ timeout: 15_000 });
    assert.equal((await myVote(yesNo)).vote, true);
    await card.getByRole("group", { name: "Tu voto" }).getByRole("button", { name: /No/ }).click();
    await card.getByText("Has votado NO").waitFor({ timeout: 15_000 });
    assert.equal((await myVote(yesNo)).vote, false);

    const many = s.page.locator(`[id="${multi}"]`);
    await many.getByRole("radiogroup", { name: "Tu voto" }).getByRole("radio", { name: /Jueves/ }).click();
    await many.getByText(/Has votado\s*«Jueves»/).waitFor({ timeout: 15_000 });
    await eventually(async () => (await myVote(multi))?.choice === 1, "no se guarda «Jueves» (la segunda opción)");
    noJsErrors(s);
  });
});

describe("Rayos de Oro", { toca: ["votaciones", "inicio"] }, () => {
  const db = serviceDb();
  test("5.7.2 · la frase del voto se guarda aunque se salga con «atrás» sin tocar fuera de la caja", { skip: !db && "sin Supabase local" }, async () => {
    const { [PEOPLE.dani]: uid } = await profileIds(db, [PEOPLE.dani]);
    // Con la votación abierta, caiga cuando caiga la prueba
    const { data: before } = await db.from("gala_editions").select("year, closes_at, opens_at").order("year", { ascending: false }).limit(1).single();
    const inDays = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
    const clear = () => db.from("gala_votes").delete().eq("year", before.year).eq("user_id", uid);
    const s = await signIn(PEOPLE.dani);
    try {
      await clear();
      await db.from("gala_editions").update({ closes_at: inDays(1), opens_at: inDays(2) }).eq("year", before.year);
      await visit(s, "/votaciones/rayos-de-oro");
      await s.page.locator("li button[aria-pressed]:not([disabled])").first().click();
      await s.page.getByText("✓ Voto guardado").waitFor({ timeout: 15_000 });
      await s.page.locator("textarea").fill("Por la escuadra (prueba)");
      await s.page.getByText("✓ Voto guardado").waitFor({ timeout: 15_000 });
      await s.page.goBack();
      await eventually(async () => (await db.from("gala_votes").select("reason").eq("year", before.year).eq("user_id", uid).maybeSingle()).data?.reason === "Por la escuadra (prueba)", "la frase no se guarda");
      noJsErrors(s);
    } finally {
      await clear();
      await db.from("gala_editions").update({ closes_at: before.closes_at, opens_at: before.opens_at }).eq("year", before.year);
      await s.ctx.close();
    }
  });

  test("5.46.3 · quien mira la cuenta atrás entra en la gala, no en el palmarés", { skip: !db && "sin Supabase local" }, async () => {
    const { data: before } = await db.from("gala_editions").select("year, closes_at, opens_at, opened").order("year", { ascending: false }).limit(1).single();
    const inSecs = (n) => new Date(Date.now() + n * 1000).toISOString();
    const s = await signIn(PEOPLE.dani);
    try {
      await db.from("gala_editions").update({ closes_at: inSecs(-60), opens_at: inSecs(20), opened: true }).eq("year", before.year);
      await visit(s, "/votaciones");
      const card = s.page.locator("a.ro-card");
      assert.equal(await card.getAttribute("href"), "/votaciones/rayos-de-oro");
      await s.page.locator('a.ro-card[href="/votaciones/rayos-de-oro/gala"]').waitFor({ timeout: 40_000 });
      noJsErrors(s);
    } finally {
      await db.from("gala_editions").update({ closes_at: before.closes_at, opens_at: before.opens_at, opened: before.opened }).eq("year", before.year);
      await s.ctx.close();
    }
  });

  test("5.11.0 · con la gala abierta, Inicio empieza por ella; el 31 la app va de dorado", { skip: !db && "sin Supabase local" }, async () => {
    const { data: before } = await db.from("gala_editions").select("year, closes_at, opens_at, opened").order("year", { ascending: false }).limit(1).single();
    const inHours = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
    const s = await signIn(PEOPLE.dani);
    const gold = () => s.page.evaluate(() => document.documentElement.classList.contains("rv-final"));
    try {
      await db.from("gala_editions").update({ closes_at: inHours(-2), opens_at: inHours(-1), opened: true }).eq("year", before.year);
      await visit(s, "/?fiesta=nochevieja");
      const hero = s.page.getByTestId("gala-portada");
      await hero.waitFor();
      assert.ok(await hero.evaluate((el) => !el.previousElementSibling), "hay algo por encima de la gala");
      await eventually(gold, "la app no se viste de dorado");
      await visit(s, "/?fiesta=off");
      assert.equal(await gold(), false);
      noJsErrors(s);
    } finally {
      await db.from("gala_editions").update({ closes_at: before.closes_at, opens_at: before.opens_at, opened: before.opened }).eq("year", before.year);
      await db.from("gala_scripts").delete().eq("year", before.year);
      await s.ctx.close();
    }
  });
});

// 5.47.0 · La barra flotante no se sube a media pantalla: el iPhone a veces se queda con la altura del teclado ya cerrado
describe("jugador · barra de abajo", { toca: ["marco"] }, () => {
  for (const installed of [true, false]) test(`5.47.0 · se queda abajo aunque el iPhone recuerde el teclado (${installed ? "app instalada" : "Safari"})`, async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await s.ctx.addInitScript((installed) => {
        let height = null;
        Object.defineProperty(visualViewport, "height", { get: () => height ?? innerHeight });
        window.__alto = (h) => { height = h; visualViewport.dispatchEvent(new Event("resize")); };
        const real = window.matchMedia.bind(window);
        window.matchMedia = (q) => (q.includes("standalone") ? { matches: installed, addEventListener() {}, removeEventListener() {} } : real(q));
      }, installed);
      await visit(s, "/partidos");
      const bar = () => s.page.evaluate(() => {
        const nav = document.querySelector('nav.fixed[aria-label="Menú principal"]');
        return { hueco: innerHeight - nav.querySelector(".barra-vidrio").getBoundingClientRect().bottom, visible: getComputedStyle(nav).visibility === "visible" };
      });
      const quiet = await bar();
      assert.ok(quiet.visible && quiet.hueco >= 0 && quiet.hueco <= 30, JSON.stringify(quiet));
      await s.page.evaluate(() => {
        const i = Object.assign(document.createElement("input"), { id: "prueba-teclado" });
        i.style.cssText = "position:fixed;top:200px;left:20px";
        document.body.append(i);
        i.focus();
        window.__alto(innerHeight - 340);
      });
      await s.page.waitForTimeout(600);
      assert.equal((await bar()).visible, false, "escondida mientras se escribe");
      await s.page.evaluate(() => { document.getElementById("prueba-teclado").blur(); });
      await s.page.waitForTimeout(600);
      assert.deepEqual(await bar(), quiet, "al cerrar el teclado, en su sitio");
      await s.page.evaluate(() => { scrollTo(0, 400); visualViewport.dispatchEvent(new Event("scroll")); });
      await s.page.waitForTimeout(300);
      assert.deepEqual(await bar(), quiet, "al bajar la página, en su sitio");
    } finally {
      await s.ctx.close();
    }
  });
});

// 5.21.0 · Cambiar de pantalla sin esperar (components/last-view.tsx)
describe("jugador · cambio de pantalla", { toca: ["marco"] }, () => {
  const isScreen = (u) => u.searchParams.has("_rsc");
  /** Retrasa los datos de las pantallas; las precargas pasan. */
  const slowServer = (page, ms) => page.route(isScreen, async (r) => {
    if (r.request().headers()["next-router-prefetch"]) return r.continue();
    await new Promise((ok) => setTimeout(ok, ms));
    await r.continue().catch(() => {});
  });
  const tab = (page, label) => page.locator('nav[aria-label="Menú principal"]:visible a', { hasText: label }).click();
  const photo = (page) => page.locator("[data-rv-foto]");

  test("5.21.0 · al volver a una pestaña sale al momento lo último que se vio, y luego lo nuevo", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/plantilla");
      const title = await s.page.locator("main h1").first().innerText();
      await s.page.waitForTimeout(2500); // la foto se guarda con la pantalla quieta
      // Al reabrir la app la memoria está vacía: la foto sale de lo guardado en el móvil
      await visit(s, "/partidos");
      await s.page.waitForTimeout(1500);
      await slowServer(s.page, 3000);
      await tab(s.page, "Plantilla");
      await photo(s.page).waitFor({ timeout: 1500 });
      assert.match(await photo(s.page).innerText(), new RegExp(title, "i"));
      assert.equal(await s.page.locator("[data-rv-silueta]").count(), 0, "no debe salir la silueta gris");
      await photo(s.page).waitFor({ state: "detached", timeout: 10_000 });
      assert.equal(new URL(s.page.url()).pathname, "/plantilla");
      assert.equal(await s.page.locator("main h1").first().innerText(), title);
      noJsErrors(s);
    } finally { await s.ctx.close(); }
  });

  /** Sale de la app y vuelve al cabo de `ms`, sin esperar de verdad. */
  const awayAndBack = (page, ms) => page.evaluate((ms) => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + ms;
    document.dispatchEvent(new Event("visibilitychange"));
  }, ms);

  test("5.46.2 · en una pestaña ya vista, al volver a la app no salta arriba", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/plantilla");
      await s.page.waitForTimeout(2500); // la foto se guarda con la pantalla quieta
      await tab(s.page, "Partidos");
      await s.page.waitForURL(/\/partidos$/);
      await s.page.waitForTimeout(1500);
      await tab(s.page, "Plantilla");
      await s.page.waitForURL(/\/plantilla$/);
      await photo(s.page).waitFor({ state: "detached", timeout: 10_000 });
      assert.equal(await s.page.evaluate(() => window.scrollY), 0, "la pestaña se abre por arriba");
      await s.page.evaluate(() => window.scrollTo(0, 500));
      const fresh = s.page.waitForResponse((r) => isScreen(new URL(r.url())) && !r.request().headers()["next-router-prefetch"]);
      await awayAndBack(s.page, 150_000);
      await fresh;
      await s.page.waitForTimeout(1000);
      assert.equal(await s.page.evaluate(() => window.scrollY), 500);
      noJsErrors(s);
    } finally { await s.ctx.close(); }
  });

  test("5.46.2 · tocar otra pestaña y enseguida la propia no deja la app cargando", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/plantilla");
      await s.page.waitForTimeout(2500);
      await tab(s.page, "Partidos");
      await s.page.waitForURL(/\/partidos$/);
      await s.page.waitForTimeout(2500);
      const title = await s.page.locator("main h1").first().innerText();
      await slowServer(s.page, 1500);
      await s.page.evaluate(() => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + 150_000; // lo guardado en memoria ya es viejo: hay que pedir la pantalla
        const go = (href) => [...document.querySelectorAll('nav[aria-label="Menú principal"] a')].find((a) => a.getAttribute("href") === href && a.offsetParent).click();
        go("/plantilla");
        setTimeout(() => go("/partidos"), 0);
      });
      await s.page.waitForTimeout(4000);
      assert.equal(new URL(s.page.url()).pathname, "/partidos");
      assert.equal(await photo(s.page).count(), 0, "se ha quedado puesta la foto de la otra pestaña");
      assert.equal(await s.page.locator("main h1").first().innerText(), title);
      noJsErrors(s);
    } finally { await s.ctx.close(); }
  });

  test("5.46.2 · con algo escrito y una versión nueva publicada, al volver a la app no se pide la pantalla", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      let server = "99.0.0";
      let asked = 0;
      await s.page.route("**/api/app-status", async (r) => {
        const res = await r.fetch();
        const body = await res.json();
        await r.fulfill({ response: res, json: { ...body, version: server ?? body.version } });
      });
      await visit(s, "/perfil");
      await s.page.locator("#current").evaluate((el) => { const d = el.closest("details"); if (d) d.open = true; });
      s.page.on("request", (r) => {
        if (r.isNavigationRequest() || (isScreen(new URL(r.url())) && !r.headers()["next-router-prefetch"])) asked++;
      });
      const box = s.page.locator("#current"); // la contraseña actual, en «Cambiar contraseña»
      await box.fill("a medias");
      await awayAndBack(s.page, 150_000);
      await s.page.waitForTimeout(2000);
      assert.equal(await box.inputValue(), "a medias");
      assert.equal(asked, 0, "se ha pedido la pantalla: con otra versión en el servidor se recarga y se pierde lo escrito");
      // Con la misma versión sí se pone al día, y lo escrito sigue
      server = null;
      await awayAndBack(s.page, 150_000);
      await eventually(() => asked > 0, "no se han pedido los datos nuevos");
      assert.equal(await box.inputValue(), "a medias");
    } finally { await s.ctx.close(); }
  });

  test("5.21.0 · las fotos de otra persona no salen nunca", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/plantilla");
      await s.page.waitForTimeout(2500);
      const stored = await s.page.evaluate(async () => {
        const c = await caches.open("rv-v2-pages");
        const k = "/__vista?p=" + encodeURIComponent("/plantilla");
        const r = await c.match(k);
        if (!r) return false;
        const h = new Headers(r.headers);
        h.set("x-rv-de", "otra-persona:");
        await c.put(k, new Response(await r.text(), { headers: h }));
        return true;
      });
      assert.ok(stored, "la foto de la pestaña se guarda en el móvil");
      await visit(s, "/partidos");
      await s.page.waitForTimeout(1500);
      await slowServer(s.page, 2000);
      await tab(s.page, "Plantilla");
      await s.page.waitForTimeout(800);
      assert.equal(await photo(s.page).count(), 0);
    } finally { await s.ctx.close(); }
  });

  test("5.21.0 · si la pantalla no llega, sale «Está tardando demasiado» y se puede recargar", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/partidos");
      // Lo retenido se queda retenido: con unroute() Playwright lo suelta, la pantalla llegaba sola y el aviso se quitaba antes de pulsar
      let open = false;
      await s.page.route(isScreen, (r) => { if (open || r.request().headers()["next-router-prefetch"]) return r.continue(); });
      await tab(s.page, "Plantilla");
      const notice = s.page.getByRole("heading", { name: "Está tardando demasiado" });
      await s.page.waitForTimeout(8_000);
      assert.equal(await notice.count(), 0, "no debe salir antes de tiempo");
      await notice.waitFor({ timeout: 8_000 });
      open = true;
      await s.page.getByRole("button", { name: "Recargar" }).click();
      await s.page.waitForURL((u) => u.pathname === "/plantilla");
      await s.page.locator("main h1").first().waitFor();
      assert.equal(await notice.count(), 0);
    } finally { await s.ctx.close(); }
  });

  test("5.36.3 · «Está tardando demasiado» se quita si la pantalla llega al final", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      // Recién abierta (sin precargas) la dirección no cambia hasta que llega la pantalla: ahí se quedaba puesto
      const held = [];
      await s.page.route((u) => u.searchParams.has("_rsc"), (r) => { held.push(r); });
      await s.page.goto(`${BASE}/perfil`);
      await s.page.locator("main h1").first().waitFor();
      await tab(s.page, "Plantilla");
      const notice = s.page.getByRole("heading", { name: "Está tardando demasiado" });
      await notice.waitFor({ timeout: 18_000 });
      await s.page.unrouteAll({ behavior: "ignoreErrors" });
      for (const r of held) r.continue().catch(() => {});
      await s.page.waitForURL((u) => u.pathname === "/plantilla");
      await notice.waitFor({ state: "detached", timeout: 3_000 });
    } finally { await s.ctx.close(); }
  });

  test("5.36.3 · sin cobertura se abre la copia guardada, con aviso y sin recargarse en bucle", async () => {
    const s = await signIn(PEOPLE.dani);
    try {
      await visit(s, "/partidos");
      await s.page.evaluate(() => navigator.serviceWorker.ready);
      await visit(s, "/partidos"); // ya con el service worker: se guarda la copia
      await eventually(() => s.page.evaluate(async () => !!(await (await caches.open("rv-v2-pages")).match("/partidos"))), "no se guarda la copia de la pantalla");
      let loads = 0;
      s.page.on("domcontentloaded", () => { loads++; });
      await s.ctx.setOffline(true);
      await s.page.goto(`${BASE}/partidos`, { waitUntil: "commit" });
      const notice = s.page.getByTestId("sin-poner-al-dia");
      await notice.waitFor({ timeout: 15_000 });
      await s.page.waitForTimeout(1500);
      assert.equal(loads, 1, "la app se recarga sola una y otra vez");
      await s.ctx.setOffline(false);
      await notice.waitFor({ state: "detached", timeout: 10_000 });
      assert.equal(await s.page.locator("main h1").first().innerText(), "PARTIDOS");
    } finally { await s.ctx.close(); }
  });

  test("5.21.0 · si la app no arranca, pantalla de error con «Recargar»", async () => {
    const s = await signIn(PEOPLE.dani);
    const ctx = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", storageState: await s.ctx.storageState() });
    try {
      const page = await ctx.newPage();
      // Lo retenido se queda retenido: al quitar la ruta (unroute) Playwright suelta esas peticiones, la app arrancaba
      // sola y a veces quitaba el aviso justo antes de pulsar «Recargar»
      let open = false;
      await page.route("**/_next/static/**/*.js", (route) => { if (open) return route.continue(); });
      const logged = page.waitForRequest((r) => r.url().endsWith("/api/fallo-carga"), { timeout: 30_000 });
      page.goto(`${BASE}/partidos`).catch(() => {});
      // 5.47.1 · El aviso va con los datos para saber por qué: aquí la conexión va bien y lo que falta son archivos
      const why = (await logged).postDataJSON();
      assert.equal(why.step, "archivos");
      assert.ok(why.files < why.total && why.ping >= 0 && why.end === "sigue", JSON.stringify(why));
      const notice = page.locator("#rv-atasco");
      await notice.waitFor();
      const box = await notice.boundingBox();
      assert.ok(box.width >= 390 && box.height >= 844, "ocupa la pantalla entera");
      open = true;
      await notice.getByText("Recargar", { exact: true }).click();
      await page.locator("main h1").first().waitFor();
      await notice.waitFor({ state: "detached" });
    } finally { await ctx.close(); await s.ctx.close(); }
  });
});
