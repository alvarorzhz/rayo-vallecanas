// Sin iniciar sesión: la entrada, las páginas públicas y las que piden entrar.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { BASE, PEOPLE, anonymous, eventually, profileIds, serviceDb, withBrowser } from "./helpers.mjs";

const db = serviceDb();
withBrowser();

describe("sin iniciar sesión", () => {
  test("las páginas privadas llevan a la entrada y las públicas se ven", async () => {
    const { ctx, page } = await anonymous();
    for (const path of ["/finanzas", "/plantilla", "/admin/usuarios", "/la-voz"]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/login", `${path} debería pedir entrar`);
    }
    for (const path of ["/login", "/privacidad", "/privacidad/equipo", "/noticias", "/club", "/club/partidos", "/club/clasificacion"]) {
      const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(res?.status(), 200, path);
    }
    // Una noticia que no es pública no existe para quien no ha entrado
    const res = await page.goto(BASE + "/noticias/no-existe-esta-noticia", { waitUntil: "networkidle" });
    assert.equal(res?.status(), 404);
    assert.ok(await page.getByText("Fuera de juego").isVisible(), "la noticia que no existe no enseña la pantalla del club");
    await ctx.close();
  });

  test("5.24.0 · cada política de privacidad se enlaza desde su sitio", async () => {
    const { ctx, page } = await anonymous();
    for (const [path, href, title] of [["/club", "/privacidad", "Política de privacidad"], ["/noticias", "/privacidad", "Política de privacidad"], ["/login", "/privacidad/equipo", "Privacidad del equipo"]]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await page.locator(`a[href="${href}"]`).first().click();
      await page.waitForURL(BASE + href);
      assert.ok(await page.getByRole("heading", { level: 1, name: title, exact: true }).isVisible(), `${path} no lleva a «${title}»`);
    }
    await ctx.close();
  });

  test("5.19.0 · las imágenes para compartir piden sesión", async () => {
    for (const path of ["/api/cromo", "/api/liga/15868/imagen", "/api/noticias/x/imagen", "/api/loteria/x/cartel"]) {
      const r = await fetch(BASE + path, { redirect: "manual" });
      assert.equal(new URL(r.headers.get("location") ?? "/", BASE).pathname, "/login", path);
    }
  });

  // 5.17.0 · La portada es la web del club, salvo para quien ya usa la app
  test("la portada lleva a la web a quien no ha entrado nunca y al login a quien usa la app", async () => {
    const to = async (cookie) => {
      const r = await fetch(`${BASE}/`, { redirect: "manual", headers: cookie ? { cookie } : {} });
      return new URL(r.headers.get("location"), BASE).pathname;
    };
    assert.equal(await to(), "/club");
    assert.equal(await to("rv-app=1"), "/login");
    assert.equal(await to("sb-127-auth-token=caducada"), "/login");
    // La app instalada, sin haber entrado todavía: al login
    const { ctx, page, errors } = await anonymous();
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/club");
    assert.ok(await page.getByRole("heading", { level: 1, name: "Rayo Vallecañas" }).isVisible());
    await ctx.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await page.goto(`${BASE}/`);
    await page.waitForURL("**/login");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // 5.16.0 · Google puede guardar la web del club y La Voz pública, y nada más
  test("solo la web del club y las noticias se abren a los buscadores", async () => {
    const tag = async (path) => (await fetch(BASE + path, { redirect: "manual" })).headers.get("x-robots-tag");
    for (const path of ["/club", "/club/partidos", "/club/clasificacion", "/noticias", "/", "/escudo.png", "/icons/icon-192.png", "/favicon.ico"]) assert.equal(await tag(path), null, `${path} debería poder salir en Google`);
    for (const path of ["/login", "/plantilla", "/clubes", "/club/otra", "/club/partidos/otra", "/rifa/x", "/privacidad", "/privacidad/equipo"]) assert.match((await tag(path)) ?? "", /noindex/, `${path} no debería salir en Google`);
    // El archivo de Search Console se lee sin pasar por la entrada
    const google = await fetch(`${BASE}/google647fdfc69151380f.html`, { redirect: "manual" });
    assert.equal(google.status, 200);
    assert.equal(await google.text(), "google-site-verification: google647fdfc69151380f.html");
    const map = await (await fetch(`${BASE}/sitemap.xml`)).text();
    for (const path of ["/club", "/club/partidos", "/club/clasificacion"]) {
      const html = await (await fetch(BASE + path)).text();
      assert.match(html, /<meta name="robots" content="index, follow"/, path);
      // 5.21.2 · El escudo que Google pone junto al nombre: anunciado una vez y sin nada que impida leerlo
      assert.equal(html.match(/<link rel="icon" href="\/favicon\.ico/g)?.length, 1, `${path}: icono repetido o sin anunciar`);
      assert.ok(html.includes('<link rel="icon" href="/icons/icon-192.png"'), `${path}: sin icono grande`);
      assert.ok(html.includes(`${path}"/>`) && /rel="canonical"/.test(html), `${path} sin dirección única`);
      assert.ok(map.includes(`${path}</loc>`), `${path} no está en el mapa del sitio`);
    }
  });

  // 5.18.0 · Calendario, resultados y clasificación, sin entrar
  test("desde la web se llega al calendario y a la clasificación", async () => {
    const { ctx, page, errors } = await anonymous();
    await page.goto(`${BASE}/club`, { waitUntil: "networkidle" });
    const nav = page.getByRole("navigation", { name: "Web del club" });
    await nav.getByRole("link", { name: "Partidos" }).click();
    await page.getByRole("heading", { level: 1, name: "Calendario y resultados" }).waitFor();
    assert.ok(await page.getByRole("heading", { name: "Resultados", exact: true }).isVisible());
    await nav.getByRole("link", { name: "Clasificación" }).click();
    await page.getByRole("heading", { level: 1, name: "Clasificación" }).waitFor();
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // 5.22.0 · Las visitas de la web se cuentan sin saber de quién son
  test("la web cuenta la visita una vez, con lo que mira y de dónde viene, y no al equipo", { skip: !db && "sin Supabase local" }, async () => {
    const totals = async () => {
      const { data } = await db.from("web_visits").select("page, source, views, visits, people");
      const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0);
      return { views: sum(data, "views"), visits: sum(data, "visits"), people: sum(data, "people"), google: sum(data.filter((r) => r.source === "google"), "visits"), partidos: sum(data.filter((r) => r.page === "partidos"), "views") };
    };
    const person = async (cookies = []) => {
      const { ctx, page, errors } = await anonymous();
      await ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { value: false }));
      await ctx.setExtraHTTPHeaders({ "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1" });
      await ctx.addCookies(cookies);
      return { ctx, page, errors };
    };
    const before = await totals();
    const counted = (page) => page.waitForResponse((r) => r.url().endsWith("/api/visita"));
    const { ctx, page, errors } = await person();
    await Promise.all([counted(page), page.goto(`${BASE}/club`, { referer: "https://www.google.com/" })]);
    await Promise.all([counted(page), page.getByRole("navigation", { name: "Web del club" }).getByRole("link", { name: "Partidos" }).click()]);
    // Recargar no suma
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    assert.deepEqual(await totals(), { views: before.views + 2, visits: before.visits + 1, people: before.people + 1, google: before.google + 1, partidos: before.partidos + 1 });
    const cookie = (await ctx.cookies()).find((c) => c.name === "rv-visita");
    assert.equal(cookie?.value, "1", "la cookie no lleva ningún identificador");
    assert.ok(cookie.expires > 0 && cookie.expires * 1000 - Date.now() <= 24 * 3600_000 + 5000, "caduca a medianoche");
    assert.deepEqual(errors, []);
    await ctx.close();
    // Quien usa la app no cuenta
    const team = await person([{ name: "rv-app", value: "1", url: BASE }]);
    await Promise.all([counted(team.page), team.page.goto(`${BASE}/club`)]);
    assert.equal((await totals()).views, before.views + 2);
    await team.ctx.close();
  });

  test("con una contraseña mala no entra y se lo dice", async () => {
    const { ctx, page, errors } = await anonymous();
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.fill("#email", PEOPLE.dani);
    await page.fill("#password", "NoEsLaBuena123");
    await page.click('button[type="submit"]');
    await page.getByText("Email o contraseña incorrectos").waitFor({ timeout: 15_000 });
    assert.equal(new URL(page.url()).pathname, "/login");
    assert.equal(await page.inputValue("#email"), PEOPLE.dani, "se borra el email escrito");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // 5.7.1 · Quien no se acuerda de su email también puede pedir ayuda, y la pantalla no dice si tiene cuenta
  test("recuperar acceso: avisa a los gestores solo con el nombre", { skip: !db && "sin Supabase local" }, async () => {
    // Los topes por hora cuentan los avisos de otras pasadas de esta prueba
    await db.from("access_log").delete().like("detail", "Pidió ayuda a un gestor%");
    const { data: last } = await db.from("push_log").select("id").order("id", { ascending: false }).limit(1).maybeSingle();
    const { [PEOPLE.dani]: dani } = await profileIds(db, [PEOPLE.dani]);
    const { ctx, page, errors } = await anonymous();
    await page.goto(`${BASE}/auth/recuperar`, { waitUntil: "networkidle" });
    const ask = async (name) => {
      await page.fill("#name", name);
      await page.getByRole("button", { name: "Avisar a un gestor" }).click();
      return eventually(async () => (await db.from("push_log").select("title, url").gt("id", last?.id ?? 0).order("id", { ascending: false }).limit(1).maybeSingle()).data, `no sale el aviso de ${name}`);
    };
    assert.deepEqual(await ask("dani garcia"), { title: "🔑 Dani García no puede entrar", url: `/admin/usuarios/${dani}` });
    await page.getByText(/Los gestores ya tienen el aviso|No hemos podido mandar el aviso/).waitFor({ timeout: 15_000 });
    assert.equal(await page.inputValue("#name"), "dani garcia", "se borra el nombre escrito");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});
