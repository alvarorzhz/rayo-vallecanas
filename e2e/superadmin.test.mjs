// Lo que hace el superadministrador: recorre todas las secciones, apunta un gasto, las palancas del MVP,
// Salud, deshacer desde Auditoría, el modo mantenimiento y dar de alta a un jugador nuevo.
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { BASE, PHONE, PEOPLE, anonymous, confirmInApp, dismissOverlays, firstDetail, HYDRATION_RETRY, noJsErrors, serviceDb, signIn, withBrowser, visit, describe, test, parteDeRuta } from "./helpers.mjs";

withBrowser();

describe("superadministrador", () => {
  let s;
  before(async () => { s = await signIn("alvaro@rayo.test"); });
  after(async () => { await s?.ctx.close(); });

  test("la barra de abajo enseña las seis secciones", { toca: ["marco"] }, async () => {
    await s.page.goto(BASE + "/", { waitUntil: "networkidle" });
    const labels = await s.page.locator('nav[aria-label="Menú principal"]:visible a').allInnerTexts();
    assert.deepEqual(labels.map((l) => l.trim()), ["Inicio", "Partidos", "Plantilla", "Sorteos", "Finanzas", "Gestión"]);
  });

  const SECTIONS = [
    "/", "/partidos", "/partidos/estadisticas", "/partidos/porra", "/partidos/resumen", "/partidos/liga", "/partidos/rivales", "/partidos/nuevo",
    "/plantilla", "/plantilla?vista=campo", "/plantilla?vista=lista", "/plantilla/cuotas", "/plantilla/documentos", "/plantilla/historia", "/plantilla/nuevo",
    "/loteria", "/loteria/nueva", "/mis-ventas",
    "/finanzas", "/finanzas/movimientos", "/finanzas/informes", "/finanzas/ajustes", "/finanzas/nuevo?tipo=ingreso",
    "/admin", "/admin/usuarios", "/admin/perfiles", "/admin/avisos", "/admin/mensajes", "/finanzas/patrocinadores", "/admin/material", "/admin/material/nuevo", "/admin/auditoria", "/admin/auditoria/accesos", "/admin/copia", "/admin/uso", "/admin/uso?v=web", "/admin/uso?v=equipo", "/admin/uso?v=cuando", "/admin/uso?v=avisos", "/admin/uso?v=fallos",
    "/votaciones", "/perfil", "/novedades", "/la-voz", "/la-voz/nueva",
  ];
  for (const path of SECTIONS) test(`se abre ${path}`, { toca: [parteDeRuta(path), "estilos"] }, () => visit(s, path));

  test("4.70.5 · en su propia ficha de usuario no puede cambiarse el perfil ni los permisos", { toca: ["gestion"] }, async () => {
    await visit(s, "/admin/usuarios/00000000-0000-4000-8000-000000000001");
    assert.equal(await s.page.locator("select#profile").isDisabled(), true);
    await s.page.getByText("Tu propio perfil no lo puedes cambiar").waitFor();
  });

  test("se abren las fichas de un partido, un jugador y una campaña", { toca: ["partidos", "plantilla", "sorteos", "estilos"] }, async () => {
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

  test("5.20.0 · Novedades carga las versiones antiguas al desplegarlas", { toca: ["novedades"] }, async () => {
    await visit(s, "/novedades");
    const group = s.page.locator("details", { hasText: "Versiones 4.0 a 4.9" }).first();
    assert.equal(await group.getByText("v4.7.0").count(), 0, "las antiguas no deben venir ya en la página");
    await group.locator("summary").first().click();
    const release = group.locator("details", { hasText: "v4.7.0" });
    await release.locator("summary").click();
    assert.ok(await release.locator("li").first().isVisible());
    noJsErrors(s);
  });

  test("5.20.0 · se sube y se borra un documento desde la ficha de un jugador", { toca: ["plantilla"] }, async () => {
    await s.page.goto(BASE + "/plantilla", { waitUntil: "networkidle" });
    await visit(s, await firstDetail(s.page, "/plantilla"));
    // Los apartados de la ficha van plegados
    await s.page.evaluate(() => { for (let e = document.querySelector("#doc-file"); e; e = e.parentElement) if (e.tagName === "DETAILS") e.open = true; });
    const title = `Prueba ${Date.now()}`;
    await s.page.fill("#doc-title", title);
    await s.page.setInputFiles("#doc-file", { name: "prueba.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
    await s.page.getByRole("button", { name: "Guardar documento" }).click();
    const row = s.page.locator("li", { hasText: title });
    await row.first().waitFor({ state: "attached", timeout: 15_000 });
    await s.page.evaluate(() => { for (const b of document.querySelectorAll('[aria-label="Borrar documento"]')) for (let e = b; e; e = e.parentElement) if (e.tagName === "DETAILS") e.open = true; });
    await row.getByRole("button", { name: "Borrar documento" }).click();
    await confirmInApp(s.page);
    await row.waitFor({ state: "detached", timeout: 15_000 });
    noJsErrors(s);
  });

  test("una dirección que no existe enseña «Fuera de juego» dentro de la app y lleva a Inicio", { toca: ["marco"] }, async () => {
    for (const path of ["/esto-no-existe", "/partidos/00000000-0000-0000-0000-000000000000"]) {
      // Sin comprobar el 404: la app empieza a enviar la página (pantalla de carga) antes de saber que no existe
      await s.page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.ok(await s.page.getByText("Fuera de juego").isVisible(), `${path} no enseña la pantalla del club`);
      assert.ok(await s.page.locator('nav[aria-label="Menú principal"]:visible').first().isVisible(), `${path} pierde la barra de la app`);
    }
    await s.page.getByRole("link", { name: "Volver a Inicio" }).click();
    await s.page.waitForURL((u) => u.pathname === "/");
  });

  test("5.27.0 · al personalizar los permisos de alguien se parte de los de su perfil", { toca: ["gestion"] }, async () => {
    const { data: ruben } = await serviceDb().from("profiles").select("id").eq("email", "ruben@rayo.test").single();
    await visit(s, `/admin/usuarios/${ruben.id}`);
    // 5.34.0 · Sin personalizar no hay casillas: se lee lo que le da su perfil
    const see = s.page.getByRole("checkbox", { name: "Finanzas: Consultar" });
    assert.equal(await see.count(), 0, "sin personalizar no se debería poder tocar");
    const toggle = s.page.getByRole("checkbox", { name: "Finanzas: personalizar" });
    assert.match(await s.page.getByRole("listitem").filter({ has: toggle }).innerText(), /Gestiona/);
    await toggle.check();
    assert.ok(await see.isEnabled());
    assert.ok(await see.isChecked(), "personalizar no puede quitarle de golpe lo que ya tenía");
  });

  test("5.34.0 · Usuarios: por grupos, con filtros, y un jugador sin usuario lleva a crearle el acceso", { toca: ["gestion"] }, async () => {
    const db = serviceDb();
    await visit(s, "/admin/usuarios");
    const boss = s.page.getByRole("region", { name: /^Al mando/ });
    assert.ok(await boss.getByRole("link", { name: "Rubén López", exact: true }).isVisible());
    assert.ok(await s.page.getByRole("region", { name: /^Jugadores/ }).getByRole("link", { name: "Dani García", exact: true }).isVisible());

    const { data: dani } = await db.from("profiles").select("id").eq("email", "dani@rayo.test").single();
    try {
      await db.from("profiles").update({ must_change_password: true }).eq("id", dani.id);
      await visit(s, "/admin/usuarios?ver=provisional");
      assert.ok(await s.page.getByRole("link", { name: "Dani García", exact: true }).isVisible());
      assert.equal(await s.page.getByRole("link", { name: "Rubén López", exact: true }).count(), 0);
    } finally {
      await db.from("profiles").update({ must_change_password: false }).eq("id", dani.id);
    }

    await visit(s, "/admin/usuarios");
    await s.page.getByText("Ver quiénes").click();
    await s.page.getByRole("link", { name: /Óscar Cabrera/ }).click();
    await s.page.waitForURL((u) => u.pathname.startsWith("/plantilla/"));
    await s.page.getByText("Esta ficha no tiene usuario.").waitFor({ timeout: 10_000 });
  });

  test("la pantalla de la liga explica qué datos se traen y deja buscar la competición", { toca: ["partidos"] }, async () => {
    await visit(s, "/partidos/liga");
    const data = s.page.getByTestId("league-data");
    await data.getByText("Qué datos se traen").click(); // 5.27.0 · viene plegado
    for (const what of ["Partidos del Rayo", "Rivales", "Clasificación", "Plantilla", "Totales de cada jugador", "Acta de un partido"]) {
      assert.ok(await data.getByText(what, { exact: true }).isVisible(), `falta «${what}» en la explicación`);
    }
    assert.ok(await s.page.getByRole("button", { name: "Comprobar" }).isVisible());
    assert.ok(await s.page.getByRole("button", { name: "Buscar al Rayo en futormes" }).isVisible());
  });

  test("apuntar un gasto lo deja en la lista y baja el saldo", { toca: ["finanzas"] }, async () => {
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
    await s.page.getByRole("radio", { name: "Arbitrajes" }).check();
    await s.page.click('button[type="submit"]:has-text("Guardar gasto")');
    await s.page.waitForURL((u) => !u.pathname.endsWith("/nuevo"), { timeout: 15_000 });
    await s.page.goto(BASE + "/finanzas/movimientos", { waitUntil: "networkidle" });
    assert.ok(await s.page.getByText(concept).first().isVisible(), "el gasto no aparece en Movimientos");
    assert.equal(await balance(), before - 1234, "el saldo no ha bajado 12,34 €");
  });

  test("las pantallas principales caben en un móvil pequeño (320 px)", { toca: ["estilos", "marco"] }, async () => {
    await s.page.setViewportSize({ width: 320, height: 700 });
    for (const path of ["/", "/partidos", "/plantilla", "/loteria", "/finanzas", "/admin/usuarios", "/votaciones", "/perfil"]) await visit(s, path, { width: 320 });
    await s.page.setViewportSize(PHONE);
  });
});

describe("4.38.7 · cerrar ya la votación del MVP", { toca: ["partidos"] }, () => {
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

describe("4.38.8 · reabrir, cambiar la hora y repetir la gala del MVP", { toca: ["partidos"] }, () => {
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

  test("salud: un gestor no entra; el superadministrador lanza a mano el cierre del MVP y queda apuntado", { toca: ["gestion"], skip: !db && "sin Supabase local" }, async () => {
    const g = await signIn("ruben@rayo.test");
    await g.page.goto(`${BASE}/admin/salud`, { waitUntil: "networkidle" });
    assert.ok(!g.page.url().includes("/admin/salud"), "un gestor no debería ver la salud");
    await g.ctx.close();

    const s = await signIn("alvaro@rayo.test");
    await s.page.goto(`${BASE}/admin/salud`, { waitUntil: "networkidle" });
    await dismissOverlays(s.page);
    // 4.70.1 · La tarjeta «Fallos de la app» lleva al apartado Fallos de Uso (antes se quedaba en General)
    await s.page.getByRole("link", { name: /Fallos de la app/ }).click();
    await s.page.locator("#fallos").waitFor({ timeout: 15_000 });
    assert.match(s.page.url(), /\/admin\/uso\?d=7&v=fallos/);
    await s.page.goto(`${BASE}/admin/uso#fallos`, { waitUntil: "networkidle" });
    await s.page.locator("#fallos").waitFor({ timeout: 15_000 });
    await s.page.goto(`${BASE}/admin/salud`, { waitUntil: "networkidle" });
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

  test("votaciones sí/no: quitar un voto y reabrir una cerrada", { toca: ["votaciones", "gestion"], skip: !db && "sin Supabase local" }, async () => {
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

  test("auditoría: volver a como estaba y recuperar lo borrado", { toca: ["gestion"], skip: !db && "sin Supabase local" }, async () => {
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

describe("superadministrador · mantenimiento y altas", () => {
  const db = serviceDb();

  test("pone la app en mantenimiento: el jugador ve «Estamos de obras» y él sigue entrando", { toca: ["gestion", "marco"], skip: !db && "sin Supabase local" }, async () => {
    // El jugador entra antes: con el mantenimiento puesto, la página de entrada ya no enseña el formulario
    const j = await signIn(PEOPLE.dani);
    const s = await signIn(PEOPLE.superadmin);
    const msg = `Prueba: volvemos enseguida (${Date.now()})`;
    try {
      await s.page.goto(`${BASE}/admin/mandos`, { waitUntil: "networkidle" });
      const form = s.page.getByTestId("mandos-mantenimiento");
      await form.locator("#m-msg").fill(msg);
      await form.getByRole("button", { name: /Poner en mantenimiento/ }).click();
      await form.getByText("Mantenimiento puesto").first().waitFor({ timeout: 15_000 });

      await j.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      assert.equal(new URL(j.page.url()).pathname, "/mantenimiento", "el jugador sigue entrando en la app");
      assert.ok(await j.page.getByText("Estamos de obras").isVisible());
      assert.ok(await j.page.getByText(msg).isVisible(), "no sale el mensaje para el equipo");

      const anon = await anonymous();
      await anon.page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      assert.ok(await anon.page.getByTestId("login-maintenance").isVisible(), "la entrada no avisa del mantenimiento");
      await anon.ctx.close();

      await s.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      assert.equal(new URL(s.page.url()).pathname, "/");
      assert.ok(await s.page.getByText("Modo mantenimiento puesto: solo entras tú.").isVisible(), "no se le recuerda que está puesto");

      await s.page.goto(`${BASE}/admin/mandos`, { waitUntil: "networkidle" });
      await s.page.getByTestId("mandos-mantenimiento").getByRole("button", { name: "Quitar mantenimiento" }).click();
      await s.page.getByText("Mantenimiento quitado").first().waitFor({ timeout: 15_000 });
      await j.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      assert.equal(new URL(j.page.url()).pathname, "/", "el jugador no vuelve a entrar al quitarlo");
      noJsErrors(s);
    } finally {
      // Pase lo que pase, la app no se queda cerrada para el resto de pruebas
      await db.from("app_settings").update({ maintenance: false, maintenance_message: null }).eq("id", true);
      await j.ctx.close();
      await s.ctx.close();
    }
  });

  test("da de alta a un jugador con contraseña provisional y el nuevo entra y elige la suya", { toca: ["gestion"], skip: !db && "sin Supabase local" }, async () => {
    const email = `fichaje-${Date.now()}@rayo.test`;
    let uid;
    try {
      const s = await signIn(PEOPLE.superadmin);
      await s.page.goto(`${BASE}/admin/usuarios`, { waitUntil: "networkidle" });
      await s.page.getByText("Dar de alta a alguien").click();
      const form = s.page.locator("form", { has: s.page.getByRole("button", { name: "Dar de alta" }) });
      await form.locator('input[name="full_name"]').fill("Fichaje De Prueba");
      await form.locator('input[name="email"]').fill(email);
      await form.getByRole("button", { name: "Dar de alta" }).click();
      const done = s.page.getByText("Usuario creado: Fichaje De Prueba");
      await done.waitFor({ timeout: 20_000 });
      const password = (await s.page.locator("div.font-mono > div", { hasText: /^Contraseña:/ }).locator("b").innerText()).trim();
      assert.ok(password.length >= 8, `contraseña provisional rara: «${password}»`);
      noJsErrors(s);
      await s.ctx.close();

      const n = await anonymous();
      await n.page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      await n.page.fill("#email", email);
      await n.page.fill("#password", password);
      await n.page.click('button[type="submit"]');
      await n.page.waitForURL((u) => u.pathname === "/auth/nueva-clave", { timeout: 20_000 });
      assert.ok(await n.page.getByText("Has entrado con una contraseña provisional").isVisible());
      await n.page.fill("#password", "MiClaveNueva2026");
      await n.page.fill("#confirm", "MiClaveNueva2026");
      await n.page.getByRole("button", { name: "Guardar y entrar" }).click();
      await n.page.waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 20_000 });
      assert.ok(!new URL(n.page.url()).pathname.startsWith("/login"), "no ha entrado en la app");
      const { data: p } = await db.from("profiles").select("id, role, must_change_password").eq("email", email).single();
      uid = p.id;
      assert.equal(p.role, "player");
      assert.equal(p.must_change_password, false, "sigue con la contraseña provisional");
      assert.deepEqual(n.errors.filter((e) => !HYDRATION_RETRY.test(e)), []);
      await n.ctx.close();
    } finally {
      if (!uid) uid = (await db.from("profiles").select("id").eq("email", email).maybeSingle()).data?.id;
      if (uid) await db.auth.admin.deleteUser(uid);
    }
  });

  test("ensayo de la gala Rayos de Oro: del telón al palmarés, sin guardar nada", { toca: ["votaciones", "gestion"], timeout: 90_000 }, async () => {
    const s = await signIn(PEOPLE.superadmin);
    // 5.10.0 · Se apunta el volumen de la música para comprobar que suena y que se calla cuando toca
    await s.page.addInitScript(() => {
      const make = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () { const g = make.call(this); window.__music ??= g; return g; };
    });
    const volume = (test) => s.page.waitForFunction((t) => (t === "suena" ? window.__music?.gain.value > 0.3 : window.__music?.gain.value === 0), test, { timeout: 15_000 });
    await visit(s, "/admin/ensayo");
    await s.page.getByRole("button", { name: "Ensayar la gala" }).click();
    const gala = s.page.locator("#rv-gala");
    await gala.waitFor();
    await s.page.keyboard.press("ArrowRight");
    await s.page.keyboard.press("ArrowRight");
    await volume("suena");
    await gala.getByRole("button", { name: "Quitar el sonido" }).click();
    await volume("callada");
    await gala.getByRole("button", { name: "Poner el sonido" }).click();
    await volume("suena");
    // Telón, bienvenida, siete sobres (cerrado y abierto), cifras, app, discurso y palmarés
    // … y las menciones de oro, si los ganadores al azar dejan a alguien sin premio
    let after = null;
    for (let i = 0; i < 40 && !(await gala.getByRole("button", { name: "Salir" }).isVisible()); i++) {
      await s.page.keyboard.press("ArrowRight");
      if (after === null && await gala.getByRole("heading", { name: "Menciones de oro" }).isVisible()) after = await gala.locator("li").count();
    }
    if (after !== null) {
      assert.ok(after > 0, "la pantalla de menciones está vacía");
      assert.ok(await gala.getByText("🎖️ Menciones de oro").isVisible(), "el palmarés no trae las menciones");
    }
    assert.ok(await gala.getByText("El que más participa en la app").isVisible(), "el palmarés no trae los premios de la app");
    assert.equal(await gala.getByRole("button", { name: /Compartir/ }).count(), 0, "en el ensayo no se comparte");
    await gala.getByRole("button", { name: "Salir" }).click();
    await gala.waitFor({ state: "detached" });
    assert.equal(new URL(s.page.url()).pathname, "/admin/ensayo");
    noJsErrors(s);
    await s.ctx.close();
  });

  test("ensayo de las animaciones que se ven una vez", { toca: ["inicio", "gestion"], timeout: 60_000 }, async () => {
    const db = serviceDb();
    // Liga propia mientras dura la prueba; al acabar vuelve la que hubiera (otras pruebas dejan una sin partidos)
    const { data: had } = await db.from("league_sync").select("competition, competition_name, team").eq("id", 1).maybeSingle();
    const { data: free } = await db.from("matches").select("id").eq("competition", "league").is("league_competition", null);
    const ids = free.map((m) => m.id);
    const league = { competition: "999999901", competition_name: "F7 - LIGA 4ª DIVISIÓN APERTURA | GRUPO I", team: "1" };
    for (const r of [
      await db.from("league_competitions").upsert({ competition: league.competition, name: league.competition_name, team: "1" }),
      await db.from("league_sync").upsert({ id: 1, ...league }),
      await db.from("matches").update({ league_competition: league.competition }).in("id", ids),
    ]) assert.equal(r.error, null);
    try {
      const s = await signIn(PEOPLE.superadmin);
      await visit(s, "/admin/ensayo");
      const show = s.page.locator("#rv-relevo");
      // Botón del ensayo, algo que tiene que salir y botón con el que se cierra
      for (const [button, text, close] of [
        ["Se acabó el Apertura", "Más goles", "Apagar los focos"],
        ["Empieza la Clausura", "Próximo partido", "¡A por ella!"],
        ["Se acabó la temporada", "Más goles", "Apagar los focos"],
        ["Vuelve el Rayo", "Próximo partido", "¡Vamos!"],
        ["Primer día de un fichaje", "El próximo partido", "¡Aúpa Rayo!"],
        ["Mañana de partido", "Hoy", "¡Vamos!"],
        ["Primer gol", "Tu primer gol", "¡A por otro!"],
        ["50 partidos", "victorias", "¡A por más!"],
      ]) {
        await s.page.getByRole("button", { name: button }).click();
        await show.getByText(text).first().waitFor();
        await show.getByRole("button", { name: close }).click();
        await show.waitFor({ state: "detached" });
      }
      noJsErrors(s);
      await s.ctx.close();
    } finally {
      for (const r of [
        await db.from("matches").update({ league_competition: null }).in("id", ids),
        had ? await db.from("league_sync").update(had).eq("id", 1) : await db.from("league_sync").delete().eq("id", 1),
        await db.from("league_competitions").delete().eq("competition", league.competition),
      ]) assert.equal(r.error, null);
    }
  });

  // 5.35.0 · El tiempo: el cielo de la portada, «Según el tiempo» en Estadísticas y el dato en la ficha del partido
  test("el tiempo de los partidos se ve en la portada, en Estadísticas y en la ficha", { toca: ["inicio", "partidos"] }, async () => {
    const db = serviceDb();
    const { data: games, error } = await db.from("matches").select("id, match_date, kickoff").eq("status", "played").neq("competition", "friendly").order("match_date").limit(5);
    assert.equal(error, null);
    const ids = games.map((g) => g.id);
    const s = await signIn(PEOPLE.superadmin);
    try {
      const rows = games.map((g) => ({ match_id: g.id, match_at: `${g.match_date}T${g.kickoff}`, temp: 8, rain_mm: 2.4, wind: 12, code: 61, night: true }));
      assert.equal((await db.from("match_weather").upsert(rows)).error, null);
      await visit(s, "/partidos/estadisticas");
      const board = s.page.getByRole("region", { name: "Según el tiempo" });
      await board.getByText("Lluvia", { exact: true }).waitFor();
      await visit(s, `/partidos/${ids[0]}`);
      await s.page.getByText("8° · Lluvia").waitFor();
      for (const [sky, cls] of [["lluvia", "wx-k-rain"], ["niebla", "wx-k-fog"], ["helada", "wx-frost"]]) {
        await visit(s, `/?cielo=${sky}`);
        assert.equal(await s.page.locator(`.matchday .${cls}`).count(), 1, sky);
      }
      noJsErrors(s);
      await s.ctx.close();
    } finally {
      assert.equal((await db.from("match_weather").delete().in("match_id", ids)).error, null);
    }
  });
});
