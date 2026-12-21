import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanName, findPerson, helpDetail, helpPush, helpVerdict, MAX_PER_IP, MAX_TOTAL } from "../push/access-help.ts";

const people = [
  { id: "a", full_name: "Dani García", nickname: "Dani", active: true },
  { id: "b", full_name: "Javi Martín", nickname: "Javi", active: true },
  { id: "c", full_name: "Rubén López García", nickname: null, active: false },
];

test("5.6.1 · el nombre se limpia: ni enlaces, ni emojis, ni parrafadas", () => {
  assert.equal(cleanName("  José   Muñoz-O'Neill "), "José Muñoz-O'Neill");
  assert.equal(cleanName("Pulsa https://malo.com/x?1 🎁"), "Pulsa https malo com x");
  assert.equal(cleanName("a".repeat(500)).length, 40);
  for (const bad of ["", "  ", "7", "123 456", "🎁", "x"]) assert.equal(cleanName(bad), "", bad);
});

test("5.6.1 · encuentra a la persona por nombre o apodo, sin tildes, y no se la juega si hay dudas", () => {
  assert.equal(findPerson("dani", people).one?.id, "a");
  assert.equal(findPerson("JAVI MARTIN", people).one?.id, "b");
  assert.equal(findPerson("ruben garcia", people).one?.id, "c");
  assert.deepEqual(findPerson("García", people), { one: null, several: true });
  assert.deepEqual(findPerson("Nadie", people), { one: null, several: false });
});

test("5.6.1 · topes: por persona, por conexión y en total", () => {
  const now = Date.parse("2026-12-21T20:00:00Z");
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  const base = { triesFromIp: 0, sent: [], userId: "a", name: "Dani", now };
  const sent = (user_id: string | null, name: string, min: number) => ({ user_id, detail: helpDetail(name), created_at: ago(min) });
  assert.equal(helpVerdict(base), "send");
  assert.equal(helpVerdict({ ...base, sent: [sent("a", "Dani García", 10)] }), "repeat");
  assert.equal(helpVerdict({ ...base, sent: [sent("a", "Dani", 31)] }), "send");
  assert.equal(helpVerdict({ ...base, sent: [sent("b", "Javi", 1)] }), "send");
  assert.equal(helpVerdict({ ...base, userId: null, name: "Pepín", sent: [sent(null, "PEPIN", 5)] }), "repeat");
  assert.equal(helpVerdict({ ...base, triesFromIp: MAX_PER_IP, sent: [sent("a", "Dani", 1)] }), "busy");
  assert.equal(helpVerdict({ ...base, sent: Array.from({ length: MAX_TOTAL }, () => sent("b", "Javi", 50)) }), "busy");
});

test("5.6.1 · el aviso lleva a la ficha si se sabe quién es y, si no, a Usuarios", () => {
  assert.equal(helpPush({ name: "Dani", who: people[0], by: "name", several: false, emailUnknown: false }).url, "/admin/usuarios/a");
  assert.match(helpPush({ name: "Dani", who: people[0], by: "name", several: false, emailUnknown: false }).body, /Ha escrito «Dani»/);
  assert.match(helpPush({ name: "Rubén", who: people[2], by: "email", several: false, emailUnknown: false }).body, /deshabilitado/);
  assert.equal(helpPush({ name: "García", who: null, by: "name", several: true, emailUnknown: false }).url, "/admin/usuarios?q=Garc%C3%ADa");
  const unknown = helpPush({ name: "Pepe", who: null, by: "name", several: false, emailUnknown: true });
  assert.equal(unknown.url, "/admin/usuarios");
  assert.match(unknown.tag, /^ayuda-acceso-/);
});
