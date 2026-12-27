import { test } from "node:test";
import assert from "node:assert/strict";
import { easter, estaciones, fiestaDe, diaDeOro, fiestaForzada, lunesDeAguas, nocheUniversitaria, saludoDe, FIESTAS } from "../fiestas/fiestas.ts";

const at = (iso: string) => fiestaDe(new Date(iso));
const saludos = (iso: string) => at(iso).saludos.map((s) => s.f);

test("fuera de fiestas no hay adorno ni saludo", () => {
  assert.deepEqual(at("2026-11-08T12:00:00Z"), { adornos: [], saludos: [], year: 2026 });
  assert.deepEqual(at("2026-12-14T12:00:00Z").adornos, []);
  assert.deepEqual(at("2027-01-07T12:00:00Z").adornos, []);
});

test("Navidad: gorro del 15 de diciembre al 4 de enero, saludo el 24 y el 25 (cada día)", () => {
  assert.deepEqual(at("2026-12-15T12:00:00Z").adornos, ["gorro"]);
  assert.deepEqual(saludos("2026-12-24T12:00:00Z"), ["navidad"]);
  assert.equal(at("2026-12-24T12:00:00Z").saludos[0].key, "navidad-2026-12-24");
  assert.equal(at("2026-12-25T20:00:00Z").saludos[0].key, "navidad-2026-12-25");
  assert.deepEqual(saludos("2026-12-26T12:00:00Z"), []);
  assert.deepEqual(at("2027-01-04T12:00:00Z").adornos, ["gorro"]);
});

test("Nochevieja y Año Nuevo con hora de Madrid", () => {
  // 23:30 UTC del 30 ya es 31 en Madrid
  assert.deepEqual(saludos("2026-12-30T23:30:00Z"), ["nochevieja"]);
  // 23:30 UTC del 31 ya es 1 de enero en Madrid
  const d = at("2026-12-31T23:30:00Z");
  assert.deepEqual(d.adornos, ["purpurina"]);
  assert.deepEqual(d.saludos.map((s) => s.f), ["anonuevo"]);
  assert.equal(d.year, 2027);
  assert.equal(saludoDe("anonuevo", 2027).title, "¡Feliz 2027!");
  assert.match(saludoDe("nochevieja", 2026).text, /2027/);
});

test("Reyes: corona el 5 y el 6, carta el 6", () => {
  assert.deepEqual(at("2027-01-05T12:00:00Z").adornos, ["corona"]);
  assert.deepEqual(saludos("2027-01-05T12:00:00Z"), []);
  assert.deepEqual(saludos("2027-01-06T12:00:00Z"), ["reyes"]);
});

test("el Gordo el 22, los Inocentes el 28 (con monigote y gorro)", () => {
  assert.ok(saludos("2026-12-22T12:00:00Z").includes("gordo"));
  assert.deepEqual(at("2026-12-28T12:00:00Z").adornos, ["gorro", "monigote"]);
  assert.deepEqual(saludos("2026-12-28T12:00:00Z"), ["inocentes"]);
});

test("San Valentín, Halloween y las Ferias de Salamanca", () => {
  assert.deepEqual(at("2027-02-14T12:00:00Z"), { adornos: ["corazon"], saludos: [{ f: "sanvalentin", key: "sanvalentin-2027" }], year: 2027 });
  assert.deepEqual(at("2026-10-31T12:00:00Z").adornos, ["calabaza"]);
  assert.deepEqual(saludos("2026-10-31T12:00:00Z"), ["halloween"]);
  assert.deepEqual(saludos("2026-11-01T12:00:00Z"), []);
  assert.deepEqual(at("2026-09-05T12:00:00Z").adornos, ["farolillos"]);
  assert.deepEqual(saludos("2026-09-05T12:00:00Z"), []);
  assert.deepEqual(saludos("2026-09-08T12:00:00Z"), ["ferias"]);
});

test("Pascua, Lunes de Aguas y Nochevieja Universitaria", () => {
  assert.equal(easter(2026), "2026-04-05");
  assert.equal(easter(2027), "2027-03-28");
  assert.equal(lunesDeAguas(2026), "2026-04-13");
  assert.equal(lunesDeAguas(2027), "2027-04-05");
  assert.deepEqual(at("2027-04-05T12:00:00Z").adornos, ["hornazo"]);
  assert.deepEqual(saludos("2027-04-05T12:00:00Z"), ["aguas"]);
  // El jueves entre el 11 y el 17 de diciembre (en 2026, el 17: dicho por Alvaro)
  assert.equal(nocheUniversitaria(2022), "2022-12-15");
  assert.equal(nocheUniversitaria(2023), "2023-12-14");
  assert.equal(nocheUniversitaria(2024), "2024-12-12");
  assert.equal(nocheUniversitaria(2025), "2025-12-11");
  assert.equal(nocheUniversitaria(2026), "2026-12-17");
  assert.equal(nocheUniversitaria(2027), "2027-12-16");
  assert.equal(nocheUniversitaria(2028), "2028-12-14");
  for (let y = 2020; y <= 2040; y++) {
    const d = new Date(`${nocheUniversitaria(y)}T12:00:00Z`);
    assert.equal(d.getUTCDay(), 4);
    assert.ok(d.getUTCDate() >= 11 && d.getUTCDate() <= 17);
  }
  assert.deepEqual(saludos("2026-12-17T12:00:00Z"), ["nocheuni"]);
  assert.deepEqual(saludos("2026-12-10T12:00:00Z"), []);
});

test("estaciones: equinoccios y solsticios en su día (hora de Madrid)", () => {
  assert.deepEqual(estaciones(2026), { primavera: "2026-03-20", verano: "2026-06-21", otono: "2026-09-23", invierno: "2026-12-21" });
  assert.equal(estaciones(2027).primavera, "2027-03-20");
  // Tres días de adorno; el saludo es uno por estación
  assert.deepEqual(at("2026-09-23T12:00:00Z"), { adornos: ["hojas"], saludos: [{ f: "otono", key: "otono-2026" }], year: 2026 });
  assert.deepEqual(at("2026-09-25T12:00:00Z").adornos, ["hojas"]);
  assert.deepEqual(at("2026-09-26T12:00:00Z").adornos, []);
  // En invierno manda el gorro de Navidad, pero el parte sale; el 22 primero el Gordo
  assert.deepEqual(at("2026-12-21T12:00:00Z").adornos, ["gorro"]);
  assert.deepEqual(saludos("2026-12-22T12:00:00Z"), ["gordo", "invierno"]);
});

test("se puede forzar para probar cualquiera", () => {
  const now = new Date("2026-11-08T12:00:00Z");
  assert.deepEqual(fiestaForzada("navidad", now)?.adornos, ["gorro"]);
  assert.deepEqual(fiestaForzada("anonuevo", now)?.saludos, [{ f: "anonuevo", key: "prueba-anonuevo" }]);
  assert.equal(fiestaForzada("anonuevo", now)?.year, 2027);
  assert.equal(fiestaForzada("nochevieja", now)?.year, 2026);
  assert.equal(diaDeOro(fiestaForzada("nochevieja", now)), true);
  assert.equal(diaDeOro(fiestaForzada("anonuevo", now)), false);
  assert.ok(fiestaForzada("inocentes", now)?.adornos.includes("monigote"));
  assert.equal(fiestaForzada("cualquiera", now), null);
  for (const f of FIESTAS) {
    // Carnaval no saluda: solo viste el escudo y los cromos
    if (f === "carnaval") { assert.deepEqual(fiestaForzada(f, now), { adornos: ["antifaz"], saludos: [], year: 2027 }); continue; }
    assert.equal(fiestaForzada(f, now)?.saludos[0].f, f);
    assert.ok(saludoDe(f, 2026).title);
  }
});
