// 5.28.0 · Los formularios no pierden lo escrito si el servidor dice que no, y los logos que pesan se reducen solos.
import assert from "node:assert/strict";
import { BASE, PASSWORD, PEOPLE, confirmInApp, eventually, noJsErrors, profileIds, serviceDb, signIn, withBrowser, describe, test } from "./helpers.mjs";

const db = serviceDb();
withBrowser();

/** Una imagen de ruido (no se comprime, así que pesa) con una esquina transparente. */
const heavyPng = (page, side) => page.evaluate(async (side) => {
  const c = document.createElement("canvas");
  c.width = c.height = side;
  const g = c.getContext("2d");
  const d = g.createImageData(side, side);
  for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, i + 65536));
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
  g.putImageData(d, 0, 0);
  g.clearRect(0, 0, side / 2, side / 2);
  const url = c.toDataURL("image/png");
  return url.slice(url.indexOf(",") + 1);
}, side).then((b64) => Buffer.from(b64, "base64"));

describe("formularios", { skip: !db && "sin Supabase local" }, () => {
  test("5.31.2 · guardar dos veces los permisos de una persona no deshace lo guardado la primera", { toca: ["gestion", "estilos"] }, async (t) => {
    const { data, error } = await db.auth.admin.createUser({ email: `permisos-${Date.now()}@rayo.test`, password: crypto.randomUUID(), email_confirm: true, user_metadata: { full_name: "Prueba Permisos" } });
    assert.equal(error, null);
    const uid = data.user.id;
    t.after(() => db.auth.admin.deleteUser(uid));
    const s = await signIn(PEOPLE.superadmin);
    const page = s.page;
    await page.goto(`${BASE}/admin/usuarios/${uid}`, { waitUntil: "networkidle" });
    const perms = async () => (await db.from("user_permissions").select("module, can_read, can_create").eq("user_id", uid)).data;
    const save = () => page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.check('input[name="material.custom"]');
    await page.check('input[name="material.create"]');
    await save();
    await eventually(async () => (await perms()).length, "no se han guardado los permisos");
    await page.getByRole("status").first().waitFor();
    assert.ok(await page.isChecked('input[name="material.custom"]'), "la casilla se ha desmarcado sola al guardar");
    await page.fill("#phone", "600111222");
    await save();
    await eventually(async () => (await db.from("profiles").select("phone").eq("id", uid).single()).data.phone === "600111222", "no se ha guardado el teléfono");
    assert.deepEqual(await perms(), [{ module: "material", can_read: false, can_create: true }], "el segundo guardado ha quitado el permiso");
    noJsErrors(s);
    await s.ctx.close();
  });

  test("un gasto con el importe mal escrito conserva lo demás, y «Guardar y apuntar otro» sí vacía", { toca: ["finanzas", "estilos"] }, async (t) => {
    const s = await signIn(PEOPLE.gestor);
    const page = s.page;
    const concept = `Gasto e2e ${Date.now()}`;
    t.after(() => db.from("finance_movements").delete().like("concept", `${concept}%`));
    await page.goto(`${BASE}/finanzas/nuevo?tipo=gasto`, { waitUntil: "networkidle" });
    const fill = async (n, amount) => {
      await page.fill("#amount", amount);
      await page.fill("#concept", `${concept} ${n}`);
      await page.locator("input[name=category_id]").first().check({ force: true });
      await page.selectOption("#method", "bizum");
      await page.fill("#counterparty", "Ferretería");
      await page.fill("#notes", "Con factura");
    };
    const save = async () => {
      await page.getByRole("button", { name: "Guardar y apuntar otro" }).click();
      await page.waitForFunction(() => location.search.includes("ok=1") && document.querySelector("#concept")?.value === "", null, { timeout: 15_000 });
      await page.waitForLoadState("networkidle");
      assert.equal(await page.inputValue("#notes"), "", "no se ha vaciado tras guardar");
    };
    await fill(1, "doce");
    await page.getByRole("button", { name: "Guardar y apuntar otro" }).click();
    await page.getByText(/Importe no válido/).waitFor({ timeout: 15_000 });
    assert.deepEqual(
      await Promise.all(["#amount", "#concept", "#method", "#counterparty", "#notes"].map((q) => page.inputValue(q))),
      ["doce", `${concept} 1`, "bizum", "Ferretería", "Con factura"], "el error ha vaciado el formulario");
    await page.fill("#amount", "12,50");
    await save();
    await fill(4, "1.250,50"); await save();
    await fill(5, "1.250"); await save();
    // Y otros dos seguidos sin fallos: ahí ya no cambian ni la dirección ni la respuesta
    for (const n of [2, 3]) { await fill(n, "12,50"); await save(); }
    const { data } = await db.from("finance_movements").select("amount_cents, method, notes").like("concept", `${concept}%`);
    assert.deepEqual(data.map((d) => d.amount_cents).sort((a, b) => a - b), [1250, 1250, 1250, 125000, 125050]);
    assert.ok(data.every((d) => d.method === "bizum" && d.notes === "Con factura"));
    noJsErrors(s);
    await s.ctx.close();
  });

  test("una venta que el servidor rechaza conserva el teléfono, las notas y la forma de pago", { toca: ["sorteos", "estilos"] }, async (t) => {
    const s = await signIn(PEOPLE.gestor);
    const ids = await profileIds(db, [PEOPLE.gestor]);
    const { data: c, error } = await db.from("lottery_campaigns").insert({
      name: "Rifa de formularios (e2e)", year: new Date().getFullYear(), kind: "raffle", price_cents: 200, total_shares: 10,
      numbering_mode: "manual", ref_prefix: Math.random().toString(36).slice(2, 8).toUpperCase(), status: "active", created_by: ids[PEOPLE.gestor],
    }).select("id").single();
    assert.ifError(error);
    t.after(() => db.from("lottery_campaigns").delete().eq("id", c.id));
    const page = s.page;
    await page.goto(`${BASE}/loteria/${c.id}/vender`, { waitUntil: "networkidle" });
    await page.fill("#buyer_name", "Comprador De Prueba");
    await page.fill("#buyer_phone", "600111222");
    await page.getByRole("button", { name: "3", exact: true }).click();
    await page.selectOption("#payment_method", "bizum");
    await page.getByText("No enviar", { exact: true }).click();
    await page.locator("#notes").evaluate((el) => { for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true; });
    await page.fill("#notes", "Paga el viernes");
    // Mientras escribe, otro vende el 3
    assert.ifError((await db.from("lottery_shares").update({ status: "voided" }).eq("campaign_id", c.id).eq("share_number", 3)).error);
    await page.getByRole("button", { name: /Registrar venta/ }).click();
    await page.locator("form [role=alert], form .text-rojo").first().waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => !document.querySelector("form button[type=submit]")?.disabled);
    assert.equal(new URL(page.url()).pathname, `/loteria/${c.id}/vender`, "la venta no se ha rechazado");
    assert.deepEqual(await Promise.all(["#buyer_phone", "#payment_method", "#notes"].map((q) => page.inputValue(q))), ["600111222", "bizum", "Paga el viernes"]);
    noJsErrors(s);
    await s.ctx.close();
  });

  test("un logo de varios megas se reduce solo, sin perder el fondo transparente", { toca: ["finanzas", "estilos"] }, async (t) => {
    const s = await signIn(PEOPLE.gestor);
    const page = s.page;
    const name = `Patrocinador e2e ${Date.now()}`;
    t.after(async () => {
      const { data } = await db.from("sponsors").select("id").eq("name", name);
      for (const { id } of data ?? []) {
        const { data: files } = await db.storage.from("sponsor-logos").list(id);
        if (files?.length) await db.storage.from("sponsor-logos").remove(files.map((f) => `${id}/${f.name}`));
        await db.from("sponsors").delete().eq("id", id);
      }
    });
    await page.goto(`${BASE}/finanzas/patrocinadores/nuevo`, { waitUntil: "networkidle" });
    const buffer = await heavyPng(page, 1300);
    assert.ok(buffer.length > 3_000_000, "la imagen de prueba pesa poco");
    // Lo que no es una imagen se dice ahí mismo
    await page.setInputFiles("#logo-new", { name: "roto.png", mimeType: "image/png", buffer: Buffer.alloc(2_000_000, 7) });
    await page.getByText("No se ha podido leer esa imagen").waitFor();
    await page.setInputFiles("#logo-new", { name: "logo.png", mimeType: "image/png", buffer });
    await page.getByText("la hemos reducido").waitFor({ timeout: 20_000 });
    await page.fill("#name-new", name);
    await page.fill("#web-new", "https://"); // web mal escrita: no se crea nada y no se pierde ni el logo
    await page.getByRole("button", { name: "Crear patrocinador" }).click();
    await page.getByText("La web no es válida").waitFor({ timeout: 15_000 });
    assert.equal(await page.inputValue("#name-new"), name);
    assert.equal(await page.locator("#logo-new").evaluate((el) => el.files.length), 1, "se ha perdido el logo elegido");
    await page.fill("#web-new", "");
    await page.getByRole("button", { name: "Crear patrocinador" }).click();
    // En local el logo se sube, pero la ficha no admite su dirección (la base de datos pide https): se mira en el almacén
    let sponsor, files;
    await eventually(async () => {
      ({ data: sponsor } = await db.from("sponsors").select("id").eq("name", name).maybeSingle());
      ({ data: files } = await db.storage.from("sponsor-logos").list(sponsor?.id ?? "nada"));
      return files?.length === 1;
    }, "el logo no se ha subido");
    const png = Buffer.from(await (await db.storage.from("sponsor-logos").download(`${sponsor.id}/${files[0].name}`)).data.arrayBuffer());
    assert.ok(png.length < 1024 * 1024, `pesa ${png.length}`);
    const alpha = await page.evaluate(async (b64) => {
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" }));
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      return c.getContext("2d").getImageData(5, 5, 1, 1).data[3];
    }, png.toString("base64"));
    assert.equal(alpha, 0, "ha perdido el fondo transparente");
    noJsErrors(s);
    await s.ctx.close();
  });

  test("en el iPad, que se presenta como un Mac, se explica cómo instalar la app para tener avisos", { toca: ["perfil", "estilos", "marco"] }, async () => {
    const s = await signIn(PEOPLE.dani, { width: 820, height: 1180 });
    await s.page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15" });
      Object.defineProperty(navigator, "maxTouchPoints", { value: 5 });
      delete window.PushManager;
    });
    await s.page.goto(`${BASE}/perfil`, { waitUntil: "networkidle" });
    await s.page.getByText("En el iPhone y el iPad los avisos solo funcionan con la app instalada").waitFor({ state: "attached" });
    assert.equal(await s.page.getByText("Este navegador no admite avisos").count(), 0);
    await s.ctx.close();
  });

  /** Un sorteo de prueba con `n` ventas de 1 número, cobradas. Se borra al acabar. */
  async function lottery(t, n, extra = {}) {
    const { [PEOPLE.superadmin]: seller } = await profileIds(db, [PEOPLE.superadmin]);
    const { data: c, error } = await db.from("lottery_campaigns").insert({
      name: `Sorteo e2e ${Date.now()}`, year: 2026, kind: "lottery", lottery_number: "12345", price_cents: 500, total_shares: Math.max(n, 5),
      numbering_mode: "auto", ref_prefix: `E${Date.now().toString(36).slice(-6).toUpperCase()}`, status: "active", ...extra,
    }).select("id, name").single();
    assert.equal(error, null, error?.message);
    // Se borra como en la app (las ventas no se pueden borrar a mano): con la función del superadministrador
    t.after(async () => {
      const { createClient } = await import("@supabase/supabase-js");
      const { readFileSync } = await import("node:fs");
      const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
      const me = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
      await me.auth.signInWithPassword({ email: PEOPLE.superadmin, password: PASSWORD });
      await me.rpc("lottery_delete_campaign", { p_campaign_id: c.id, p_confirm_name: c.name });
      await me.auth.signOut({ scope: "local" });
    });
    if (!n) return c;
    const { data: buyer } = await db.from("buyers").insert({ full_name: "Comprador e2e", phone: "600000001" }).select("id").single();
    const { data: sales, error: e2 } = await db.from("lottery_sales").insert(Array.from({ length: n }, (_, i) => ({
      campaign_id: c.id, reference: `${c.id.slice(0, 8)}-${i}`, buyer_id: buyer.id, seller_id: seller, quantity: 1, unit_price_cents: 500, total_cents: 500,
    }))).select("id");
    assert.equal(e2, null, e2?.message);
    const { error: e3 } = await db.from("lottery_payments").insert(sales.map((s) => ({ sale_id: s.id, amount_cents: 500, method: "cash" })));
    assert.equal(e3, null, e3?.message);
    return c;
  }

  test("5.47.3 · el Excel de un sorteo con 450 ventas se descarga con todos los cobros", { toca: ["sorteos"] }, async (t) => {
    const c = await lottery(t, 450);
    const s = await signIn(PEOPLE.superadmin);
    const res = await s.page.request.get(`${BASE}/api/loteria/${c.id}/export`);
    assert.equal(res.status(), 200);
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.body());
    assert.equal(wb.getWorksheet("Ventas").rowCount, 451);
    assert.equal(wb.getWorksheet("Cobros").rowCount, 451);
    await s.ctx.close();
  });

  test("5.47.3 · un premio mal escrito se avisa en el formulario y no cierra el sorteo", { toca: ["sorteos"] }, async (t) => {
    const c = await lottery(t, 0, { status: "closed" });
    const s = await signIn(PEOPLE.superadmin);
    await s.page.goto(`${BASE}/loteria/${c.id}`, { waitUntil: "networkidle" });
    await s.page.fill("#prize", "veinte");
    await s.page.getByRole("button", { name: "Registrar resultado" }).click();
    await s.page.getByText(/Importe no válido/).waitFor({ timeout: 15_000 });
    assert.equal(await s.page.inputValue("#prize"), "veinte");
    const status = async () => (await db.from("lottery_campaigns").select("status, winning_prize_cents").eq("id", c.id).single()).data;
    assert.equal((await status()).status, "closed");
    await s.page.fill("#prize", "20");
    await s.page.getByRole("button", { name: "Registrar resultado" }).click();
    await eventually(async () => (await status()).winning_prize_cents === 2000, "no se ha apuntado el premio");
    noJsErrors(s);
    await s.ctx.close();
  });

  test("5.47.3 · eliminar una ficha con cuotas cobradas dice por qué no se puede", { toca: ["plantilla"] }, async (t) => {
    const { data: p, error } = await db.from("players").insert({ first_name: `Ficha e2e ${Date.now()}` }).select("id").single();
    assert.equal(error, null, error?.message);
    const { [PEOPLE.superadmin]: me } = await profileIds(db, [PEOPLE.superadmin]);
    const { data: cat } = await db.from("finance_categories").select("id").eq("kind", "income").limit(1).single();
    const { data: mov, error: e2 } = await db.from("finance_movements").insert({ kind: "income", amount_cents: 1000, concept: "Cuota e2e", category_id: cat.id, op_date: "2026-12-01", player_id: p.id, method: "cash", created_by: me }).select("id").single();
    assert.equal(e2, null, e2?.message);
    t.after(async () => { await db.from("finance_movements").delete().eq("id", mov.id); await db.from("players").delete().eq("id", p.id); });
    const s = await signIn(PEOPLE.superadmin);
    await s.page.goto(`${BASE}/plantilla/${p.id}`, { waitUntil: "networkidle" });
    await s.page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    await s.page.getByRole("button", { name: "Eliminar ficha" }).click();
    await confirmInApp(s.page);
    await s.page.getByText(/Tiene cuotas cobradas en Finanzas/).waitFor({ timeout: 15_000 });
    assert.equal((await db.from("players").select("id").eq("id", p.id)).data.length, 1);
    noJsErrors(s);
    await s.ctx.close();
  });

  test("5.48.0 · un gestor no tiene el botón de eliminar un partido jugado", { toca: ["partidos"] }, async () => {
    const { data: m } = await db.from("matches").select("id").eq("status", "played").limit(1).single();
    const s = await signIn(PEOPLE.gestor);
    await s.page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
    await s.page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    assert.ok(await s.page.getByText("solo un superadministrador puede eliminarlo").isVisible());
    assert.equal(await s.page.getByRole("button", { name: "Eliminar partido" }).count(), 0);
  });

  test("5.47.3 · al eliminar un partido jugado se avisa de todo lo que se borra", { toca: ["partidos"] }, async () => {
    const { data: m } = await db.from("matches").select("id").eq("status", "played").limit(1).single();
    const s = await signIn(PEOPLE.superadmin);
    await s.page.goto(`${BASE}/partidos/${m.id}`, { waitUntil: "networkidle" });
    await s.page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    await s.page.getByRole("button", { name: "Eliminar partido" }).click();
    const question = s.page.locator("dialog[open] #rv-confirm-q");
    await question.waitFor();
    assert.match(await question.innerText(), /acta, los goles.*estadísticas/s);
    await s.page.getByRole("button", { name: "Cancelar" }).click();
    assert.equal((await db.from("matches").select("id").eq("id", m.id)).data.length, 1);
    await s.ctx.close();
  });
});
