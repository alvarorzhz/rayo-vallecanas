import { test } from "node:test";
import assert from "node:assert/strict";
import { autoFormat, fromBlocks, nextType, pasteLines, publishChecks, textBlock, toBlocks } from "../noticias/news-blocks.ts";
import { parseBody } from "../noticias/news.ts";

const BODY = `Llovía a cántaros.

## La reacción

> El empate lo cambió todo

![El equipo celebra](https://x.test/a.jpg)

Y llegó **el gol** de la tarde.`;
const kinds = (b: { t: string; text: string }[]) => b.map((x) => `${x.t}:${x.text}`);

test("abrir y volver a guardar deja el texto igual", () => {
  assert.equal(fromBlocks(toBlocks(BODY)), BODY);
  const qa = "Una charla con Iván.\n\nP: ¿Cómo estás?\n\nR: Muy bien, gracias.";
  assert.equal(fromBlocks(toBlocks(qa)), qa);
});

test("un texto con saltos sueltos se publica igual que antes de pasar por el editor", () => {
  const old = "Primera línea\nsegunda línea\n## Ladillo pegado\nsigue\n\n\n\nOtro párrafo";
  assert.deepEqual(parseBody(fromBlocks(toBlocks(old))), parseBody(old));
});

test("siempre hay dónde escribir: hoja en blanco o detrás de la última foto", () => {
  assert.deepEqual(kinds(toBlocks("")), ["p:"]);
  assert.deepEqual(kinds(toBlocks("![x](https://x.test/a.jpg)")), ["img:x", "p:"]);
  assert.equal(fromBlocks(toBlocks("")), "");
});

test("un párrafo que empieza por «R. García» no se convierte en una respuesta", () => {
  const body = fromBlocks([textBlock("p", "R. García marcó el segundo.")]);
  assert.equal(parseBody(body)[0].t, "p");
  assert.deepEqual(kinds(toBlocks(body)), ["p:R. García marcó el segundo."]);
  assert.equal(fromBlocks(toBlocks(body)), body);
});

test("las marcas de siempre siguen valiendo al escribir; P: y R:, solo en entrevistas", () => {
  assert.deepEqual(autoFormat("## La reacción", false), { t: "h", text: "La reacción" });
  assert.deepEqual(autoFormat("> ", false), { t: "quote", text: "" });
  assert.equal(autoFormat("P: hola", false), null);
  assert.deepEqual(autoFormat("P: hola", true), { t: "q", text: "hola" });
  assert.equal(autoFormat("2 > 1", true), null);
});

test("tras una pregunta va su respuesta, y al revés", () => {
  assert.deepEqual([nextType("q"), nextType("a"), nextType("h"), nextType("p")], ["a", "q", "p", "p"]);
});

test("pegar varios párrafos en mitad de otro no pierde ni una palabra", () => {
  assert.deepEqual(kinds(pasteLines("p", "Antes ", "uno\ndos\r\n\r\n## tres\ncuatro", " después")), ["p:Antes uno", "p:dos", "h:tres", "p:cuatro después"]);
  assert.deepEqual(kinds(pasteLines("p", "", "uno\ndos", "")), ["p:uno", "p:dos"]);
  assert.deepEqual(kinds(pasteLines("a", "Pues ", "uno\ndos", "")), ["a:Pues uno", "p:dos"]);
  assert.deepEqual(kinds(pasteLines("p", "Antes", "## Ladillo\nfin", "")), ["p:Antes", "h:Ladillo", "p:fin"]);
});

test("el repaso para lo que impide publicar y solo avisa de lo demás", () => {
  const good = { title: "El Rayo remonta", summary: "Resumen", body: BODY, cover: "x", subject: true, subjectLabel: "el partido", noCover: "Sin foto" };
  assert.deepEqual(publishChecks({ ...good, body: BODY.replace("cambió todo", "cambió todo — Iván") }).map((c) => c.level), ["ok"]);
  // 5.41.0 · Una cita sin dueño se avisa, pero no impide publicar
  assert.deepEqual(publishChecks(good).map((c) => c.level), ["ok", "warn"]);
  assert.deepEqual(publishChecks({ ...good, title: "", subject: false, body: "Corto" }).filter((c) => c.level === "stop").length, 3);
  assert.deepEqual(publishChecks({ ...good, cover: "", summary: "", body: BODY.replace("El equipo celebra", "") }).map((c) => c.level), ["ok", "warn", "warn", "warn", "warn"]);
});


test("5.41.0 · la cita guarda quién la dice y las claves van y vuelven igual", () => {
  const body = "⚡ El palo: a centímetros del empate\n\n> Este vestuario no se rinde — Iván, dorsal 14\n\n> Una frase sin dueño";
  assert.equal(fromBlocks(toBlocks(body)), body);
  assert.deepEqual(toBlocks(body).map((b) => [b.t, "by" in b ? b.by : undefined]), [["key", undefined], ["quote", "Iván, dorsal 14"], ["quote", undefined], ["p", undefined]].slice(0, toBlocks(body).length));
  assert.equal(nextType("key"), "key");
  assert.deepEqual(autoFormat("⚡ El palo", false), { t: "key", text: "El palo" });
});

test("5.41.0 · el nombre escrito de cualquier manera se guarda de forma que se vuelva a leer", () => {
  const [b] = toBlocks("> Vamos");
  for (const [typed, saved] of [["iván", "Iván"], [" Iván — capitán. ", "Iván capitán"], ["", undefined], ["—", undefined]] as const) {
    const line = fromBlocks([{ ...b, by: typed } as typeof b]);
    const back = parseBody(line)[0];
    assert.equal(back.t === "quote" ? back.by : "no", saved);
    assert.equal(back.t === "quote" ? back.text : "no", "Vamos");
  }
});
