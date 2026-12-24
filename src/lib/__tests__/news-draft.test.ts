import { test } from "node:test";
import assert from "node:assert/strict";
import { asideKeyFor, copyDate, copyIsUseless, describeCopy, draftKeyFor, copyToOffer, hasContent, isStale, parseCopy, sameSnap, type Snap } from "../noticias/news-draft.ts";

const blank: Snap = { kind: "cronica", matchId: "", playerId: "", sponsorId: "", kicker: "", title: "", summary: "", body: "", byline: "", notes: "", cover: "", caption: "", questions: [] };
const DAY = 86_400_000;
const now = Date.parse("2026-11-30T18:00:00Z");

test("cada pieza tiene su hueco y su copia aparte", () => {
  assert.equal(draftKeyFor(null), "rv-voz-nueva");
  assert.equal(draftKeyFor("abc"), "rv-voz-abc");
  assert.equal(asideKeyFor("rv-voz-nueva"), "rv-voz-nueva:aparte");
});

test("solo se aceptan copias con la forma esperada", () => {
  assert.equal(parseCopy(null), null);
  assert.equal(parseCopy("{roto"), null);
  assert.equal(parseCopy(JSON.stringify({ at: 1, snap: { body: "x" } })), null);
  const ok = { at: 1, snap: { ...blank, body: "x" } };
  assert.deepEqual(parseCopy(JSON.stringify(ok)), ok);
});

test("una copia olvidada hace más de 30 días sobra", () => {
  assert.equal(isStale(now - 29 * DAY, now), false);
  assert.equal(isStale(now - 31 * DAY, now), true);
  const old = { at: now - 60 * DAY, snap: { ...blank, title: "Crónica de octubre" } };
  assert.equal(copyIsUseless(old, JSON.stringify(blank), null, now), true);
});

test("sobra si es igual a lo que hay o más vieja que lo guardado; si no, se ofrece", () => {
  const snap = { ...blank, kind: "entrevista" as const, questions: ["¿Cómo llegaste al Rayo?"] };
  const c = { at: now - DAY, snap };
  assert.equal(copyIsUseless(c, JSON.stringify(snap), null, now), true);
  assert.equal(copyIsUseless(c, JSON.stringify(blank), now - 2 * DAY, now), false);
  assert.equal(copyIsUseless(c, JSON.stringify(blank), now, now), true);
  assert.equal(copyIsUseless(c, JSON.stringify(blank), null, now), false);
});

test("una pantalla en blanco no cuenta como algo escrito", () => {
  assert.equal(hasContent(blank), false);
  assert.equal(hasContent({ ...blank, questions: ["  "] }), false);
  assert.equal(hasContent({ ...blank, questions: ["¿Qué tal?"] }), true);
  assert.equal(hasContent({ ...blank, title: "Hola" }), true);
});

test("el aviso dice qué pieza es y de cuándo, con el mes", () => {
  assert.equal(describeCopy({ ...blank, title: "Remontada en Tejares" }), "una crónica: «Remontada en Tejares»");
  assert.equal(describeCopy({ ...blank, kind: "entrevista", questions: ["a?", "b?", ""] }, "Iván"), "una entrevista a Iván (2 preguntas)");
  assert.equal(describeCopy({ ...blank, kind: "comunicado" }), "un comunicado oficial");
  assert.match(copyDate(Date.parse("2026-11-03T19:15:00Z")), /noviembre/);
});

test("5.23.0 · con el borrador ya en la app, una copia más vieja sobra, pero no sus preguntas sin mandar", () => {
  const server = { ...blank, kind: "entrevista" as const, playerId: "ivan", title: "Entrevista a Iván", body: "Lo último" };
  const old = { at: now - 60_000, snap: { ...server, body: "Lo de antes", questions: ["¿Cómo llegaste al Rayo?"] } };
  assert.deepEqual(copyToOffer(old, server, now, now), { ...server, questions: ["¿Cómo llegaste al Rayo?"] });
  assert.equal(copyToOffer({ ...old, snap: { ...old.snap, questions: [] } }, server, now, now), null);
  // Ya mandadas: no se ofrecen otra vez
  assert.equal(copyToOffer(old, { ...server, questions: ["¿Cómo llegaste al Rayo?"] }, now, now), null);
  // Más nueva que la de la app: se ofrece entera
  assert.deepEqual(copyToOffer({ ...old, at: now + 1000 }, server, now, now), old.snap);
  assert.equal(copyToOffer(old, blank, null, now + 31 * DAY), null);
});

test("los espacios de los bordes no cuentan como cambio", () => {
  assert.equal(sameSnap({ ...blank, title: "Hola " }, { ...blank, title: "Hola" }), true);
  assert.equal(sameSnap({ ...blank, title: "Hola a todos" }, { ...blank, title: "Hola" }), false);
});
