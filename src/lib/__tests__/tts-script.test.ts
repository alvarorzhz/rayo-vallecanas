import { test } from "node:test";
import assert from "node:assert/strict";
import { findAudio, splitSpeechScript } from "../noticias/tts-script.ts";
import { speechScript } from "../noticias/president.ts";
import { bomboScript } from "../loteria/bombo-voice.ts";

test("4.64.3 · el guion de Don Rayo se parte en lo que dice y cómo lo dice (3.8 no lee las notas)", () => {
  const s = splitSpeechScript(speechScript("¡Buenas noches, señores de la prensa! Dani, el MVP, ha estado enorme."));
  assert.equal(s.transcript, "¡Buenas noches, señores de la prensa! Dani, el eme uve pe, ha estado enorme.");
  assert.doesNotMatch(s.transcript, /#|PERFIL|NOTAS|Acento|Estilo/);
  assert.match(s.style, /^Don Rayo, presidente/);
  assert.match(s.style, /Escena: sala de prensa/);
  assert.match(s.style, /Acento: español de España, castizo\./);
  assert.doesNotMatch(s.style, /#|NOTAS DE DIRECCIÓN|TRANSCRIPCIÓN/);
});

test("4.64.3 · el bombo deja la pausa larga entre piezas para poder cortarlas", () => {
  const s = splitSpeechScript(bomboScript(["Primera cifra", "Segunda cifra", "Tercera cifra"]));
  assert.equal(s.transcript, "Primera cifra <long pause> Segunda cifra <long pause> Tercera cifra");
  assert.match(s.style, /Pausas:/);
});

test("4.64.3 · un texto sin guion va tal cual", () => {
  assert.deepEqual(splitSpeechScript("  Hola\n  qué tal "), { style: "", transcript: "Hola qué tal" });
});

test("4.64.3 · encuentra el audio en la respuesta de Interactions", () => {
  const r = { id: "x", steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "" }, { type: "audio", data: "QUJD", mime_type: "audio/l16" }] }] };
  assert.deepEqual(findAudio(r), { data: "QUJD", mime: "audio/l16" });
  assert.deepEqual(findAudio({ outputs: [{ type: "audio", data: "WFla" }] }), { data: "WFla", mime: undefined });
  assert.equal(findAudio({ steps: [{ content: [{ type: "text", text: "nada" }] }] }), null);
});
