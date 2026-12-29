import { test } from "node:test";
import assert from "node:assert/strict";
import { HANDOVER_MS, LEAVE_MS, reloadLost, reloadState } from "../sistema/reload-watch.ts";

const T = 1_000_000;

test("el servidor aún no ha contestado: no se vuelve a pedir, por mucho que tarde", () => {
  assert.equal(reloadState({ at: T + 100, answered: null }, T), "esperando");
  assert.equal(reloadLost({ at: T + 100, answered: null }, T, T + 11_000), false);
});

test("contestó y el móvil no cambia de página: se vuelve a pedir pasados unos segundos", () => {
  const nav = { at: T + 100, answered: T + 1500 };
  assert.equal(reloadLost(nav, T, T + 1500 + HANDOVER_MS - 1), false);
  assert.equal(reloadLost(nav, T, T + 1500 + HANDOVER_MS), true);
});

test("la petición no llegó a salir; la de antes de recargar no cuenta", () => {
  for (const nav of [null, { at: T - 5000, answered: T - 4000 }]) {
    assert.equal(reloadState(nav, T), "sin-pedir");
    assert.equal(reloadLost(nav, T, T + LEAVE_MS - 1), false);
    assert.equal(reloadLost(nav, T, T + LEAVE_MS), true);
  }
});
