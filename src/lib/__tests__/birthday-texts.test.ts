import { test } from "node:test";
import assert from "node:assert/strict";
import { birthdayMatchLine, eveMessage } from "../fiestas/birthday-texts.ts";

test("aviso de la víspera: con partido habla del partido, y es siempre el mismo para el mismo cumple", () => {
  const a = eveMessage("Pitu", true, "p1-2026-11-29");
  assert.equal(a.title, "🎂 Mañana cumple Pitu");
  assert.match(a.body, /partido/);
  assert.deepEqual(eveMessage("Pitu", true, "p1-2026-11-29"), a);
  assert.doesNotMatch(eveMessage("Pitu", false, "p1-2026-11-29").body, /partido/);
});

test("partido de cumpleaños en la previa", () => {
  assert.equal(birthdayMatchLine([], true), null);
  assert.equal(birthdayMatchLine(["Pitu"], true), "Hoy cumple años Pitu. Toca regalarle la victoria.");
  assert.equal(birthdayMatchLine(["Pitu", "Dani"], false), "Ese día cumplen años Pitu y Dani. Toca regalarles la victoria.");
});
