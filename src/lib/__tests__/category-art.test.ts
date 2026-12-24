import test from "node:test";
import assert from "node:assert/strict";
import { categoryArt } from "../finanzas/category-art.ts";

test("cada categoría de serie tiene su dibujo", () => {
  const income = { "Cuotas de jugadores": "fee", "Lotería y rifas": "lottery", Patrocinios: "sponsor", Premios: "prize", Colaboraciones: "help", "Otros ingresos": "income" };
  const expense = { Equipaciones: "kit", "Material deportivo": "gear", Inscripciones: "signup", Arbitrajes: "referee", Instalaciones: "pitch", Desplazamientos: "travel", Seguros: "insurance", "Otros gastos": "expense" };
  for (const [name, art] of Object.entries(income)) assert.equal(categoryArt(name, "income"), art, name);
  for (const [name, art] of Object.entries(expense)) assert.equal(categoryArt(name, "expense"), art, name);
});

test("las categorías puestas a mano se reconocen por palabras, sin tildes ni mayúsculas", () => {
  assert.equal(categoryArt("Pago al ÁRBITRO", "expense"), "referee");
  assert.equal(categoryArt("Cena de Navidad", "expense"), "food");
  assert.equal(categoryArt("Barandillas", "expense"), "expense"); // «bar» solo como palabra entera
  assert.equal(categoryArt(null, "income"), "income");
});
