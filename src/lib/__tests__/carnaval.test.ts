import { test } from "node:test";
import assert from "node:assert/strict";
import { DISFRACES_DE, carnavalDe, repartirDisfraces } from "../fiestas/carnaval.ts";
import { martesDeCarnaval } from "../fiestas/fiestas.ts";

const at = (iso: string, f?: string) => carnavalDe(new Date(iso), f);
const p = (player_id: string, position: string, status: "active" | "injured" | "left" = "active") => ({ player_id, position, status });

test("Carnaval: del viernes al martes, con hora de Madrid", () => {
  assert.equal(martesDeCarnaval(2026), "2026-02-17");
  assert.equal(martesDeCarnaval(2027), "2027-02-09");
  assert.equal(martesDeCarnaval(2028), "2028-02-29");
  assert.equal(at("2027-02-04T22:59:00Z"), null);
  assert.equal(at("2027-02-04T23:01:00Z"), 2027); // ya es viernes 5 en Madrid
  assert.equal(at("2027-02-09T22:59:00Z"), 2027);
  assert.equal(at("2027-02-09T23:01:00Z"), null); // Miércoles de Ceniza
});

test("se puede forzar para probarlo, y otra fiesta de prueba no disfraza a nadie", () => {
  assert.equal(at("2026-12-27T12:00:00Z", "carnaval"), 2027);
  assert.equal(at("2026-12-27T12:00:00Z", "navidad"), null);
  assert.equal(at("2026-12-27T12:00:00Z"), null);
});

test("cada uno va de lo de su puesto y no se repite hasta que se acaban", () => {
  const squad = [p("a", "POR"), p("b", "POR"), p("c", "DFC"), p("d", "LD"), p("e", "LI"), p("f", "DFC", "injured"), p("g", "DC"), p("h", "DC", "left")];
  const r = repartirDisfraces(squad, 2027);
  assert.equal(new Set([r.get("a"), r.get("b")]).size, 2);
  assert.equal(new Set(["c", "d", "e"].map((x) => r.get(x))).size, 3);
  assert.equal(r.get("f"), r.get("c")); // el cuarto defensa vuelve a empezar
  assert.ok((DISFRACES_DE.FWD as readonly string[]).includes(r.get("g")!));
  assert.equal(r.has("h"), false);
});

test("da igual el orden en que lleguen, y al año siguiente toca otro", () => {
  const squad = [p("a", "MCO"), p("b", "MD"), p("c", "MI")];
  const r = repartirDisfraces(squad, 2027);
  assert.deepEqual([...repartirDisfraces([...squad].reverse(), 2027)], [...r]);
  assert.notEqual(repartirDisfraces(squad, 2028).get("a"), r.get("a"));
});
