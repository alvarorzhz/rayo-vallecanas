import { test } from "node:test";
import assert from "node:assert/strict";
import { cardDecision, promptDecision } from "../push/push-prompt-rules.ts";
import { pushGroupWaText, pushWaText } from "../push/push-wa.ts";

const base = { supported: true, permission: "default" as NotificationPermission, ios: false, standalone: false, lastAt: 0, times: 0, now: Date.UTC(2026, 10, 12) };
const day = 864e5;

test("pide activar los avisos a quien no los tiene", () => {
  assert.equal(promptDecision(base), "ask");
});

test("con permiso concedido no sale nunca", () => {
  assert.equal(promptDecision({ ...base, permission: "granted" }), null);
});

test("tras «Ahora no» descansa una semana", () => {
  assert.equal(promptDecision({ ...base, lastAt: base.now - 6 * day, times: 1 }), null);
  assert.equal(promptDecision({ ...base, lastAt: base.now - 8 * day, times: 1 }), "ask");
});

test("quien gastó los dos «Ahora no» de antes la vuelve a ver; tras cuatro, ya no", () => {
  assert.equal(promptDecision({ ...base, lastAt: base.now - 8 * day, times: 2 }), "ask");
  assert.equal(promptDecision({ ...base, lastAt: base.now - 400 * day, times: 4 }), null);
});

test("con avisos en otro dispositivo: al mes y solo dos veces", () => {
  const other = { ...base, elsewhere: true };
  assert.equal(promptDecision(other), "ask");
  assert.equal(promptDecision({ ...other, lastAt: base.now - 10 * day, times: 1 }), null);
  assert.equal(promptDecision({ ...other, lastAt: base.now - 31 * day, times: 1 }), "ask");
  assert.equal(promptDecision({ ...other, lastAt: base.now - 400 * day, times: 2 }), null);
});

test("tarjeta de Inicio: solo en pantallas táctiles, y al quitarla vuelve a los pocos días", () => {
  const card = { ...base, touch: true, hiddenAt: 0 };
  assert.equal(cardDecision(card), "ask");
  assert.equal(cardDecision({ ...card, touch: false }), null);
  assert.equal(cardDecision({ ...card, permission: "granted" }), null);
  assert.equal(cardDecision({ ...card, permission: "denied" }), "denied");
  assert.equal(cardDecision({ ...card, supported: false, permission: null, ios: true }), "ios");
  assert.equal(cardDecision({ ...card, hiddenAt: base.now - 3 * day }), null);
  assert.equal(cardDecision({ ...card, hiddenAt: base.now - 5 * day }), "ask");
});

test("WhatsApp para quien no tiene avisos: nombre de pila y enlace a los pasos", () => {
  const t = pushWaText("Dani López", "https://rayo.test");
  assert.match(t, /^¡Hola, Dani! /);
  assert.match(t, /https:\/\/rayo\.test\/perfil\/avisos\n/);
});

test("bloqueados: se explica una sola vez", () => {
  assert.equal(promptDecision({ ...base, permission: "denied" }), "denied");
  assert.equal(promptDecision({ ...base, permission: "denied", lastAt: base.now - 60 * day, times: 1 }), null);
});

test("iPhone sin instalar: explica cómo instalarla", () => {
  assert.equal(promptDecision({ ...base, supported: false, permission: null, ios: true }), "ios");
  assert.equal(promptDecision({ ...base, supported: false, permission: null, ios: true, standalone: true }), null);
  assert.equal(promptDecision({ ...base, supported: false, permission: null }), null);
});

test("5.48.0 · el mensaje para el grupo lleva el enlace a los pasos", () => {
  const t = pushGroupWaText("https://rayo.test");
  assert.match(t, /https:\/\/rayo\.test\/perfil\/avisos/);
  assert.match(t, /iPhone/);
});
