import { test } from "node:test";
import assert from "node:assert/strict";
import { bomboCalls, groupMessage, padNumber, raffleName, whatsappUrl, winnerMessage } from "../lottery/winner.ts";

test("el número lleva los ceros de la papeleta", () => {
  assert.equal(padNumber(7, 300), "007");
  assert.equal(padNumber(123, 300), "123");
  assert.equal(padNumber(5, 9), "5");
});

test("el nombre de la rifa se lee bien en la frase", () => {
  assert.equal(raffleName("Rifa de Navidad"), "la Rifa de Navidad");
  assert.equal(raffleName("La rifa de Reyes"), "la rifa de Reyes");
  assert.equal(raffleName("Cesta"), "la rifa «Cesta»");
});

test("mensaje al ganador: le tutea por su nombre de pila, con premio y enlace", () => {
  const t = winnerMessage({ buyer: "María López García", number: 123, raffle: "Rifa de Navidad", prize: "Una cesta de Navidad", url: "https://x.test/rifa/navidad" });
  assert.match(t, /^🏆 ¡Enhorabuena, María!/);
  assert.match(t, /Tu número \*123\* ha salido premiado en la Rifa de Navidad del Rayo Vallecañas\./);
  assert.match(t, /🎁 Premio: Una cesta de Navidad/);
  assert.match(t, /https:\/\/x\.test\/rifa\/navidad/);
  assert.doesNotMatch(t, /López/);
});

test("mensaje al ganador sin nombre ni premio ni web pública", () => {
  const t = winnerMessage({ buyer: null, number: 4, raffle: "Cesta", prize: null, url: null });
  assert.match(t, /^🏆 ¡Enhorabuena!/);
  assert.doesNotMatch(t, /Premio|🔎/);
});

test("mensaje para el grupo: el número, sin nombres, con lo recaudado y el acta", () => {
  const t = groupMessage({ number: 88, raffle: "Rifa de Reyes", prize: "Un jamón", sold: true, soldCount: 150, raisedCents: 30000, url: "https://x.test/rifa/reyes" });
  assert.match(t, /ganador de la Rifa de Reyes/);
  assert.match(t, /\*88\*/);
  assert.match(t, /Se lleva un jamón\./);
  assert.match(t, /150 números y recaudado 300,00\s€/);
  assert.match(t, /cómo se hizo el sorteo: https:\/\/x\.test\/rifa\/reyes/);
});

test("mensaje para el grupo con el número sin vender", () => {
  const t = groupMessage({ number: 9, raffle: "Rifa", prize: null, sold: false, soldCount: 0, raisedCents: 0, url: null });
  assert.match(t, /no se había vendido/);
  assert.match(t, /¡Gracias a todos por colaborar!/);
});

test("enlace de WhatsApp con y sin teléfono, sin romper los emojis", () => {
  assert.equal(whatsappUrl("34600111222", "¡Hola! 🏆"), "https://api.whatsapp.com/send?phone=34600111222&text=%C2%A1Hola!%20%F0%9F%8F%86");
  assert.equal(whatsappUrl(null, "x"), "https://api.whatsapp.com/send?text=x");
});

test("el locutor canta las cifras una a una y luego el número", () => {
  const c = bomboCalls(7, 300, true);
  assert.deepEqual(c.digits.map((l) => l.text), ["Primera cifra: ¡cero!", "Segunda cifra: ¡cero!", "Tercera cifra: ¡siete!"]);
  assert.deepEqual(c.end.map((l) => l.text), ["¡El número ganador es el 7!", "¡Enhorabuena!"]);
  assert.equal(bomboCalls(3, 9, false).digits.length, 0);
  assert.equal(bomboCalls(3, 9, false).end[1].text, "Ese número no se vendió.");
});
