import { test } from "node:test";
import assert from "node:assert/strict";
import { canSetLocker, cleanLockerRoom, lockerLabel, lockerPush, showLocker } from "../partidos/locker-room.ts";

test("el vestuario se guarda limpio", () => {
  assert.equal(cleanLockerRoom("  3  "), "3");
  assert.equal(cleanLockerRoom("Vestuario    B"), "Vestuario B");
  assert.equal(cleanLockerRoom("   "), null);
  assert.equal(cleanLockerRoom(null), null);
  assert.equal(cleanLockerRoom("x".repeat(40))?.length, 30);
});

test("se dice como en el campo", () => {
  assert.equal(lockerLabel("3"), "Vestuario 3");
  assert.equal(lockerLabel("vestuario B"), "Vestuario B");
  assert.equal(lockerLabel("Caseta 2"), "Caseta 2");
  assert.equal(lockerLabel("el del fondo"), "Vestuario el del fondo");
});

test("quién puede apuntarlo", () => {
  const base = { canEdit: false, reply: "yes" as const, status: "scheduled" as const, published: true, isToday: true };
  assert.equal(canSetLocker(base), true);
  assert.equal(canSetLocker({ ...base, reply: "maybe" }), false, "solo los que van");
  assert.equal(canSetLocker({ ...base, reply: null }), false, "ni los no convocados");
  assert.equal(canSetLocker({ ...base, isToday: false }), false, "los jugadores solo el día del partido");
  assert.equal(canSetLocker({ ...base, published: false }), false);
  assert.equal(canSetLocker({ ...base, reply: null, canEdit: true, isToday: false }), true, "un gestor, cualquier día");
  assert.equal(canSetLocker({ ...base, canEdit: true, status: "played" }), false, "con el partido jugado, nadie");
});

test("cuándo se enseña", () => {
  assert.equal(showLocker({ status: "scheduled" }, true), true);
  assert.equal(showLocker({ status: "scheduled" }, false), false);
  assert.equal(showLocker({ status: "scheduled", locker_room: "3" }, false), true);
  assert.equal(showLocker({ status: "played", locker_room: "3" }, true), false);
});

test("el aviso", () => {
  const a = lockerPush("3", "La Aldehuela", "Dani", false);
  assert.equal(a.title, "🚪 Vestuario 3 en La Aldehuela");
  assert.match(a.body, /Lo ha cogido Dani/);
  const b = lockerPush("4", null, null, true);
  assert.equal(b.title, "🚪 Vestuario 4");
  assert.equal(b.body, "Cambio de vestuario: ahora es el 4.");
});
