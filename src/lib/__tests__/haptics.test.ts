import { test } from "node:test";
import assert from "node:assert/strict";
import { whistle, WHISTLE } from "../comun/haptics.ts";

test("silbato: vibra con el patrón corto donde hay navigator.vibrate, y no repite en la misma confirmación", () => {
  const calls: unknown[] = [];
  const nav = { vibrate: (p: number | number[]) => { calls.push(p); return true; } };
  assert.equal(whistle(nav, 10_000), true);
  assert.deepEqual(calls, [[...WHISTLE]]);
  assert.equal(whistle(nav, 10_800), false, "el botón y el cartel de la misma acción: un solo silbato");
  assert.equal(whistle(nav, 12_000), true, "la siguiente confirmación vuelve a sonar");
  assert.ok(WHISTLE.reduce((a, b) => a + b, 0) < 200, "corto, que no moleste");
});

test("silbato: en el iPhone (sin vibrate) o si el navegador falla, no pasa nada", () => {
  assert.equal(whistle(undefined, 50_000), false);
  assert.equal(whistle({}, 50_000), false);
  assert.equal(whistle({ vibrate: () => { throw new Error("bloqueado"); } }, 50_000), false);
  assert.equal(whistle({ vibrate: () => false }, 50_000), false);
});
