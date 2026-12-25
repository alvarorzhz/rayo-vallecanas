/** 5.40.0 · «Juega con nosotros»: qué se acepta, cómo queda y qué se avisa. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactLabel, parseContact, parseWebMessage, webMessageExpiry, webMessagePush, webReply } from "../web/web-messages.ts";

const parse = (o: Record<string, string>) => parseWebMessage((k) => o[k] ?? null);
const probar = { kind: "probar", name: " Marcos ", position: "medio", contact: "600 12 34 56", adult: "on" };

test("contacto: un teléfono o un email, y nada más", () => {
  assert.equal(parseContact("600 12 34 56"), "34600123456");
  assert.equal(parseContact("+351 912 345 678"), "351912345678");
  assert.equal(parseContact(" Laura@Ejemplo.ES "), "laura@ejemplo.es");
  for (const bad of ["", "12345", "llámame al 600123456", "https://spam.example", "a@b", "a@b.es?cc=c@d.es", "1".repeat(16), null]) assert.equal(parseContact(bad), null, String(bad));
  assert.equal(contactLabel("34600123456"), "600 123 456");
  assert.equal(contactLabel("351912345678"), "+351912345678");
});

test("probar: hace falta la posición y ser mayor de edad", () => {
  assert.deepEqual(parse({ ...probar, org: "Otro", proposal: "x", message: "Hola\r\n\r\n\r\n\r\nadiós" }),
    { ok: { kind: "probar", name: "Marcos", contact: "34600123456", position: "medio", org: null, proposal: null, message: "Hola\n\nadiós" } });
  assert.match((parse({ ...probar, adult: "" }) as { error: string }).error, /18 años/);
  assert.match((parse({ ...probar, position: "utillero" }) as { error: string }).error, /juegas/);
  assert.match((parse({ ...probar, name: "7" }) as { error: string }).error, /nombre/);
});

test("amistoso y patrocinar: hace falta el equipo o el negocio, y no la edad", () => {
  assert.match((parse({ kind: "amistoso", name: "Laura", contact: "l@e.es" }) as { error: string }).error, /equipo/);
  assert.match((parse({ kind: "patrocinar", name: "Laura", contact: "l@e.es" }) as { error: string }).error, /negocio/);
  assert.deepEqual(parse({ kind: "amistoso", name: "Laura", org: "Los del Tormes", proposal: "Un sábado", contact: "l@e.es", position: "medio" }),
    { ok: { kind: "amistoso", name: "Laura", contact: "l@e.es", position: null, org: "Los del Tormes", proposal: "Un sábado", message: null } });
});

test("el aviso lleva el nombre sin enlaces, y el historial de avisos no lo lleva", () => {
  const m = (parse({ ...probar, name: "Marcos https://spam.example" }) as { ok: Parameters<typeof webMessagePush>[0] }).ok;
  const p = webMessagePush(m);
  assert.equal(p.body, "Marcos https spam example quiere probar con el equipo. Juega de medio.");
  assert.equal(p.log.body, "Quiere probar.");
  assert.match(webReply(m), /^¡Hola, Marcos!/);
});

test("se borra a los 3 meses, también si ese mes es más corto", () => {
  assert.equal(webMessageExpiry("2026-12-18T10:00:00Z").toISOString().slice(0, 10), "2027-03-18");
  assert.equal(webMessageExpiry("2026-11-30T10:00:00Z").toISOString().slice(0, 10), "2027-02-28");
});
