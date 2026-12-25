import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanAnswer, pickZone, zoneBy, ZONE_MAX, ZONE_QUESTION_MAX, type ZonePlayer } from "../noticias/mixed-zone.ts";

const m = { id: "partido-1", rival: "Alfaro CF", goalsFor: 2, goalsAgainst: 1 };
const p = (id: string, x: Partial<ZonePlayer> = {}): ZonePlayer => ({ id, goals: 0, assists: 0, goalkeeper: false, conceded: 0, yellows: 0, red: false, recent: false, ...x });

describe("zona mixta (5.42.0)", () => {
  test("pregunta a tres, primero a quien más tiene que contar", () => {
    const r = pickZone(m, [p("a"), p("b", { yellows: 1 }), p("c", { goals: 1 }), p("d", { goals: 2 }), p("e")]);
    assert.deepEqual(r.map((x) => x.player_id), ["d", "c", "b"]);
    assert.match(r[0].question, /dos|Dos/);
    assert.match(r[2].question, /Amarilla/);
  });
  test("a igualdad, deja descansar a quien ya habló", () => {
    const r = pickZone(m, [p("a", { goals: 1, recent: true }), p("b", { goals: 1 }), p("c", { assists: 2 }), p("d", { yellows: 1 })], 2);
    assert.deepEqual(r.map((x) => x.player_id), ["b", "c"]);
  });
  test("el portero solo presume de portería a cero si no encajó nadie", () => {
    const zero = pickZone({ ...m, goalsAgainst: 0 }, [p("gk", { goalkeeper: true })])[0].question;
    assert.match(zero, /cero|ni uno/);
    assert.doesNotMatch(pickZone(m, [p("gk", { goalkeeper: true, conceded: 1 })])[0].question, /cero|ni uno/);
    // Jugó media parte y el gol lo encajó el otro
    assert.doesNotMatch(pickZone(m, [p("gk", { goalkeeper: true, conceded: 0 })])[0].question, /cero|ni uno/);
  });
  test("la misma pregunta no se repite en un partido, y siempre salen las mismas", () => {
    const all = [p("a"), p("b"), p("c")];
    const r = pickZone(m, all);
    assert.equal(new Set(r.map((x) => x.question)).size, 3);
    assert.deepEqual(pickZone(m, all), r);
  });
  test("con nombres largos, la pregunta cabe en la base de datos", () => {
    for (const x of [p("a", { goals: 3 }), p("b", { goals: 1 }), p("c")]) {
      for (const id of ["1", "2", "3", "4"]) assert.ok(pickZone({ ...m, id, rival: "Asociación Deportiva Cultural de Villamayor de la Armuña Fútbol Siete" }, [x])[0].question.length <= ZONE_QUESTION_MAX);
    }
  });
  test("sin nadie a quien preguntar, no pregunta", () => assert.deepEqual(pickZone(m, []), []));
  test("la respuesta va en una línea, sin las comillas de fuera y sin pasarse", () => {
    assert.equal(cleanAnswer("  «Si entra,\n me retiro» "), "Si entra, me retiro");
    assert.equal(cleanAnswer('"Uno" y "dos"'), '"Uno" y "dos"');
    assert.equal(cleanAnswer("a".repeat(200)).length, ZONE_MAX);
  });
  test("quién lo dice", () => {
    assert.equal(zoneBy({ name: "Iván", number: 14 }), "Iván, dorsal 14");
    assert.equal(zoneBy({ name: "Iván", number: null }), "Iván");
  });
});
