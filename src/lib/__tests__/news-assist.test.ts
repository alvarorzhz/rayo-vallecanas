import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAssistPrompt, maskNames, maskPhotos, readAssist, type AssistInput } from "../noticias/news-assist.ts";

const people = [{ first_name: "Iván", last_name: "García López" }, { first_name: "José Luis", last_name: "Peña" }];
const piece: AssistInput = { task: "corregir", kind: "cronica", kicker: "Jornada 9", title: "El Rayo remonta", summary: "", body: "Llobia a cantaros y el balon no corria. Ganamos en el ultimo minuto." };

test("a la IA no le llega ningún nombre con apellidos, aunque falten tildes, y vuelven bien escritos", () => {
  const m = maskNames("ivan garcia marcó, José Luis Peña paró y García López celebró. Iván García López, MVP.", people);
  assert.doesNotMatch(m.text, /garcia marc|Peña paró|Iván García/i);
  assert.equal(m.masked, true);
  assert.equal(m.restore(m.text), "Iván García marcó, José Luis Peña paró y García López celebró. Iván García López, MVP.");
  assert.equal(maskNames("Chino y Gato", people).masked, false);
  assert.equal(maskNames("Ivana Garciandía", people).masked, false);
});

test("las fotos no viajan y vuelven a su sitio, aunque la IA se coma una", () => {
  const body = "Uno\n\n![pie](https://x.test/a.jpg)\n\nDos\n\n![](https://x.test/b.jpg)";
  const m = maskPhotos(body);
  assert.doesNotMatch(m.text, /https/);
  assert.equal(m.restore(m.text), body);
  assert.equal(m.restore("Uno\n\n[FOTO 1]\n\nDos corto"), "Uno\n\n![pie](https://x.test/a.jpg)\n\nDos corto\n\n![](https://x.test/b.jpg)");
  assert.equal(m.restore("[FOTO 1]\n\n[FOTO 1]\n\n[FOTO 2]").match(/a\.jpg/g)?.length, 1);
});

test("corregir: solo acepta algo del mismo tamaño y no toca lo que estaba vacío", () => {
  const good = readAssist(piece, "ANTETÍTULO: Jornada 9\nTITULAR: El Rayo remonta\nENTRADILLA: \nCUERPO:\nLlovía a cántaros y el balón no corría. Ganamos en el último minuto.");
  assert.equal(good.error, undefined);
  assert.equal(good.body, "Llovía a cántaros y el balón no corría. Ganamos en el último minuto.");
  assert.equal(good.summary, "");
  assert.ok(readAssist(piece, "CUERPO:\nLlovía.").error);
  assert.ok(readAssist(piece, "No puedo ayudarte con eso.").error);
});

test("corregir no quita el punto ni las comillas del titular", () => {
  assert.equal(readAssist({ ...piece, title: "«Volveremos», dice Gato." }, `TITULAR: «Volveremos», dice Gato.\nCUERPO:\n${piece.body}`).title, "«Volveremos», dice Gato.");
});

test("titulares, entradilla y recorte", () => {
  assert.deepEqual(readAssist({ ...piece, task: "titulares" }, "Aquí van:\n- **Remontada bajo la lluvia**\n- «El Rayo no se moja».\n3. Agua y goles").titles, ["Remontada bajo la lluvia", "El Rayo no se moja", "Agua y goles"]);
  assert.ok(readAssist({ ...piece, task: "titulares" }, "").error);
  assert.equal(readAssist({ ...piece, task: "entradilla" }, "ENTRADILLA: Dos goles al final\ndan la vuelta.").summary, "Dos goles al final dan la vuelta.");
  assert.equal(readAssist({ ...piece, task: "acortar" }, "CUERPO:\nLlovía a cántaros. Ganamos al final.").body, "Llovía a cántaros. Ganamos al final.");
  assert.ok(readAssist({ ...piece, task: "acortar" }, `CUERPO:\n${piece.body}`).error);
});

test("las instrucciones llevan la pieza y piden no inventar", () => {
  for (const task of ["corregir", "titulares", "entradilla", "acortar"] as const) assert.match(buildAssistPrompt({ ...piece, task }), /Llobia a cantaros/);
  assert.match(buildAssistPrompt({ ...piece, task: "acortar", kind: "entrevista" }), /conserva todas las preguntas/);
});

test("5.41.0 · las tres claves abren el texto, sustituyen a las que hubiera y piden el formato justo", () => {
  const body = "⚡ Vieja: se va\n\nEl Rayo jugó su mejor partido del curso.";
  const i: AssistInput = { ...piece, task: "claves", body };
  assert.match(buildAssistPrompt(i), /tres claves/);
  const r = readAssist(i, "1. El mejor Rayo: combinó con criterio\n- El palo: rozó el empate\n⚡ Seguimos vivos: queda un partido\n⚡ De más: no cabe");
  assert.equal(r.body, "⚡ El mejor Rayo: combinó con criterio\n\n⚡ El palo: rozó el empate\n\n⚡ Seguimos vivos: queda un partido\n\nEl Rayo jugó su mejor partido del curso.");
  assert.ok(readAssist(i, "No puedo ayudarte").error);
});
