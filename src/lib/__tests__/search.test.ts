import { test } from "node:test";
import assert from "node:assert/strict";
import { amountCents, matchesWords, matchesWordsOrNumber, movementSearchFilters, searchWords } from "../comun/search.ts";

test("4.63.0 · matchesWords: sin tildes ni mayúsculas y con todas las palabras", () => {
  assert.equal(matchesWords(searchWords("jose"), "José Muñoz"), true);
  assert.equal(matchesWords(searchWords("MUNOZ jose"), "José", "Muñoz"), true);
  assert.equal(matchesWords(searchWords("jose perez"), "José Muñoz"), false);
  assert.equal(matchesWords([], "lo que sea"), true);
  assert.equal(matchesWords(searchWords("valle"), null, undefined, "Valle"), true);
});

test("4.63.0 · matchesWordsOrNumber: un número suelto es ese número justo", () => {
  assert.equal(matchesWordsOrNumber(searchWords("7"), 7, ["Iván"]), true);
  assert.equal(matchesWordsOrNumber(searchWords("7"), 17, ["Iván"]), false);
  assert.equal(matchesWordsOrNumber(searchWords("07"), 7, []), true);
  assert.equal(matchesWordsOrNumber(searchWords("ivan 7"), 7, ["Iván"]), true);
  assert.equal(matchesWordsOrNumber(searchWords("ivan 8"), 7, ["Iván"]), false);
  assert.equal(matchesWordsOrNumber(searchWords("7"), null, ["Iván"]), false);
  // Teléfonos solo con 6 cifras o más
  assert.equal(matchesWordsOrNumber(searchWords("655123"), 3, [], ["655 123 456"]), true);
  assert.equal(matchesWordsOrNumber(searchWords("655"), 3, [], ["655 123 456"]), false);
});

test("4.70.0 · amountCents: importes con coma, punto o euro", () => {
  assert.equal(amountCents("25"), 2500);
  assert.equal(amountCents("25,5"), 2550);
  assert.equal(amountCents("25.50"), 2550);
  assert.equal(amountCents("25€"), 2500);
  assert.equal(amountCents("1.200"), null);
  assert.equal(amountCents("cuota"), null);
});

test("4.70.0 · movementSearchFilters: una condición por palabra, sin tildes y sin romper or()", () => {
  assert.deepEqual(movementSearchFilters("José"), ["finance_search.ilike.*jose*"]);
  assert.deepEqual(movementSearchFilters("cuota 25"), ["finance_search.ilike.*cuota*", "amount_cents.eq.2500,finance_search.ilike.*25*"]);
  assert.deepEqual(movementSearchFilters("12,50"), ["amount_cents.eq.1250,finance_search.ilike.*12*50*"]);
  assert.deepEqual(movementSearchFilters("a,(b)"), ["finance_search.ilike.*a*b*"]);
  assert.deepEqual(movementSearchFilters("  "), []);
  assert.deepEqual(movementSearchFilters("%%"), []);
});
