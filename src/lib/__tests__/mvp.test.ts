import { test } from "node:test";
import assert from "node:assert/strict";
import { mvpClosesAt, mvpStage, ranking, untilLabel, type MvpBoard } from "../mvp/mvp.ts";

test("la votación del MVP se cierra a las 23:59 de Madrid del mismo día", () => {
  // Invierno (UTC+1): 15:00 UTC = 16:00 en Madrid
  assert.equal(mvpClosesAt(new Date("2026-11-08T15:00:00Z")).toISOString(), "2026-11-08T22:59:59.000Z");
  // Verano (UTC+2)
  assert.equal(mvpClosesAt(new Date("2027-05-02T10:00:00Z")).toISOString(), "2027-05-02T21:59:59.000Z");
  // Pasada la medianoche de Madrid (23:30 UTC = 00:30 del día 9): hasta las 23:59 del día 9
  assert.equal(mvpClosesAt(new Date("2026-11-08T23:30:00Z")).toISOString(), "2026-11-09T22:59:59.000Z");
});

test("si quedan menos de 6 horas (acta pasadas las 18:00), dura hasta el día siguiente", () => {
  // 19:04 en Madrid: antes cerraba a las 23:59 del mismo día
  assert.equal(mvpClosesAt(new Date("2026-11-29T18:04:00Z")).toISOString(), "2026-11-30T22:59:59.000Z");
  // 17:59 en Madrid: aún da tiempo de sobra ese mismo día
  assert.equal(mvpClosesAt(new Date("2026-11-29T16:59:00Z")).toISOString(), "2026-11-29T22:59:59.000Z");
  // 22:30 en Madrid
  const late = new Date("2026-11-08T21:30:00Z");
  assert.equal(mvpClosesAt(late).toISOString(), "2026-11-09T22:59:59.000Z");
  assert.equal(untilLabel(mvpClosesAt(late), late), "hasta mañana a las 23:59");
  const early = new Date("2026-11-08T15:00:00Z");
  assert.equal(untilLabel(mvpClosesAt(early), early), "hasta las 23:59");
});

const board = (o: Partial<MvpBoard>): MvpBoard => ({
  match_id: "m", closes_at: "2026-11-08T22:59:59Z", open: false, counted: true, winner_id: null, tie_ids: null, picked: false,
  voters: 0, eligible: 10, my_vote: null, my_player_id: null, tally: null, candidates: ["a", "b", "c"], ...o,
});

test("clasificación y estado de la votación", () => {
  assert.deepEqual(ranking(board({ tally: { b: 3, a: 1 } })), [{ id: "b", votes: 3 }, { id: "a", votes: 1 }]);
  assert.deepEqual(ranking(board({ open: true, counted: false })), []);
  assert.equal(mvpStage(board({ open: true, counted: false })), "open");
  assert.equal(mvpStage(board({ counted: false })), "counting");
  assert.equal(mvpStage(board({ winner_id: "a" })), "winner");
  assert.equal(mvpStage(board({ tie_ids: ["a", "b"] })), "tie");
  assert.equal(mvpStage(board({})), "empty");
});

test("la gala del MVP sale sola solo con ganador y en los días siguientes al cierre", async () => {
  const { galaFresh } = await import("../mvp/mvp.ts");
  const b = { counted: true, winner_id: "a", closes_at: "2026-11-08T22:59:59Z" };
  assert.equal(galaFresh(b, new Date("2026-11-09T10:00:00Z")), true);
  assert.equal(galaFresh(b, new Date("2026-11-14T10:00:00Z")), false);
  assert.equal(galaFresh({ ...b, winner_id: null }, new Date("2026-11-09T10:00:00Z")), false);
  assert.equal(galaFresh({ ...b, counted: false }, new Date("2026-11-09T10:00:00Z")), false);
});

test("4.38.8 · nueva hora de cierre: al menos 15 minutos y como mucho 7 días", async () => {
  const { checkMvpClose } = await import("../mvp/mvp.ts");
  const now = new Date("2026-11-29T20:00:00Z");
  assert.equal(checkMvpClose(null, now), "Elige el día y la hora de cierre");
  assert.match(checkMvpClose(new Date("2026-11-29T20:10:00Z"), now)!, /15 minutos/);
  assert.equal(checkMvpClose(new Date("2026-11-29T20:15:00Z"), now), null);
  assert.equal(checkMvpClose(new Date("2026-12-06T20:00:00Z"), now), null);
  assert.match(checkMvpClose(new Date("2026-12-06T20:01:00Z"), now)!, /7 días/);
});

test("4.38.8 · el campo de fecha va en hora de Madrid y los atajos se pueden elegir", async () => {
  const { closeShortcuts, madridInput } = await import("../mvp/mvp.ts");
  const { closesAt } = await import("../votaciones/polls.ts");
  assert.equal(madridInput("2026-11-29T22:59:59Z"), "2026-11-29T23:59");
  assert.equal(madridInput("2027-05-02T21:59:00Z"), "2027-05-02T23:59");
  // Ida y vuelta: lo que se escribe en el campo es la misma hora
  assert.equal(closesAt({ until: madridInput("2026-11-29T21:30:00Z") })!.toISOString(), "2026-11-29T21:30:00.000Z");
  // 21:00 en Madrid: +1 h, +3 h, hoy 23:59 y mañana 23:59
  const s = closeShortcuts(new Date("2026-11-29T20:00:00Z"));
  assert.deepEqual(s.map((x) => x.value), ["2026-11-29T22:00", "2026-11-30T00:00", "2026-11-29T23:59", "2026-11-30T23:59"]);
  // 23:50 en Madrid: «hoy a las 23:59» ya no llega a 15 minutos y no sale
  const late = closeShortcuts(new Date("2026-11-29T22:50:00Z"));
  assert.equal(late.some((x) => x.label === "Hoy a las 23:59"), false);
  assert.ok(late.some((x) => x.value === "2026-11-30T23:59"));
});

test("4.38.8 · la gala sale otra vez al repetirla, pero no a quien ya vio una de antes", async () => {
  const { galaKey, galaSeen } = await import("../mvp/mvp.ts");
  // Marca vieja (solo el partido) y gala de antes de esta versión: vista
  assert.equal(galaSeen(["m1"], "m1", "2026-11-29T22:59:59Z"), true);
  // La misma marca vieja no vale para una gala repetida después
  assert.equal(galaSeen(["m1"], "m1", "2026-12-01T10:00:00Z"), false);
  // Marca nueva: vale solo para esa hora de cierre
  const k = galaKey("m1", "2026-12-01T10:00:00Z");
  assert.equal(galaSeen([k], "m1", "2026-12-01T10:00:00Z"), true);
  assert.equal(galaSeen([k], "m1", "2026-12-02T10:00:00Z"), false);
  // Sin hora (pantallas que no la pasan): como antes
  assert.equal(galaSeen(["m1"], "m1"), true);
  assert.equal(galaKey("m1"), "m1");
});

test("4.65.0 · recordatorio del MVP: a las 23:xx de Madrid, si la votación cierra mañana", async () => {
  const { mvpRemindDue, madridHour } = await import("../mvp/mvp.ts");
  // Acta a las 19:04 de Madrid (invierno) → cierra mañana 23:59
  const created = "2026-11-29T18:04:00Z";
  const poll = { created_at: created, closes_at: mvpClosesAt(new Date(created)).toISOString(), closed_at: null };
  // 23:00 y 23:59 de Madrid (22:00 y 22:59 UTC en invierno): sí
  assert.equal(madridHour(new Date("2026-11-29T22:00:00Z")), 23);
  assert.equal(mvpRemindDue(poll, new Date("2026-11-29T22:00:00Z")), true);
  assert.equal(mvpRemindDue(poll, new Date("2026-11-29T22:59:00Z")), true);
  // 22:xx de Madrid (la tarea de las 21:00 UTC en invierno): no
  assert.equal(mvpRemindDue(poll, new Date("2026-11-29T21:30:00Z")), false);
  // Al día siguiente a las 23:xx ya cierra hoy (en una hora): no
  assert.equal(mvpRemindDue(poll, new Date("2026-11-30T22:10:00Z")), false);
  // Ya cerrada (se cerró antes a mano): no
  assert.equal(mvpRemindDue({ ...poll, closed_at: "2026-11-29T20:00:00Z" }, new Date("2026-11-29T22:30:00Z")), false);
});

test("4.65.0 · recordatorio del MVP en verano (UTC+2) y sin repetir el aviso de apertura", async () => {
  const { mvpRemindDue } = await import("../mvp/mvp.ts");
  const created = "2027-05-02T17:30:00Z"; // 19:30 en Madrid → cierra el 3 a las 23:59
  const poll = { created_at: created, closes_at: mvpClosesAt(new Date(created)).toISOString(), closed_at: null };
  assert.equal(mvpRemindDue(poll, new Date("2027-05-02T21:20:00Z")), true); // 23:20 Madrid
  assert.equal(mvpRemindDue(poll, new Date("2027-05-02T22:20:00Z")), false); // 0:20 Madrid, ya es el día 3
  // Acta a las 22:40: acaban de avisar de que se abre, no se recuerda a los 20 minutos
  const late = "2027-05-02T20:40:00Z";
  const fresh = { created_at: late, closes_at: mvpClosesAt(new Date(late)).toISOString(), closed_at: null };
  assert.equal(mvpRemindDue(fresh, new Date("2027-05-02T21:05:00Z")), false);
  // Votación que cierra hoy mismo (acta por la mañana): no
  const morning = "2027-05-02T09:00:00Z";
  assert.equal(mvpRemindDue({ created_at: morning, closes_at: mvpClosesAt(new Date(morning)).toISOString(), closed_at: null }, new Date("2027-05-02T21:20:00Z")), false);
});
