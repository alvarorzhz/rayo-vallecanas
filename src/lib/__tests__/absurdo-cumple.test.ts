import { test } from "node:test";
import assert from "node:assert/strict";
import { datosCumple, informeCumple, type CumpleInput } from "../fiestas/absurdo-cumple.ts";
import { buildBirthdayPrompt } from "../noticias/president.ts";
import { dec } from "../fiestas/absurdo-texto.ts";

const datoCumple = (i: CumpleInput) => informeCumple(i).tarjeta[0];
const base: CumpleInput = { playerId: "p1", name: "Pitu", month: 11, day: 14, year: 2026, number: 9, apps: [], team: [] };
const app = (date: string, goals = 0) => ({ date, goals, assists: 0, mvp: false });
const game = (date: string, gf: number, ga: number) => ({ date, gf, ga });

test("sin partidos también sale algo, y Don Rayo va sin dato", () => {
  const i = informeCumple({ ...base, number: null });
  assert.equal(i.tarjeta.length, 1);
  assert.match(i.tarjeta[0].text, /fórmula del departamento/);
  assert.equal(i.donRayo, null);
});

test("marca más en el mes de su cumple", () => {
  const apps = [app("2026-11-01", 1), app("2026-11-08", 1), app("2026-10-01"), app("2026-10-08"), app("2026-10-15", 1)];
  const all = datosCumple({ ...base, apps });
  const x = all.find((c) => c.key === "mes-goles")!;
  assert.equal(x.text, "En noviembre, el mes de su cumple, Pitu marca 1 gol por partido. El resto del año, 0,3.");
  assert.equal(x.now, "Recomendamos celebrarle el cumple más a menudo.");
});

test("marca menos en el mes de su cumple", () => {
  const apps = [app("2026-11-01"), app("2026-11-08"), app("2026-10-01", 2), app("2026-10-08", 1)];
  const x = datosCumple({ ...base, apps }).find((c) => c.key === "mes-goles")!;
  assert.equal(x.now, "Los cumpleaños le sientan fatal a la puntería.");
});

test("dorsal igual al día y partido el mismo día del cumple son lo primero", () => {
  assert.match(datoCumple({ ...base, number: 14 }).text, /dorsal 14/);
  const all = datosCumple({ ...base, number: 14, apps: [app("2025-11-14", 2)] });
  assert.deepEqual(all.slice(0, 2).map((c) => c.key), ["el-dia", "dorsal"]);
  assert.match(all[0].text, /el mismo día de su cumpleaños y ha marcado 2 goles/);
});

test("día de la semana: el 14-11-2026 es sábado", () => {
  const team = [game("2026-10-03", 2, 0), game("2026-10-10", 3, 1), game("2026-10-17", 1, 0), game("2026-10-21", 0, 2)];
  const x = datosCumple({ ...base, team }).find((c) => c.key === "semana")!;
  assert.equal(x.text, "Este año su cumple cae en sábado. Los sábados, el Rayo lleva 3 victorias en 3 partidos.");
});

test("el Rayo en su mes", () => {
  const team = [game("2026-11-01", 2, 0), game("2026-11-08", 2, 0), game("2026-11-15", 1, 0), game("2026-10-01", 0, 1), game("2026-10-08", 0, 1), game("2026-10-15", 1, 1)];
  const x = datosCumple({ ...base, team }).find((c) => c.key === "mes-rayo")!;
  assert.equal(x.text, "En noviembre, el mes del cumple de Pitu, el Rayo gana el 100 % de los partidos. El resto del año, el 0 %.");
});

test("el dato no es el de relleno si hay alguno de verdad, y es siempre el mismo ese año", () => {
  const input = { ...base, apps: [app("2026-10-01")] };
  const d = datoCumple(input);
  assert.doesNotMatch(d.text, /exactamente un año mayor/);
  assert.deepEqual(datoCumple(input), d);
});

test("decimales con coma", () => {
  assert.equal(dec(0.25), "0,3");
  assert.equal(dec(1), "1");
  assert.equal(dec(1.5), "1,5");
});

test("5.36.0 · su signo, con él en el campo y sus regalos", () => {
  const team = [game("2026-10-28", 2, 0), game("2026-11-04", 3, 1), game("2026-11-11", 1, 0), game("2026-11-18", 0, 2), game("2026-12-02", 0, 1)];
  const apps = team.slice(0, 3).map((g) => ({ date: g.date, goals: 1, assists: 1, mvp: g.gf === 3 }));
  const by = new Map(datosCumple({ ...base, team, apps }).map((c) => [c.key, c]));
  assert.equal(by.get("signo")!.text, "Pitu es Escorpio. Con el Sol en Escorpio, el Rayo ha ganado 3 de 4 partidos.");
  assert.equal(by.get("con-el")!.text, "Con Pitu en el campo, el Rayo gana el 100 % de los partidos. Sin su presencia, el 0 %.");
  assert.match(by.get("regalos")!.text, /ha regalado 3 goles/);
  assert.match(by.get("mvp")!.text, /MVP en 1 partido/);
});

test("5.36.0 · si sale peor con él que sin él, no se dice", () => {
  const team = [game("2026-10-01", 0, 2), game("2026-10-08", 0, 1), game("2026-10-15", 0, 1), game("2026-10-22", 2, 0), game("2026-10-29", 2, 0)];
  const keys = datosCumple({ ...base, team, apps: team.slice(0, 3).map((g) => app(g.date)) }).map((c) => c.key);
  assert.ok(!keys.includes("con-el"));
});

test("5.36.0 · a cada uno, el suyo: con los mismos partidos no sale siempre lo mismo", () => {
  const apps = [app("2026-10-02", 2), app("2026-10-08", 1), app("2026-10-16", 1)].map((a) => ({ ...a, assists: 1, mvp: true }));
  const seen = new Set(["a", "b", "c", "d", "e", "f"].map((playerId) => datoCumple({ ...base, playerId, apps }).text));
  assert.ok(seen.size >= 3);
});

const full = (() => {
  const team = Array.from({ length: 12 }, (_, i) => game(`2026-${i < 6 ? "10" : "11"}-${String((i % 6) * 5 + 1).padStart(2, "0")}`, 1 + (i % 4), i % 3));
  return { ...base, team, apps: team.slice(0, 9).map((g, i) => ({ date: g.date, goals: i % 2, assists: (i + 1) % 2, mvp: i === 4 })) };
})();

test("5.36.0 · la tarjeta lleva varios datos distintos, y Don Rayo otro sin el día ni el signo", () => {
  for (const playerId of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    const i = informeCumple({ ...full, playerId });
    assert.equal(new Set(i.tarjeta.map((d) => d.text)).size, 4);
    assert.ok(i.donRayo && !i.tarjeta.some((d) => i.donRayo!.startsWith(d.text)));
    assert.doesNotMatch(i.donRayo, /cumple el|día \d|noviembre|Escorpio/);
  }
});

test("5.36.0 · de un año a otro cambia lo primero que se ve", () => {
  for (const playerId of ["a", "b", "c", "d"]) assert.notEqual(datoCumple({ ...full, playerId }).text, datoCumple({ ...full, playerId, year: 2027 }).text);
});

test("5.36.0 · la felicitación de Don Rayo lleva el dato si lo hay", () => {
  const p = { name: "Pitu", position: "Delantero", number: 9, season: "2026/27", stats: { apps: 9, goals: 4, assists: 5, mvps: 1 } };
  assert.match(buildBirthdayPrompt(p, { absurdo: "Pitu ha traído 0 tartas." }), /ESTADÍSTICA ABSURDA[\s\S]*0 tartas[\s\S]*vacilarle con cariño/);
  assert.doesNotMatch(buildBirthdayPrompt(p), /ABSURDA/);
});
