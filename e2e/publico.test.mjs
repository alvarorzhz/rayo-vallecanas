// Sin iniciar sesión: la entrada, las páginas públicas y las que piden entrar.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { BASE, PEOPLE, anonymous, withBrowser } from "./helpers.mjs";

withBrowser();

describe("sin iniciar sesión", () => {
  test("las páginas privadas llevan a la entrada y las públicas se ven", async () => {
    const { ctx, page } = await anonymous();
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
});
