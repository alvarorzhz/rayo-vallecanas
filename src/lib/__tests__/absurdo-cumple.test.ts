import { test } from "node:test";
import assert from "node:assert/strict";
import { datoCumple, datosCumple, type CumpleInput } from "../fiestas/absurdo-cumple.ts";
import { dec } from "../fiestas/absurdo-texto.ts";

const base: CumpleInput = { playerId: "p1", name: "Pitu", month: 11, day: 14, year: 2026, number: 9, apps: [], team: [] };
const app = (date: string, goals = 0) => ({ date, goals, assists: 0, mvp: false });
const game = (date: string, gf: number, ga: number) => ({ date, gf, ga });

test("sin partidos, el departamento sigue investigando", () => {
  const d = datoCumple({ ...base, number: null });
  assert.match(d.text, /exactamente un año mayor/);
  assert.equal(d.now, "El departamento sigue investigando.");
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
