// Sin iniciar sesión: la entrada, las páginas públicas y las que piden entrar.
import assert from "node:assert/strict";
import { BASE, PASSWORD, PEOPLE, anonymous, eventually, profileIds, serviceDb, withBrowser, describe, test } from "./helpers.mjs";

const db = serviceDb();
withBrowser();

describe("sin iniciar sesión", () => {
  test("las páginas privadas llevan a la entrada y las públicas se ven", { toca: ["publico", "voz", "marco", "estilos"] }, async () => {
    const { ctx, page } = await anonymous();
    for (const path of ["/finanzas", "/plantilla", "/admin/usuarios", "/la-voz"]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/login", `${path} debería pedir entrar`);
    }
    for (const path of ["/login", "/privacidad", "/privacidad/equipo", "/noticias", "/club", "/club/partidos", "/club/clasificacion", "/club/juega"]) {
      const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
      assert.equal(res?.status(), 200, path);
    }
    // Una noticia que no es pública no existe para quien no ha entrado
    const res = await page.goto(BASE + "/noticias/no-existe-esta-noticia", { waitUntil: "networkidle" });
    assert.equal(res?.status(), 404);
    assert.ok(await page.getByText("Fuera de juego").isVisible(), "la noticia que no existe no enseña la pantalla del club");
    await ctx.close();
  });

  test("5.32.1 · el escudo no salta si el iPhone da al principio una pantalla más corta", { toca: ["marco", "estilos"] }, async () => {
    // La app instalada en un iPhone: 874 de alto, pero al cargar la página iOS dice 812 durante unas décimas
    const { ctx, page } = await anonymous({ width: 402, height: 812 });
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "standalone", { get: () => true });
        Object.defineProperty(screen, "width", { get: () => 402 });
        Object.defineProperty(screen, "height", { get: () => 874 });
      });
      await page.route("**/_next/static/**/*.js", () => {}); // sin arrancar, el escudo se queda puesto
      await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
      // 5.32.2 · El iPhone abre con la imagen de arranque de su medida; el escudo de la página la releva sin volver a entrar
      const start = await page.evaluate(() => ({
        crest: getComputedStyle(document.querySelector("#splash .splash-escudo")).animationName,
        title: getComputedStyle(document.querySelector("#splash .splash-titulo")).animationName,
        images: [...document.querySelectorAll('link[rel="apple-touch-startup-image"]')].filter((l) => l.media.includes("(device-width: 402px) and (device-height: 874px)")).map((l) => l.href),
      }));
      assert.deepEqual([start.crest, start.title], ["splash-latido", "none"], "el escudo vuelve a hacer su entrada");
      assert.equal(start.images.length, 1, "falta la imagen de arranque de este iPhone");
      const image = await fetch(start.images[0]);
      assert.deepEqual([image.status, image.headers.get("content-type")], [200, "image/png"]);
      const look = () => page.evaluate(() => {
        // Sin el latido, que mueve un poco el escudo
        const crest = document.querySelector("#splash .splash-escudo");
        crest.style.animation = "none";
        return { crest: Math.round(crest.getBoundingClientRect().top), bottom: Math.round(document.getElementById("splash").getBoundingClientRect().bottom) };
      });
      const short = await look();
      await page.setViewportSize({ width: 402, height: 874 });
      assert.deepEqual(await look(), short, "el escudo se mueve al llegar la altura de verdad");
      assert.equal(short.bottom, 874, "la pantalla de carga tapa hasta abajo, también la barra del menú");
    } finally { await ctx.close(); }
  });

  test("5.28.0 · la afición se suscribe a los partidos desde la web del club", { toca: ["publico"] }, async () => {
    const { ctx, page, errors } = await anonymous();
    await page.goto(BASE + "/club/partidos", { waitUntil: "networkidle" });
    await page.getByText("Llévate los partidos a tu calendario").click();
    const href = await page.getByRole("link", { name: "iPhone, iPad o Mac" }).getAttribute("href");
    assert.match(href, /^webcal:\/\/.+\/club\/calendario\.ics$/);
    const r = await fetch(BASE + "/club/calendario.ics", { redirect: "manual" });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /text\/calendar/);
    const ics = await r.text();
    assert.match(ics, /BEGIN:VEVENT/);
    assert.doesNotMatch(ics.replace(/\r\n /g, ""), /\/partidos\/[0-9a-f]{8}-/, "enlaza a la app");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test("5.24.0 · cada política de privacidad se enlaza desde su sitio", { toca: ["publico"] }, async () => {
    const { ctx, page } = await anonymous();
    for (const [path, href, title] of [["/club", "/privacidad", "Política de privacidad"], ["/noticias", "/privacidad", "Política de privacidad"], ["/login", "/privacidad/equipo", "Privacidad del equipo"]]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await page.locator(`a[href="${href}"]`).first().click();
      await page.waitForURL(BASE + href);
      assert.ok(await page.getByRole("heading", { level: 1, name: title, exact: true }).isVisible(), `${path} no lleva a «${title}»`);
    }
    await ctx.close();
  });

  test("5.19.0 · las imágenes para compartir piden sesión", { toca: ["publico", "partidos", "plantilla", "sorteos", "voz"] }, async () => {
    for (const path of ["/api/cromo", "/api/liga/15868/imagen", "/api/noticias/x/imagen", "/api/loteria/x/cartel"]) {
      const r = await fetch(BASE + path, { redirect: "manual" });
      assert.equal(new URL(r.headers.get("location") ?? "/", BASE).pathname, "/login", path);
    }
  });

  // 5.17.0 · La portada es la web del club, salvo para quien ya usa la app
  // 5.24.1 · Se ve en la propia «/», sin saltos: /club lleva a «/», menos a quien usa la app
  test("la portada es la web para quien no ha entrado nunca y lleva al login a quien usa la app", { toca: ["publico", "marco"] }, async () => {
    const get = async (path, headers = {}) => {
      const r = await fetch(BASE + path, { redirect: "manual", headers });
      const to = r.headers.get("location");
      return to ? `${r.status} ${new URL(to, BASE).pathname}${new URL(to, BASE).search}` : r.status;
    };
    assert.equal(await get("/"), 200);
    assert.equal(await get("/?utm_source=instagram"), 200);
    assert.equal(await get("/club?utm_source=instagram"), "308 /");
    assert.equal(await get("/club/"), "308 /club");
    assert.equal(await get("/", { "x-rv-check": "1" }), "307 /login", "la comprobación del service worker no recibe la web");
    for (const cookie of ["rv-app=1", "sb-127-auth-token=caducada"]) {
      assert.match(String(await get("/", { cookie })), /^307 \/login/, cookie);
      assert.equal(await get("/club", { cookie }), 200, `${cookie}: tiene que poder ver la web en /club`);
    }
    const { ctx, page, errors } = await anonymous();
    // Con el móvil en oscuro, la web sigue con sus colores aunque ahora esté en «/»
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/");
    assert.ok(await page.getByRole("heading", { level: 1, name: "Rayo Vallecañas" }).isVisible());
    const dark = () => page.evaluate(() => document.documentElement.classList.contains("oscuro"));
    assert.equal(await dark(), false, "la web del club sale en oscuro");
    // De La Voz se vuelve a la portada de la web
    await page.goto(`${BASE}/noticias`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Rayo Vallecañas: web del club" }).click();
    await page.getByRole("heading", { name: "Quiénes somos" }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/");
    // La app instalada, sin haber entrado todavía: al login
    await ctx.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await page.goto(`${BASE}/`);
    await page.waitForURL("**/login");
    assert.equal(await dark(), true, "la entrada sí sigue el modo del móvil");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // 5.24.1 · La web y el Inicio comparten «/»: lo visto antes de entrar no puede quedarse guardado como Inicio
  test("quien ve la web y luego entra en la app tiene su Inicio en «/», también al volver a abrirla", { toca: ["publico", "marco", "inicio"] }, async () => {
    const { ctx, page, errors } = await anonymous();
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await eventually(() => page.evaluate(() => !!navigator.serviceWorker.controller), "el service worker no toma el mando");
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Soy del equipo" }).click();
    await page.fill("#email", PEOPLE.javi);
    await page.fill("#password", PASSWORD);
    await page.click('button[type="submit"]');
    const menu = page.locator('nav[aria-label="Menú principal"]:visible');
    const inApp = async (when) => {
      await menu.waitFor({ timeout: 20_000 });
      assert.equal(new URL(page.url()).pathname, "/", when);
      assert.equal(await page.locator("[data-rv-web]").count(), 0, `${when}: sale la web en vez de Inicio`);
    };
    await inApp("al entrar");
    for (const when of ["al recargar", "al volver a abrir"]) {
      await page.goto(`${BASE}/`);
      await inApp(when);
    }
    // Y la web se sigue pudiendo ver, en /club
    await page.goto(`${BASE}/club`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/club");
    assert.equal(await page.locator("[data-rv-web]").count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // 5.24.1 · Aviso de Search Console «Duplicada: Google ha elegido una versión canónica diferente»
  test("el mapa del sitio solo lleva direcciones que se declaran a sí mismas como la buena", { toca: ["publico", "voz"], skip: !db && "sin Supabase local" }, async () => {
    const canonical = async (path) => {
      const r = await fetch(BASE + path, { redirect: "manual" });
      assert.equal(r.status, 200, `${path} no se abre a la primera`);
      const html = await r.text();
      assert.match(html, /<meta name="robots" content="index, follow"/, path);
      const all = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(all.length, 1, `${path}: ${all.length} direcciones únicas`);
      assert.match(all[0], /^https?:\/\//, `${path}: tiene que ser absoluta`);
      return new URL(all[0]).href;
    };
    const map = await (await fetch(`${BASE}/sitemap.xml`)).text();
    const urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
    assert.equal(new Set(urls.map(String)).size, urls.length, "direcciones repetidas");
    const paths = urls.map((u) => u.pathname);
    for (const path of ["/", "/club/partidos", "/club/clasificacion", "/club/juega", "/noticias"]) assert.ok(paths.includes(path), `falta ${path}`);
    const news = paths.filter((p) => /^\/noticias\/[a-z0-9-]+$/.test(p));
    assert.deepEqual(paths.filter((p) => !["/", "/club/partidos", "/club/clasificacion", "/club/juega", "/noticias", ...news].includes(p)), [], "sobran direcciones");
    for (const u of urls) {
      assert.equal(await canonical(u.pathname), u.href);
      assert.equal(await canonical(`${u.pathname}?utm_source=instagram&fbclid=x`), u.href, "con añadidos, la limpia");
    }
    // Una crónica recién publicada (el mapa del sitio se guarda una hora: puede no llevarla todavía)
    const slug = `cronica-e2e-${Date.now()}`;
    const { error } = await db.from("news_articles").insert({ kind: "cronica", title: "Crónica de prueba", body: "Texto de prueba.", status: "published", published_at: new Date().toISOString(), is_public: true, public_slug: slug });
    assert.equal(error, null);
    try {
      for (const extra of ["", "?utm_source=instagram"]) assert.equal(await canonical(`/noticias/${slug}${extra}`), new URL(`/noticias/${slug}`, urls[0]).href);
    } finally {
      await db.from("news_articles").delete().eq("public_slug", slug);
    }
  });

  test("5.45.0 · La Voz en la web: secciones y buscador", { toca: ["publico", "voz"], skip: !db && "sin Supabase local" }, async () => {
    const slug = `entrevista-e2e-${Date.now()}`;
    const word = `zurriagazo${Date.now()}`;
    const { error } = await db.from("news_articles").insert([
      { kind: "entrevista", title: "Entrevista de prueba", body: `Aquel ${word} fue a la escuadra.`, status: "published", published_at: new Date().toISOString(), is_public: true, public_slug: slug },
      { kind: "entrevista", title: "Entrevista que no es pública", body: `Aquel ${word}.`, status: "published", published_at: new Date().toISOString(), is_public: false },
    ]);
    assert.equal(error, null);
    const { ctx, page, errors } = await anonymous();
    try {
      await page.goto(`${BASE}/noticias/buscar?q=${word}`, { waitUntil: "networkidle" });
      await page.getByText(`1 noticia con «${word}»`).waitFor();
      assert.equal(await page.getByText("Entrevista que no es pública").count(), 0);
      await page.getByRole("link", { name: "Entrevistas" }).click();
      await page.getByRole("heading", { level: 1, name: "Entrevistas" }).waitFor();
      await page.getByRole("button", { name: "Buscar en La Voz" }).click();
      await page.getByRole("searchbox").fill("nadaquever999");
      await page.getByRole("searchbox").press("Enter");
      await page.getByText("No hay ninguna noticia con esas palabras.", { exact: false }).waitFor();
      assert.equal((await page.goto(`${BASE}/noticias/seccion/otra`)).status(), 404);
      for (const path of ["/noticias/buscar?q=x", "/noticias/seccion/cronica"]) assert.match(await (await fetch(BASE + path)).text(), /<meta name="robots" content="noindex, follow"/, path);
      assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
    } finally {
      await ctx.close();
      await db.from("news_articles").delete().like("body", `%${word}%`);
    }
  });

  // 5.16.0 · Google puede guardar la web del club y La Voz pública, y nada más
  test("solo la web del club y las noticias se abren a los buscadores", { toca: ["publico", "voz"] }, async () => {
    const tag = async (path) => (await fetch(BASE + path, { redirect: "manual" })).headers.get("x-robots-tag");
    for (const path of ["/club", "/club/partidos", "/club/clasificacion", "/club/juega", "/noticias", "/", "/escudo.png", "/icons/icon-192.png", "/favicon.ico"]) assert.equal(await tag(path), null, `${path} debería poder salir en Google`);
    for (const path of ["/login", "/plantilla", "/clubes", "/club/otra", "/club/partidos/otra", "/rifa/x", "/privacidad", "/privacidad/equipo"]) assert.match((await tag(path)) ?? "", /noindex/, `${path} no debería salir en Google`);
    // El archivo de Search Console se lee sin pasar por la entrada
    const google = await fetch(`${BASE}/google647fdfc69151380f.html`, { redirect: "manual" });
    assert.equal(google.status, 200);
    assert.equal(await google.text(), "google-site-verification: google647fdfc69151380f.html");
    for (const path of ["/", "/club/partidos", "/club/clasificacion", "/club/juega"]) {
      const html = await (await fetch(BASE + path)).text();
      assert.match(html, /<meta name="robots" content="index, follow"/, path);
      // 5.21.2 · El escudo que Google pone junto al nombre: anunciado una vez y sin nada que impida leerlo
      assert.equal(html.match(/<link rel="icon" href="\/favicon\.ico/g)?.length, 1, `${path}: icono repetido o sin anunciar`);
      assert.ok(html.includes('<link rel="icon" href="/icons/icon-192.png"'), `${path}: sin icono grande`);
    }
  });

  // 5.40.0 · Quien escribe desde la web llega a la bandeja de los gestores
  test("«Juega con nosotros»: de la portada al formulario, y el mensaje a Gestión", { toca: ["publico", "gestion"], skip: !db && "sin Supabase local" }, async () => {
    const clean = () => db.from("web_messages").delete().gte("created_at", "2000-01-01");
    await clean();
    const { ctx, page, errors } = await anonymous();
    try {
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      assert.ok(await page.getByRole("heading", { name: "Últimos resultados" }).isVisible());
      assert.ok(await page.getByRole("heading", { name: "El goleador" }).isVisible());
      await page.getByRole("link", { name: "Quiero probar" }).click();
      await page.getByRole("heading", { level: 1, name: "Juega con nosotros" }).waitFor();
      await page.getByLabel("Tu nombre").fill("Marcos Prueba");
      await page.getByRole("radio", { name: "Medio" }).check();
      await page.getByLabel("Tu teléfono o tu email").fill("12345");
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Enviar" }).click();
      await page.getByText("Revisa tu teléfono o tu email").waitFor();
      assert.equal(await page.getByLabel("Tu nombre").inputValue(), "Marcos Prueba", "un fallo no borra lo escrito");
      await page.getByLabel("Tu teléfono o tu email").fill("600 123 456");
      await page.getByRole("button", { name: "Enviar" }).click();
      await page.getByText("¡Recibido!").waitFor();
      // La casilla que solo rellenan los robots: se les dice que sí y no se guarda nada
      await page.goto(`${BASE}/club/juega?para=patrocinar`, { waitUntil: "networkidle" });
      await page.getByLabel("Tu nombre").fill("Robot");
      await page.getByLabel("Tu negocio").fill("Spam");
      await page.getByLabel("Tu teléfono o tu email").fill("spam@ejemplo.es");
      await page.locator('input[name="web"]').evaluate((el) => { el.value = "https://spam.example"; });
      await page.getByRole("button", { name: "Enviar" }).click();
      await page.getByText("¡Recibido!").waitFor();
      const { data } = await db.from("web_messages").select("name, contact, position, kind");
      assert.deepEqual(data, [{ name: "Marcos Prueba", contact: "34600123456", position: "medio", kind: "probar" }]);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); await clean(); }
  });

  // 5.18.0 · Calendario, resultados y clasificación, sin entrar
  test("desde la web se llega al calendario y a la clasificación", { toca: ["publico"] }, async () => {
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
  test("la web cuenta la visita una vez, con lo que mira y de dónde viene, y no al equipo", { toca: ["publico"], skip: !db && "sin Supabase local" }, async () => {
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
    await Promise.all([counted(page), page.goto(`${BASE}/`, { referer: "https://www.google.com/" })]);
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

  test("con una contraseña mala no entra y se lo dice", { toca: ["publico"] }, async () => {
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
  test("recuperar acceso: avisa a los gestores solo con el nombre", { toca: ["publico"], skip: !db && "sin Supabase local" }, async () => {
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
