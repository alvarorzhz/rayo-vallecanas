import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesWords, matchesWordsOrNumber, searchWords } from "../comun/search.ts";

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
