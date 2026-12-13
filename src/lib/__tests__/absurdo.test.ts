import { test } from "node:test";
import assert from "node:assert/strict";
import { datoAbsurdo, datosAbsurdos, type HistMatch } from "../fiestas/absurdo.ts";

const names = new Map([["pitu", "Pitu"], ["dani", "Dani"]]);
const m = (id: string, date: string, gf: number, ga: number, extra: Partial<HistMatch> = {}): HistMatch =>
  ({ id, date, kickoff: "10:00:00", rival: "Helmántica CF", gf, ga, firstYes: null, firstScorer: null, assisters: [], ...extra });

// Pitu contesta el primero en 3 partidos: 2 victorias y un empate. En el resto se pierde.
const hist = [
  m("1", "2026-10-03", 2, 1, { firstYes: "pitu" }),
  m("2", "2026-10-10", 1, 1, { firstYes: "pitu" }),
  m("3", "2026-10-17", 3, 0, { firstYes: "pitu" }),
  m("4", "2026-10-24", 0, 2, { firstYes: "dani" }),
  m("5", "2026-10-31", 1, 3, { firstYes: "dani" }),
];
const up = { id: "x", date: "2026-11-28", kickoff: "10:00:00", rival: "Pinto", firstYes: null };

test("encuentra la racha de quien contesta el primero", () => {
  const d = datosAbsurdos(hist, up, names).find((x) => x.key === "voy-pitu");
  assert.ok(d);
  assert.equal(d.text, "Cuando Pitu contesta «Voy» el primero, el Rayo no conoce la derrota: 2 victorias y 1 empate en 3 partidos.");
  assert.equal(d.now, null);
});

test("si la condición se cumple ahora, lo dice y manda sobre el resto", () => {
  const d = datoAbsurdo(hist, { ...up, firstYes: "pitu" }, names);
  assert.deepEqual(d, { text: "Cuando Pitu contesta «Voy» el primero, el Rayo no conoce la derrota: 2 victorias y 1 empate en 3 partidos.", now: "Y esta vez Pitu ya ha contestado el primero 👀" });
});

test("nunca se le echa la culpa de las derrotas a una persona", () => {
  // Con Dani de primero se pierde siempre, pero solo hay 2: y además no se dice de personas
  const more = [...hist, m("6", "2026-11-07", 0, 1, { firstYes: "dani" })];
  assert.ok(!datosAbsurdos(more, up, names).some((x) => x.key === "voy-dani"));
});

test("las condiciones sin persona sí pueden ser gafes", () => {
  // Los sábados (3, 10, 17, 24, 31 oct son sábado): todo. Probamos las horas: a y media se pierde siempre
  const h = hist.map((x, i) => (i >= 2 ? { ...x, kickoff: "10:30:00", gf: 0, ga: 1 } : x));
  const d = datosAbsurdos(h, up, names).find((x) => x.key === "media");
  assert.match(d!.text, /^Cuando el partido empieza a y media, el Rayo no ha ganado nunca: 3 partidos, 3 derrotas y 0 empates/);
});

test("si pasa en todos los partidos no es dato (es la temporada)", () => {
  // Todos en sábado: «los sábados» no sale aunque haya victorias
  assert.ok(!datosAbsurdos(hist, up, names).some((x) => x.key === "dia-6"));
});

test("hacen falta al menos 3 partidos con la condición", () => {
  assert.equal(datoAbsurdo(hist.slice(0, 2), up, names), null);
});

test("de vez en cuando: no sale en todos los partidos, y el mismo partido da siempre lo mismo", () => {
  const ids = Array.from({ length: 30 }, (_, i) => `partido-${i}`);
  const shown = ids.filter((id) => datoAbsurdo(hist, { ...up, id }, names));
  assert.ok(shown.length > 10 && shown.length < 30);
  assert.deepEqual(datoAbsurdo(hist, { ...up, id: "abc" }, names), datoAbsurdo(hist, { ...up, id: "abc" }, names));
});

test("4.34.0 · datos de calendario: la luna, el horario y los festivos de Salamanca", async () => {
  const { fullMoon, newMoon, summerTime, nearHoliday } = await import("../fiestas/absurdo.ts");
  assert.ok(fullMoon("2026-11-24"));
  assert.ok(!fullMoon("2026-11-10"));
  assert.ok(newMoon("2026-11-09"));
  assert.ok(summerTime("2026-07-01"));
  assert.ok(!summerTime("2026-11-28"));
  assert.ok(nearHoliday("2026-06-13")); // San Juan de Sahagún
  assert.ok(nearHoliday("2026-04-14")); // Lunes de Aguas
  assert.ok(!nearHoliday("2026-11-20"));
  // Con luna llena se gana siempre; sin ella, no
  const lunas = ["2026-09-26", "2026-10-26", "2026-11-24"].map((d, i) => m(`l${i}`, d, 2, 0));
  const otros = ["2026-10-05", "2026-10-12", "2026-11-09"].map((d, i) => m(`o${i}`, d, 0, 1));
  const d = datosAbsurdos([...lunas, ...otros], { ...up, date: "2026-12-24" }, names).find((x) => x.key === "luna-llena");
  assert.equal(d?.text, "Con luna llena (o casi), el Rayo gana siempre: 3 de 3.");
  assert.equal(d?.now, "Y el próximo es con luna llena 🌕👀");
});

test("4.38.0 · el dato para Don Rayo: en la previa, el de la previa y sin emojis", async () => {
  const { datoDonRayo } = await import("../fiestas/absurdo.ts");
  const d = datoDonRayo(hist, { ...up, firstYes: "pitu" }, names, "previa");
  assert.equal(d, "Cuando Pitu contesta «Voy» el primero, el Rayo no conoce la derrota: 2 victorias y 1 empate en 3 partidos. Y ojo: esta vez Pitu ya ha contestado el primero.");
  assert.doesNotMatch(d!, /\p{Extended_Pictographic}/u);
  // Aunque la previa no enseñe dato ese día, Don Rayo siempre tiene uno si lo hay
  assert.ok(datoDonRayo(hist, { ...up, id: "sin-suerte" }, names, "previa"));
  assert.equal(datoDonRayo(hist.slice(0, 2), up, names, "previa"), null);
});

test("4.38.0 · el dato para Don Rayo en la crónica: mejor uno que se ha vuelto a cumplir hoy", async () => {
  const { datoDonRayo } = await import("../fiestas/absurdo.ts");
  // Hoy (partido 6) Pitu contestó el primero y se ganó: la racha sigue
  const today = m("6", "2026-11-07", 2, 0, { firstYes: "pitu" });
  const d = datoDonRayo([...hist, today], { id: "6", date: today.date, kickoff: today.kickoff, rival: today.rival, firstYes: "pitu" }, names, "cronica");
  assert.ok(d);
  assert.match(d, /Y hoy se ha vuelto a cumplir\.$/);
});
