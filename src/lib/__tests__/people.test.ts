import test from "node:test";
import assert from "node:assert/strict";
import { accessLevel, groupPeople, inFilter, peopleFilters, pickFilter, type PersonState } from "../sistema/people.ts";

const p = (id: string, o: Partial<PersonState> = {}) => ({ id, base: "player" as const, active: true, provisional: false, customized: false, ...o });
const people = [
  p("jefe", { base: "superadmin" }),
  p("dani"),
  p("ruben", { base: "admin" }),
  p("nuevo", { provisional: true }),
  p("mario", { active: false, provisional: true }),
  p("javi", { customized: true }),
];

test("la lista se parte en al mando, jugadores y sin acceso, sin perder a nadie ni cambiar el orden", () => {
  const g = groupPeople(people);
  assert.deepEqual(g.map((x) => [x.key, x.people.map((y) => y.id)]), [
    ["mando", ["jefe", "ruben"]], ["jugadores", ["dani", "nuevo", "javi"]], ["sin-acceso", ["mario"]],
  ]);
});

test("un grupo sin nadie no sale", () => {
  assert.deepEqual(groupPeople([p("dani")]).map((g) => g.key), ["jugadores"]);
  assert.deepEqual(groupPeople([]), []);
});

test("solo salen los filtros con alguien dentro, y ninguno si no hay nada que filtrar", () => {
  assert.deepEqual(peopleFilters(people).map((f) => [f.key, f.count]), [["todos", 6], ["provisional", 1], ["a-medida", 1], ["sin-acceso", 1]]);
  assert.deepEqual(peopleFilters([p("dani")]), []);
});

test("quien no tiene acceso no cuenta como pendiente de cambiar la contraseña", () => {
  assert.equal(inFilter(people[4], "provisional"), false);
});

test("un filtro inventado o que se ha quedado vacío enseña a todos", () => {
  assert.equal(pickFilter("a-medida", people), "a-medida");
  assert.equal(pickFilter("loquesea", people), "todos");
  assert.equal(pickFilter("sin-acceso", [p("dani"), p("nuevo", { provisional: true })]), "todos");
  assert.equal(pickFilter(undefined, people), "todos");
});

test("el permiso de cada apartado se resume en dos palabras", () => {
  assert.equal(accessLevel({ read: true }), "Solo ve");
  assert.equal(accessLevel({ read: true, update: true }), "Gestiona");
  assert.equal(accessLevel({ read: false }), "No entra");
  assert.equal(accessLevel(undefined), "No entra");
});
