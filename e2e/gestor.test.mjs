// Lo que hace un gestor con los botones de la app, de punta a punta: vender un número de rifa (y que el
// comprador lo compruebe en la rifa pública), preparar la convocatoria, rellenar el acta, cobrar una cuota
// y lo que no puede tocar. Cada prueba prepara sus datos con la clave de servicio y los borra al acabar.
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { seasonOf } from "../src/lib/comun/season.ts";
import { BASE, PEOPLE, PHONE, anonymous, confirmInApp, madridDayPlus, noJsErrors, profileIds, serviceDb, signIn, testMatch, withBrowser, describe, test } from "./helpers.mjs";

withBrowser();

const db = serviceDb();
const skip = !db && "sin Supabase local";

describe("gestor", () => {
  let s;
  const cleanup = [];
  before(async () => { s = await signIn(PEOPLE.gestor); });
  after(async () => {
    for (const f of cleanup.reverse()) await Promise.resolve(f()).catch(() => {});
    await s?.ctx.close();
  });

  test("tiene Finanzas y Gestión, pero no lo que es solo del superadministrador", { toca: ["gestion", "marco"] }, async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const labels = (await s.page.locator('nav[aria-label="Menú principal"]:visible a').allInnerTexts()).map((l) => l.trim());
    assert.deepEqual(labels, ["Inicio", "Partidos", "Plantilla", "Sorteos", "Finanzas", "Gestión"]);
    for (const path of ["/admin/auditoria", "/admin/mandos", "/admin/salud", "/admin/copia", "/admin/uso"]) {
      await s.page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.ok(!new URL(s.page.url()).pathname.startsWith(path), `${path} se ha abierto para un gestor`);
    }
  });

  test("5.33.0 · Plantilla: los cromos primero, herramientas en «···» y filtros recogidos", { toca: ["plantilla"], skip }, async () => {
    const page = s.page;
    // Las pruebas de la liga (tests/db) dejan «Nuevos en la liga» pendientes, que salen arriba a propósito: aquí se mide sin ellos
    const { data: sync } = await db.from("league_sync").select("last_summary").eq("id", 1).maybeSingle();
    if (sync?.last_summary?.newcomers?.length) {
      const { error } = await db.from("league_sync").update({ last_summary: { ...sync.last_summary, newcomers: [] } }).eq("id", 1);
      assert.ifError(error);
      cleanup.push(() => db.from("league_sync").update({ last_summary: sync.last_summary }).eq("id", 1));
    }
    await page.goto(BASE + "/plantilla", { waitUntil: "networkidle" });
    const top = await page.locator('section[aria-labelledby^="linea-"] a').first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    assert.ok(top < 400, `el primer cromo queda a ${Math.round(top)} px de arriba`);
    await page.click('summary[aria-label="Más de la plantilla"]');
    const tools = page.locator('nav[aria-label="Más de la plantilla"]');
    for (const name of ["Fichar", "Historia", "Documentos", "Excel de la plantilla"])
      assert.ok(await tools.getByRole("link", { name, exact: true }).isVisible(), `falta ${name}`);
    await page.click('summary[aria-label="Más de la plantilla"]');
    await page.click('button[aria-label="Ordenar y filtrar"]');
    await page.locator('[role="group"][aria-label="Línea"]').getByRole("link", { name: "Defensas" }).click();
    await page.waitForURL(/linea=/);
    await page.waitForFunction(() => document.querySelectorAll('section[aria-labelledby^="linea-"]').length === 1);
    assert.ok(await page.locator('[role="group"][aria-label="Línea"]').isVisible(), "los filtros se cierran al elegir");
    // 5.36.1 · En iPad y ordenador, las herramientas a la vista junto al título, sin bajar los cromos
    try {
      for (const width of [744, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(BASE + "/plantilla", { waitUntil: "networkidle" });
        assert.ok(await page.locator('nav[aria-label="Herramientas de la plantilla"]').getByRole("link", { name: "Historia" }).isVisible(), `a ${width} px no se ven las herramientas`);
        assert.ok(!(await page.locator('summary[aria-label="Más de la plantilla"]').isVisible()), `a ${width} px sobra el botón «···»`);
        const y = await page.locator('section[aria-labelledby^="linea-"] a').first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
        assert.ok(y < 400, `a ${width} px el primer cromo queda a ${Math.round(y)} px de arriba`);
      }
    } finally {
      await page.setViewportSize(PHONE);
    }
  });

  test("escribe una noticia: se guarda sola, se retoma donde estaba y se publica", { toca: ["voz"], skip }, async () => {
    const title = `Noticia de prueba ${Date.now()}`;
    cleanup.push(() => db.from("news_articles").delete().eq("title", title));
    const page = s.page;
    const read = async () => (await db.from("news_articles").select("id, status, body, summary, updated_at").eq("title", title).maybeSingle()).data;
    const until = async (ok, what) => {
      for (let i = 0; i < 60; i++) {
        const a = await read();
        if (a && ok(a)) return a;
        await page.waitForTimeout(250);
      }
      assert.fail(what);
    };
    await page.goto(`${BASE}/la-voz/nueva`, { waitUntil: "networkidle" });
    await page.getByRole("dialog").getByRole("button", { name: /Comunicado/ }).click();
    await page.getByRole("button", { name: "Empezar a escribir" }).click();
    await page.fill("#title", title);
    await page.locator("#title").press("Enter");
    await page.locator("#summary").press("Enter");
    await page.keyboard.type("Este domingo hay comida del equipo después del partido.");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Ladillo" }).click();
    await page.keyboard.type("Quién viene");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Todos los que quieran.");
    const draft = await until((a) => a.body.includes("Todos"), "el borrador no se ha guardado solo");
    assert.equal(draft.status, "draft");
    assert.equal(draft.body, "Este domingo hay comida del equipo después del partido.\n\n## Quién viene\n\nTodos los que quieran.");

    // Lo último se guarda al salir, sin esperar, y se retoma
    await page.fill("#summary", "Comida de equipo");
    await page.getByRole("button", { name: "Salir del editor" }).click();
    await page.waitForURL((u) => u.pathname === "/la-voz");
    assert.equal((await read()).summary, "Comida de equipo");
    await page.goto(`${BASE}/la-voz/${draft.id}/editar`, { waitUntil: "networkidle" });
    assert.equal(await page.inputValue("#title"), title);

    // Si alguien lo cambia mientras, no se pisa: se pregunta
    const other = "Lo ha cambiado otra persona de la redacción.";
    await db.from("news_articles").update({ body: other }).eq("id", draft.id);
    await page.fill("#summary", "Comida del equipo");
    await page.getByText("se ha cambiado desde otro sitio").waitFor({ timeout: 15_000 });
    assert.equal((await read()).body, other);
    await page.getByRole("button", { name: "Quedarme con lo de aquí" }).click();
    await until((a) => a.summary === "Comida del equipo", "no se ha quedado con lo de esta pantalla");

    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByText("Avisar al equipo").click();
    await sheet.getByRole("button", { name: "Publicar", exact: true }).click();
    await page.waitForURL((u) => u.pathname === `/la-voz/${draft.id}`, { timeout: 20_000 });
    assert.equal((await read()).status, "published");
    noJsErrors(s);
  });

  test("5.41.0 · una crónica con claves y citas con nombre: se lee, se corrige quién habla y se comparte la frase", { toca: ["voz"], skip }, async () => {
    const title = `Crónica de prueba ${Date.now()}`;
    const body = "⚡ El palo: a centímetros del empate\n\nSe acabó el partido.\n\n> La vi dentro — Dani\n\n> Yo ya corría a abrazarlo — Javi, portero\n\n> Este vestuario no se rinde";
    const { data: a, error } = await db.from("news_articles").insert({ kind: "cronica", title, body, status: "published", published_at: new Date().toISOString() }).select("id").single();
    assert.ifError(error);
    cleanup.push(() => db.from("news_articles").delete().eq("id", a.id));
    const page = s.page;
    await page.goto(`${BASE}/la-voz/${a.id}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "El partido en 20 segundos" }).waitFor();
    assert.equal(await page.locator(".quote-duel figure").count(), 2);
    assert.equal(await page.locator(".quote-duel").getByText("Javi, portero").count(), 1);
    for (const [q, status] of [["cita=0", 200], ["cita=2&formato=historia", 200], ["cita=3", 404]]) {
      assert.equal((await page.request.get(`${BASE}/api/noticias/${a.id}/imagen?${q}`)).status(), status, q);
    }
    await page.goto(`${BASE}/la-voz/${a.id}/editar`, { waitUntil: "networkidle" });
    await page.getByLabel("Quién lo dice").last().fill("castro, dorsal 4");
    await page.getByRole("button", { name: "Ver", exact: true }).click();
    await page.locator(".quote-by", { hasText: "Castro, dorsal 4" }).waitFor();
    noJsErrors(s);
  });

  test("5.42.0 · zona mixta: la redacción pregunta, el jugador contesta y sale en la crónica", { toca: ["voz"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "played", competition: "cup", goals_for: 2, goals_against: 1 });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: a, error } = await db.from("news_articles").insert({ kind: "cronica", title: `Zona de prueba ${Date.now()}`, body: "Se acabó.", status: "published", published_at: new Date().toISOString(), match_id: m.id }).select("id").single();
    assert.ifError(error);
    cleanup.push(() => db.from("news_articles").delete().eq("id", a.id));
    const page = s.page;
    const desk = `${BASE}/la-voz/zona-mixta/partido/${m.id}`;
    await page.goto(desk, { waitUntil: "networkidle" });
    await page.getByLabel("Jugador").selectOption({ label: await page.locator("option", { hasText: /Dani$/ }).innerText() });
    await page.getByLabel("Pregunta").fill("¿Qué se te pasó por la cabeza?");
    await page.getByRole("button", { name: "Mandar la pregunta" }).click();
    await page.getByText("Pregunta mandada a Dani").waitFor();

    const d = await signIn(PEOPLE.dani);
    cleanup.push(() => d.ctx.close());
    await d.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await d.page.getByRole("region", { name: "Te toca" }).getByRole("link", { name: /Qué se te pasó por la cabeza/ }).click();
    await d.page.getByRole("heading", { name: "Dani, una pregunta y te dejamos ir" }).waitFor();
    await d.page.getByRole("textbox").fill("Si llega a entrar, me retiro");
    await d.page.getByRole("button", { name: "Mandar a La Voz" }).click();
    await d.page.getByRole("heading", { name: "Gracias, Dani" }).waitFor();

    const zone = page.locator("#zona-mixta");
    await page.goto(`${BASE}/la-voz/${a.id}`, { waitUntil: "networkidle" });
    await zone.getByText("«Si llega a entrar, me retiro»").waitFor();
    const { data: z } = await db.from("mixed_zone").select("id").eq("match_id", m.id).single();
    assert.equal((await page.request.get(`${BASE}/api/noticias/${a.id}/imagen?zona=${z.id}`)).status(), 200);
    assert.equal((await page.request.get(`${BASE}/api/noticias/${a.id}/imagen?zona=${m.id}`)).status(), 404);

    // 5.45.0 · Sale también en la página del partido y en la ficha del jugador
    await page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
    const inMatch = page.getByRole("region", { name: "Este partido en La Voz del Rayo" });
    await inMatch.getByText(/Zona de prueba/).waitFor();
    await inMatch.getByText("«Si llega a entrar, me retiro»").waitFor();
    const { data: dani } = await db.from("mixed_zone").select("player_id").eq("match_id", m.id).single();
    await page.goto(`${BASE}/plantilla/${dani.player_id}`, { waitUntil: "networkidle" });
    const said = page.getByRole("region", { name: "Lo que ha dicho Dani" });
    await said.getByRole("link", { name: "«Si llega a entrar, me retiro»" }).click();
    await page.waitForURL((u) => u.pathname === `/la-voz/${a.id}` && u.hash === "#zona-mixta");

    // Si la redacción la quita, deja de salir
    await page.goto(desk, { waitUntil: "networkidle" });
    assert.equal(await page.getByRole("button", { name: "Sacarla en la web" }).count(), 0, "a la web solo la saca un superadministrador");
    await page.getByRole("button", { name: "Quitarla de La Voz" }).click();
    await page.getByRole("button", { name: "Volver a ponerla" }).waitFor();
    await page.goto(`${BASE}/la-voz/${a.id}`, { waitUntil: "networkidle" });
    assert.equal(await zone.count(), 0);
    noJsErrors(s);
    noJsErrors(d);
  });

  test("5.45.0 · la previa de un partido jugado manda al partido y, cuando la hay, a la crónica", { toca: ["voz"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "played", competition: "cup", goals_for: 3, goals_against: 1 });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const write = async (kind, days) => {
      const { data, error } = await db.from("news_articles").insert({ kind, title: `${kind} de prueba ${Date.now()}`, body: "Texto de prueba.", status: "published", published_at: new Date(Date.now() - days * 86_400_000).toISOString(), match_id: m.id }).select("id").single();
      assert.ifError(error);
      cleanup.push(() => db.from("news_articles").delete().eq("id", data.id));
      return data.id;
    };
    const previa = await write("previa", 3);
    const bar = s.page.getByRole("complementary", { name: "Resultado del partido" });
    await s.page.goto(`${BASE}/la-voz/${previa}`, { waitUntil: "networkidle" });
    await bar.getByText("Este partido ya se ha jugado").waitFor();
    assert.equal(await bar.getByRole("link", { name: "Ver el partido" }).getAttribute("href"), `/partidos/${m.id}`);
    const cronica = await write("cronica", 0);
    await s.page.reload({ waitUntil: "networkidle" });
    await bar.getByRole("link", { name: "Leer la crónica" }).click();
    await s.page.waitForURL((u) => u.pathname === `/la-voz/${cronica}`);
    assert.equal(await bar.count(), 0);
    noJsErrors(s);
  });

  test("5.46.0 · al acabar una liga sale el número especial; antes, los jugadores no lo ven", { toca: ["voz"], skip }, async () => {
    const competition = String(Date.now()).slice(-9);
    const { error } = await db.from("league_competitions").insert({ competition, name: "F7 - LIGA DE PRUEBA APERTURA", season: seasonOf(), team: "1" });
    assert.ifError(error);
    cleanup.push(() => db.from("league_competitions").delete().eq("competition", competition));
    const games = [];
    for (const [i, [gf, ga]] of [[1, 3], [2, 2], [3, 1], [1, 0], [2, 0]].entries()) {
      games.push(await testMatch(db, { match_date: madridDayPlus(-2 - (4 - i)), status: "played", competition: "league", league_competition: competition, round: `Jornada ${i + 1}`, goals_for: gf, goals_against: ga }));
    }
    const pending = await testMatch(db, { match_date: madridDayPlus(5), competition: "league", league_competition: competition });
    const ids = [...games, pending].map((m) => m.id);
    cleanup.push(() => db.from("matches").delete().in("id", ids));
    const page = s.page;
    const url = `${BASE}/la-voz/especial/${competition}`;
    await page.goto(url, { waitUntil: "networkidle" });
    assert.equal(await page.getByRole("heading", { name: "Así fue el Apertura" }).count(), 0, "aún falta un partido");
    assert.equal((await page.request.get(`${BASE}/api/noticias/especial/${competition}`)).status(), 404);

    await db.from("matches").update({ status: "cancelled" }).eq("id", pending.id);
    await page.goto(`${BASE}/la-voz`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Número especial Así fue el Apertura/ }).click();
    await page.waitForURL(url);
    await page.getByRole("heading", { level: 1, name: "Así fue el Apertura" }).waitFor();
    await page.getByText("Cinco partidos, tres victorias y 9 goles.").waitFor();
    assert.equal(await page.getByRole("region", { name: "Los puntos" }).getByText("10", { exact: true }).count(), 1);
    assert.equal(await page.getByRole("region", { name: "Partido a partido" }).getByRole("link").count(), 5);
    assert.equal((await page.request.get(`${BASE}/api/noticias/especial/${competition}`)).status(), 200);
    noJsErrors(s);
  });

  test("5.48.0 · si se corta la red al vender, lo escrito sigue y al repetir no sale otra venta", { toca: ["sorteos"], skip }, async () => {
    const ids = await profileIds(db, [PEOPLE.gestor]);
    const { data: c, error } = await db.from("lottery_campaigns").insert({
      name: "Rifa sin cobertura (e2e)", year: new Date().getFullYear(), kind: "raffle", price_cents: 200, total_shares: 10,
      numbering_mode: "auto", ref_prefix: Math.random().toString(36).slice(2, 8).toUpperCase(), status: "active", created_by: ids[PEOPLE.gestor],
    }).select("id").single();
    assert.ifError(error);
    cleanup.push(() => db.from("lottery_campaigns").delete().eq("id", c.id));
    const sales = async () => (await db.from("lottery_sales").select("id").eq("campaign_id", c.id)).data.length;

    const page = s.page;
    await page.goto(`${BASE}/loteria/${c.id}/vender`, { waitUntil: "networkidle" });
    await page.fill("#buyer_name", "Comprador Sin Cobertura");
    await page.fill("#buyer_phone", "600111333");
    await page.getByText("No enviar", { exact: true }).click();
    // El servidor guarda la venta, pero la respuesta no llega al móvil
    let cut = false;
    await page.route("**/vender", async (route) => {
      if (cut || route.request().method() !== "POST") return route.fallback();
      cut = true;
      await route.fetch({ maxRedirects: 0 }).catch(() => {});
      await route.abort("connectionreset");
    });
    const button = page.getByRole("button", { name: /Registrar venta/ });
    await button.click();
    await page.getByText("Se ha cortado la conexión").waitFor({ timeout: 20_000 });
    assert.equal(await sales(), 1, "la venta del primer intento tenía que estar guardada");
    assert.equal(await page.inputValue("#buyer_name"), "Comprador Sin Cobertura");
    await button.click();
    await page.waitForURL((u) => u.pathname.startsWith("/loteria/venta/"), { timeout: 20_000 });
    await page.unroute("**/vender");
    assert.equal(await sales(), 1, "al repetir ha salido otra venta");
  });

  test("vende un número de rifa, no puede volver a venderlo y el comprador lo comprueba en la rifa pública", { toca: ["sorteos"], skip }, async () => {
    const ids = await profileIds(db, [PEOPLE.gestor]);
    const slug = `prueba-e2e-${Date.now()}`;
    const { data: c, error } = await db.from("lottery_campaigns").insert({
      name: "Rifa de prueba (e2e)", year: new Date().getFullYear(), kind: "raffle", price_cents: 200, total_shares: 10,
      numbering_mode: "manual", ref_prefix: Math.random().toString(36).slice(2, 8).toUpperCase(), status: "active",
      public_enabled: true, public_slug: slug, prize_text: "Una cesta", created_by: ids[PEOPLE.gestor],
    }).select("id").single();
    assert.ifError(error);
    cleanup.push(() => db.from("lottery_campaigns").delete().eq("id", c.id));

    const page = s.page;
    await page.goto(`${BASE}/loteria/${c.id}/vender`, { waitUntil: "networkidle" });
    await page.fill("#buyer_name", "Comprador De Prueba");
    await page.fill("#buyer_phone", "600111222");
    await page.getByRole("button", { name: "3", exact: true }).click();
    assert.equal(await page.inputValue("#share_numbers"), "3");
    await page.getByText("No enviar", { exact: true }).click();
    await page.getByRole("button", { name: /Registrar venta · 2,00/ }).click();
    await page.waitForURL((u) => u.pathname.startsWith("/loteria/venta/"), { timeout: 20_000 });
    const title = (await page.locator("main h1").first().innerText()).trim();
    const reference = title.replace(/^Venta\s+/i, "");
    assert.match(reference, /\S+-\d/, `referencia rara: «${title}»`);
    assert.ok(await page.locator("#justificante").getByText(reference).isVisible(), "el justificante no lleva la referencia");
    const { data: share } = await db.from("lottery_shares").select("status").eq("campaign_id", c.id).eq("share_number", 3).single();
    assert.equal(share.status, "sold");

    // El 3 ya sale vendido y no deja venderlo otra vez
    await page.goto(`${BASE}/loteria/${c.id}/vender`, { waitUntil: "networkidle" });
    assert.ok(await page.getByRole("button", { name: "3, vendido" }).isVisible(), "el 3 no sale como vendido");
    await page.fill("#share_numbers", "3");
    assert.ok(await page.getByText("El 3 ya está vendido").isVisible(), "no avisa de que ya está vendido");
    assert.ok(await page.getByRole("button", { name: /Registrar venta/ }).isDisabled(), "deja registrar la venta");
    noJsErrors(s);

    // El comprador, sin entrar en la app, comprueba su número con la referencia del justificante
    const anon = await anonymous();
    await anon.page.goto(`${BASE}/rifa/${slug}`, { waitUntil: "networkidle" });
    await anon.page.fill("#number", "3");
    await anon.page.fill("#reference", reference);
    await anon.page.getByRole("button", { name: "Comprobar" }).click();
    await anon.page.getByText("El número 3 está registrado").waitFor({ timeout: 15_000 });
    await anon.page.fill("#number", "4");
    await anon.page.fill("#reference", reference);
    await anon.page.getByRole("button", { name: "Comprobar" }).click();
    await anon.page.getByText("No encontramos ese número con esa referencia").waitFor({ timeout: 15_000 });
    noJsErrors(anon);
    await anon.ctx.close();
  });

  test("prepara y publica la convocatoria y ve lo que contestan", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(5), status: "scheduled" });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    const dani = players.find((p) => p.nickname === "Dani").id;
    const javi = players.find((p) => p.nickname === "Javi").id;

    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/convocatoria`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Ninguno" }).click();
    await page.locator(`input[name="player"][value="${dani}"]`).check();
    await page.locator(`input[name="player"][value="${javi}"]`).check();
    await page.locator('input[name="notify"]').uncheck();
    await page.getByRole("button", { name: /Publicar convocatoria/ }).click();
    await page.waitForURL((u) => u.searchParams.get("convocatoria") === "publicada", { timeout: 20_000 });
    const { data: rows } = await db.from("match_callups").select("player_id, reply").eq("match_id", m.id);
    assert.deepEqual(rows.map((r) => r.player_id).sort(), [dani, javi].sort());
    assert.ok(rows.every((r) => r.reply === "pending"));
    const { data: match } = await db.from("matches").select("callup_published_at").eq("id", m.id).single();
    assert.ok(match.callup_published_at, "no queda publicada");

    // Dani contesta que no va, con un comentario: el gestor lo ve en el partido
    await db.from("match_callups").update({ reply: "no", reply_note: "Estoy de boda (prueba)", replied_at: new Date().toISOString() }).eq("match_id", m.id).eq("player_id", dani);
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(await page.getByText("Estoy de boda (prueba)").first().isVisible(), "el gestor no ve el comentario de la respuesta");
    noJsErrors(s);
  });

  test("5.3.1 · al pasar el partido a otro día se vacían las respuestas, el vestuario y el pitido inicial", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(5), status: "scheduled", callup_published_at: new Date().toISOString(), locker_room: "3", live_started_at: new Date().toISOString() });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: p } = await db.from("players").select("id").eq("first_name", "Dani").single();
    await db.from("match_callups").insert({ match_id: m.id, player_id: p.id, reply: "yes", reply_note: "Llevo el balón", replied_at: new Date().toISOString() });
    const page = s.page;
    const move = async (day, time) => {
      await page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
      await page.locator("details:has(button:text('Cambiar fecha')) > summary").last().click();
      await page.getByRole("button", { name: "Cambiar fecha" }).click();
      assert.ok(await page.getByText("las respuestas a la convocatoria se vacían").isVisible(), "no avisa de que se vacían las respuestas");
      await page.fill("#new_date", day);
      await page.fill("#new_kickoff", time);
      await page.getByRole("button", { name: "Confirmar" }).click();
      await page.getByText("Partido actualizado").waitFor({ timeout: 15_000 });
    };
    const read = async () => {
      const { data: x } = await db.from("matches").select("match_date, locker_room, live_started_at").eq("id", m.id).single();
      const { data: c } = await db.from("match_callups").select("reply, reply_note").eq("match_id", m.id).single();
      return { ...x, ...c };
    };
    // Solo la hora: nadie tiene que volver a contestar
    await move(madridDayPlus(5), "12:30");
    assert.equal((await read()).reply, "yes");
    assert.equal((await read()).locker_room, "3");
    // Otro día: todo de nuevo
    await move(madridDayPlus(12), "12:30");
    assert.deepEqual(await read(), { match_date: madridDayPlus(12), locker_room: null, live_started_at: null, reply: "pending", reply_note: null });
    noJsErrors(s);
  });

  test("4.66.0 · acta express: marcador y acta de una vez, con un toque por cosa", { toca: ["partidos"], skip }, async () => {
    // Partido de ayer todavía sin resultado (de copa, para que cuente)
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "scheduled", competition: "cup" });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    const dani = players.find((p) => p.nickname === "Dani").id;
    const javi = players.find((p) => p.nickname === "Javi").id;

    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/acta-express`, { waitUntil: "networkidle" });
    const plus = page.getByRole("button", { name: "Goles de Rayo: uno más" });
    await plus.click();
    await plus.click();
    await page.getByRole("button", { name: "Siguiente" }).click();
    await page.getByRole("button", { name: "Dani: no jugó" }).click();
    await page.getByRole("button", { name: "Javi: no jugó" }).click();
    await page.getByRole("button", { name: "Siguiente" }).click();
    const pick = (name) => page.locator("ul.grid-cols-3 button").filter({ has: page.locator("span.truncate", { hasText: new RegExp(`^${name}$`) }) }).first().click();
    await pick("Dani");
    await pick("Javi");
    await pick("Javi");
    await page.getByRole("button", { name: "Sin asistencia" }).click();
    await page.getByRole("button", { name: "Siguiente" }).click();
    await page.getByRole("button", { name: "Javi: sin tarjeta" }).click();
    await page.getByRole("button", { name: "Revisar" }).click();
    await page.getByRole("checkbox", { name: /Avisar al equipo/ }).uncheck();
    await page.getByRole("button", { name: "Guardar acta" }).click();
    await page.waitForURL((u) => u.searchParams.get("acta") === "1", { timeout: 20_000 });

    const { data: saved } = await db.from("matches").select("status, goals_for, goals_against, report_saved_at").eq("id", m.id).single();
    assert.equal(saved.status, "played");
    assert.deepEqual([saved.goals_for, saved.goals_against], [2, 0]);
    assert.ok(saved.report_saved_at, "no se guardó el acta");
    const { data: goals } = await db.from("match_goals").select("scorer_id, assist_id").eq("match_id", m.id).order("sort");
    assert.deepEqual(goals, [{ scorer_id: dani, assist_id: javi }, { scorer_id: javi, assist_id: null }]);
    const { data: apps } = await db.from("match_appearances").select("player_id, yellows").eq("match_id", m.id);
    assert.deepEqual(apps.map((a) => a.player_id).sort(), [dani, javi].sort());
    assert.equal(apps.find((a) => a.player_id === javi).yellows, 1);

    // 5.42.0 · Con el acta nueva, La Voz pregunta sola a los que han jugado (por detrás)
    let asked = [];
    for (let i = 0; i < 40 && asked.length < 2; i++) {
      await page.waitForTimeout(250);
      asked = (await db.from("mixed_zone").select("player_id, status, asked_by").eq("match_id", m.id)).data;
    }
    assert.deepEqual(asked.map((z) => z.player_id).sort(), [dani, javi].sort());
    assert.ok(asked.every((z) => z.status === "pending" && z.asked_by === null));
    noJsErrors(s);
  });

  test("5.3.1 · acta express: al quitar a uno de los dos porteros, el otro se lleva todo lo encajado", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "scheduled", competition: "cup" });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    const id = (n) => players.find((p) => p.nickname === n).id;
    await db.from("match_callups").insert([{ match_id: m.id, player_id: id("Dani"), reply: "yes", slot: 1 }, { match_id: m.id, player_id: id("Javi"), reply: "yes", slot: 2 }]);
    // En el directo: un gol con Dani en la portería y dos con Javi
    const at = (n) => new Date(Date.now() - 86400_000 + n * 60_000).toISOString();
    await db.from("match_live_events").insert([
      { match_id: m.id, kind: "goal_against", player_id: null, created_at: at(1) }, { match_id: m.id, kind: "keeper", player_id: id("Javi"), created_at: at(2) },
      { match_id: m.id, kind: "goal_against", player_id: null, created_at: at(3) }, { match_id: m.id, kind: "goal_against", player_id: null, created_at: at(4) },
    ]);
    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/acta-express`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Paso 4/ }).click();
    assert.ok(await page.getByRole("group", { name: "Goles encajados por Javi" }).getByText("2", { exact: true }).isVisible(), "Javi no lleva sus dos goles");
    await page.getByRole("button", { name: /^Paso 2/ }).click();
    await page.getByRole("button", { name: "Dani: jugó" }).click();
    await page.getByRole("button", { name: /^Paso 4/ }).click();
    assert.ok(await page.getByRole("group", { name: "Goles encajados por Javi" }).getByText("3", { exact: true }).isVisible(), "lo encajado no pasa entero a Javi");
    noJsErrors(s);
  });

  test("5.5.0 · avisos con el marcador: gol, descanso (una vez), gol borrado y final", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(0), status: "scheduled", competition: "cup", is_home: true });
    const tag = `partido-${m.id}`;
    cleanup.push(() => db.from("matches").delete().eq("id", m.id), () => db.from("push_log").delete().eq("tag", tag));
    const { data: dani } = await db.from("players").select("id").eq("nickname", "Dani").single();
    await db.from("match_callups").insert({ match_id: m.id, player_id: dani.id, reply: "yes" });
    // Los avisos salen después de contestar a quien apunta: se espera a que estén en el registro
    const notices = async (n) => {
      for (let i = 0; i < 40; i++) {
        const { data } = await db.from("push_log").select("title, body, people").eq("tag", tag).order("id");
        if (data.length >= n) return data;
        await new Promise((r) => setTimeout(r, 250));
      }
      assert.fail(`no salieron ${n} avisos`);
    };
    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/directo`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Empieza el partido" }).click();
    await page.getByRole("button", { name: "Gol del Rayo" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Dani/ }).click();
    await page.getByRole("button", { name: "Sin asistencia" }).click();
    let list = await notices(1);
    assert.match(list[0].title, /^⚽ ¡GOL! Rayo 1-0 /);
    assert.match(list[0].body, /^Dani · 1ª parte · 1'$/);
    const { count: team } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("active", true);
    assert.equal(list[0].people, team - 1, "tiene que llegar a todos menos a quien lleva el acta");

    await page.getByRole("button", { name: "Gol del rival", exact: true }).click();
    list = await notices(2);
    assert.match(list[1].title, /^🥅 Rayo 1-1 /);

    await page.getByRole("button", { name: "Descanso", exact: true }).click();
    assert.match(await confirmInApp(page), /¿Descanso con Rayo 1-1/);
    list = await notices(3);
    assert.match(list[2].title, /^⏸️ Descanso: Rayo 1-1 /);
    assert.equal(list[2].body, "Goles del Rayo: Dani");
    await page.getByRole("button", { name: "Descanso", exact: true }).waitFor({ state: "detached" });
    assert.ok(await page.getByText("Descanso", { exact: true }).isVisible(), "el minutero no pone «Descanso»");

    await page.getByRole("button", { name: "Empieza la 2ª parte" }).click();
    await page.getByText(/2ª parte · 1'/).waitFor();
    await page.getByRole("button", { name: "Borrar: Gol del rival" }).click();
    await confirmInApp(page);
    list = await notices(4);
    assert.match(list[3].title, /^✏️ Corregido: Rayo 1-0 /);

    await page.getByRole("button", { name: "Final del partido" }).click();
    await page.getByRole("button", { name: "Terminar" }).click();
    await page.waitForURL((u) => u.pathname.endsWith("/acta-express"), { timeout: 20_000 });
    list = await notices(5);
    assert.match(list[4].title, /^✅ ¡Victoria! 1-0 /);
    assert.equal(list.length, 5, "ha salido algún aviso de más");
    noJsErrors(s);
  });

  test("5.1.0 · cambio de portero en el directo: cada gol del rival va al que estaba en la portería", { toca: ["partidos"], skip }, async () => {
    const m = await testMatch(db, { match_date: madridDayPlus(0), status: "scheduled", competition: "cup" });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    const dani = players.find((p) => p.nickname === "Dani").id;
    const javi = players.find((p) => p.nickname === "Javi").id;
    // Dani empieza en la portería (puesto 1 de la alineación); Javi juega de campo
    await db.from("match_callups").insert([{ match_id: m.id, player_id: dani, reply: "yes", slot: 1 }, { match_id: m.id, player_id: javi, reply: "yes", slot: 2 }]);

    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/directo`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Empieza el partido" }).click();
    const keeperBox = page.getByRole("region", { name: "Portero" });
    await keeperBox.getByText("Dani", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Gol del rival", exact: true }).click();
    await eventuallyCount(db, m.id, 1);
    await keeperBox.getByRole("button", { name: "Cambio de portero" }).click();
    const sheet = page.getByRole("dialog", { name: "🧤 ¿Quién se pone de portero?" });
    await sheet.getByRole("button", { name: /Javi/ }).click();
    await keeperBox.getByText("Javi", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Gol del rival", exact: true }).click();
    await eventuallyCount(db, m.id, 2);
    await page.getByRole("button", { name: "Gol del rival", exact: true }).click();
    await eventuallyCount(db, m.id, 3);
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(await page.getByText("Javi se pone de portero").first().isVisible(), "no sale el cambio de portero en lo que va pasando");

    await page.getByRole("button", { name: "Final del partido" }).click();
    await page.getByRole("checkbox", { name: /Avisar al equipo/ }).uncheck();
    await page.getByRole("button", { name: "Terminar" }).click();
    await page.waitForURL((u) => u.pathname.endsWith("/acta-express"), { timeout: 20_000 });
    await page.getByRole("button", { name: "Paso 4: Portero y tarjetas" }).click();
    await page.getByRole("button", { name: "Paso 5: Resumen" }).click();
    await page.getByRole("checkbox", { name: /Avisar al equipo/ }).uncheck();
    await page.getByRole("button", { name: "Guardar acta" }).click();
    await page.waitForURL((u) => u.searchParams.get("acta") === "1", { timeout: 20_000 });

    const { data: apps } = await db.from("match_appearances").select("player_id, goalkeeper, conceded").eq("match_id", m.id);
    const by = Object.fromEntries(apps.map((a) => [a.player_id, a]));
    assert.deepEqual([by[dani]?.goalkeeper, by[dani]?.conceded], [true, 1]);
    assert.deepEqual([by[javi]?.goalkeeper, by[javi]?.conceded], [true, 2]);
    noJsErrors(s);
  });

  test("rellena el acta de un partido y suma en el cromo de los jugadores", { toca: ["partidos", "plantilla"], skip }, async () => {
    // De copa: los amistosos no suman en el cromo
    const m = await testMatch(db, { match_date: madridDayPlus(-1), status: "played", competition: "cup", goals_for: 2, goals_against: 1 });
    cleanup.push(() => db.from("matches").delete().eq("id", m.id));
    const { data: players } = await db.from("players").select("id, nickname").in("nickname", ["Dani", "Javi"]);
    const dani = players.find((p) => p.nickname === "Dani").id;
    const javi = players.find((p) => p.nickname === "Javi").id;
    const card = async (id) => (await db.from("squad_members_full").select("apps, goals, assists, yellows").eq("player_id", id).eq("season", m.season).single()).data;
    const [daniBefore, javiBefore] = [await card(dani), await card(javi)];

    const page = s.page;
    await page.goto(`${BASE}/partidos/${m.id}/acta`, { waitUntil: "networkidle" });
    const row = (name) => page.locator("li", { has: page.locator("span.font-bold", { hasText: new RegExp(`^${name}$`) }) });
    await row("Dani").locator('input[type="checkbox"]').check();
    await row("Javi").locator('input[type="checkbox"]').check();
    // Un portero: el primero de la lista de porteros sale ya marcado como portero
    const keeper = page.locator("fieldset").first().locator("li").first();
    await keeper.locator('input[type="checkbox"]').check();
    assert.equal(await keeper.getByRole("button", { name: "Portero" }).getAttribute("aria-pressed"), "true", "el portero no sale marcado");
    await page.selectOption("#g-0", dani);
    await page.selectOption("#a-0", javi);
    await page.selectOption("#g-1", dani);
    await row("Javi").getByRole("button", { name: "Amarillas: 0" }).click();
    await page.locator('input[name="notify"]').uncheck();
    await page.getByRole("button", { name: "Guardar acta" }).filter({ visible: true }).first().click();
    await page.waitForURL((u) => u.searchParams.get("acta") === "1", { timeout: 20_000 });

    const { data: goals } = await db.from("match_goals").select("scorer_id, assist_id").eq("match_id", m.id).order("sort");
    assert.deepEqual(goals, [{ scorer_id: dani, assist_id: javi }, { scorer_id: dani, assist_id: null }]);
    const { count: apps } = await db.from("match_appearances").select("player_id", { count: "exact", head: true }).eq("match_id", m.id);
    assert.equal(apps, 3);
    const { data: gk } = await db.from("match_appearances").select("goalkeeper, conceded").eq("match_id", m.id).eq("goalkeeper", true).single();
    assert.equal(gk.conceded, 1, "el portero no encaja el gol del rival");

    const [daniAfter, javiAfter] = [await card(dani), await card(javi)];
    assert.equal(daniAfter.apps, daniBefore.apps + 1);
    assert.equal(daniAfter.goals, daniBefore.goals + 2);
    assert.equal(javiAfter.assists, javiBefore.assists + 1);
    assert.equal(javiAfter.yellows, javiBefore.yellows + 1);
    noJsErrors(s);
  });

  test("cobra una cuota en Plantilla y el pago sale en Finanzas", { toca: ["plantilla", "finanzas"], skip }, async () => {
    const page = s.page;
    await page.goto(`${BASE}/plantilla/cuotas`, { waitUntil: "networkidle" });
    const owing = page.locator("main li", { has: page.locator("summary", { hasText: /^Cobrar/ }) }).first();
    assert.ok(await owing.isVisible(), "no hay nadie con cuota pendiente en los datos de ejemplo");
    const href = await owing.locator('a[href^="/plantilla/"]').first().getAttribute("href");
    const playerId = href.match(/\/plantilla\/([0-9a-f-]{36})/)[1];
    const since = new Date().toISOString();
    await owing.locator("summary", { hasText: /^Cobrar/ }).click();
    await owing.getByLabel("Importe en euros").fill("1");
    await owing.getByRole("button", { name: "Apuntar pago" }).click();
    await page.getByText("Pago de 1,00 € apuntado en Finanzas").waitFor({ timeout: 15_000 });

    const { data: mv } = await db.from("finance_movements").select("id, concept, amount_cents, fee_season").eq("player_id", playerId).gte("created_at", since).single();
    cleanup.push(() => db.from("finance_movements").delete().eq("id", mv.id));
    assert.equal(mv.amount_cents, 100);
    assert.ok(mv.fee_season, "el pago no queda como cuota de la temporada");
    await page.goto(`${BASE}/finanzas/movimientos`, { waitUntil: "networkidle" });
    assert.ok(await page.getByText(mv.concept).first().isVisible(), `«${mv.concept}» no sale en Movimientos`);
    noJsErrors(s);
  });
});

/** Espera a que el directo tenga `n` momentos apuntados (cada toque se guarda en el servidor). */
async function eventuallyCount(db, matchId, n) {
  for (let i = 0; i < 40; i++) {
    const { count } = await db.from("match_live_events").select("id", { count: "exact", head: true }).eq("match_id", matchId);
    if (count >= n) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.fail(`no se apuntaron ${n} momentos en el directo`);
}
