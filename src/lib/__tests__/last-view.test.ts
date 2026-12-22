import { test } from "node:test";
import assert from "node:assert/strict";
import { freshView, keepable, remember, stuckClock, viewKey, VIEW_AGE, VIEW_BYTES, type View } from "../sistema/last-view.ts";

const O = "https://rayo.test";

test("la dirección de una pantalla lleva los filtros y no el ancla", () => {
  assert.equal(viewKey("/partidos?ver=clasificacion#mvp", O), "/partidos?ver=clasificacion");
  assert.equal(viewKey(O + "/", O), "/");
  assert.equal(viewKey("https://otra.test/partidos", O), null, "de fuera, no");
  assert.equal(viewKey("/api/cromo", O), null, "una descarga no es una pantalla");
});

test("no se recuerdan pantallas vacías ni enormes, ni de hace más de 3 días", () => {
  assert.equal(keepable("<p>hola</p>"), false);
  assert.equal(keepable("x".repeat(5000)), true);
  assert.equal(keepable("x".repeat(VIEW_BYTES)), false);
  const v: View = { html: "x", at: 1000 };
  assert.equal(freshView(v, 1000 + VIEW_AGE - 1), true);
  assert.equal(freshView(v, 1000 + VIEW_AGE), false);
  assert.equal(freshView(v, 999), false, "reloj hacia atrás");
  assert.equal(freshView(undefined, 1000), false);
});

test("al llenarse se tira la que hace más que no se ve", () => {
  const m = new Map<string, View>();
  for (const k of ["a", "b", "c"]) remember(m, k, { html: k, at: 1 }, 3);
  remember(m, "a", { html: "a2", at: 2 }, 3);
  remember(m, "d", { html: "d", at: 3 }, 3);
  assert.deepEqual([...m.keys()], ["c", "a", "d"]);
  assert.equal(m.get("a")?.html, "a2");
});

test("el aviso de atasco sale a los 12 s de carga, contando solo con la app a la vista", () => {
  const c = stuckClock(2000);
  assert.equal(c.tick(true, true, 1000), false);
  assert.equal(c.tick(true, false, 60_000), false, "con el móvil en el bolsillo no cuenta");
  assert.equal(c.tick(true, true, 1000), true);
  assert.equal(c.tick(false, true, 1000), false, "ha llegado: se quita");
  assert.equal(c.tick(true, true, 1000), false, "y vuelve a empezar de cero");
});
