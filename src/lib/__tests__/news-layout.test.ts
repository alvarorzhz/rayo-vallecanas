import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureTitle, frontNumber, frontQuote, layoutBody, planFront, pressColumn, quoteItems, quotesOf, shirtOf, splitKey, who } from "../noticias/news-layout.ts";
import { parseBody, plainText, splitQuote } from "../noticias/news.ts";

test("5.41.0 · quién dice la cita, sin confundir una raya en mitad de la frase", () => {
  assert.deepEqual(splitQuote("«Nos vamos con rabia» — Iván, dorsal 14"), { text: "Nos vamos con rabia", by: "Iván, dorsal 14" });
  assert.deepEqual(splitQuote("Jugamos bien — y ya está"), { text: "Jugamos bien — y ya está" });
  assert.deepEqual(splitQuote("Perdimos — Pero el domingo volvemos y ganamos seguro."), { text: "Perdimos — Pero el domingo volvemos y ganamos seguro." });
  assert.deepEqual(splitQuote("Vamos"), { text: "Vamos" });
});

test("5.41.0 · las claves se juntan y no salen en el resumen", () => {
  const body = "⚡ El palo: a centímetros del empate\n⚡ Seguimos undécimos\n\nTexto.";
  assert.deepEqual(layoutBody(body), [
    { t: "keys", items: [{ title: "El palo", detail: "A centímetros del empate" }, { title: "Seguimos undécimos", detail: "" }] },
    { t: "p", text: "Texto." },
  ]);
  assert.equal(plainText(body), "Texto.");
  assert.deepEqual(splitKey("**A las 20:30**"), { title: "A las 20:30", detail: "" });
});

test("5.41.0 · foto y cita, cita grande; dos con nombre seguidas, cara a cara; una sola, suelta", () => {
  const t = (b: string) => layoutBody(b).map((x) => x.t);
  assert.deepEqual(t("![pie](https://x.test/a.jpg)\n\n> Vamos — Iván"), ["big"]);
  assert.deepEqual(t("> Uno — Iván\n\n> Dos — Rami"), ["duel"]);
  assert.deepEqual(t("> Uno — Iván\n\n> Dos — Iván, capitán"), ["quote", "quote"]);
  assert.deepEqual(t("> Uno\n\n> Dos"), ["quote", "quote"]);
  // El número de cada cita es el mismo que usa la imagen para compartir
  const body = "> Uno — Iván\n\n> Dos — Rami\n\nTexto.\n\n![](https://x.test/a.jpg)\n\n> Tres";
  const n = layoutBody(body).flatMap((x) => (x.t === "duel" ? [x.a, x.b] : x.t === "big" ? [x.quote] : x.t === "quote" ? [x] : []));
  assert.deepEqual(n.map((q) => quotesOf(body)[q.n].text), n.map((q) => q.text));
  assert.equal(quotesOf(body)[2].photo, "https://x.test/a.jpg");
  assert.equal(parseBody(body).length, 5);
  assert.equal(who("Iván, dorsal 14"), "iván");
  assert.equal(shirtOf("Iván, dorsal 14"), 14);
  assert.equal(shirtOf("Rami, portero"), null);
});

const now = Date.parse("2026-12-22T12:00:00Z");
const piece = (title: string, body: string, day = "2026-12-21", kind = "cronica") => ({ kind, title, body, published_at: `${day}T10:00:00Z`, match: { round: "Jornada 10" } });

test("5.41.0 · la frase de la portada: de lo más reciente, mejor con nombre y sin repetir el titular", () => {
  assert.deepEqual(frontQuote([piece("La chilena", "> Una sin nombre\n\nTexto\n\n> Vamos — Iván")], now)?.text, "Vamos");
  assert.equal(frontQuote([piece("La chilena", "> Vamos — Iván")], now)?.label, "La frase de la jornada 10");
  assert.equal(frontQuote([piece("«El portero vive solo»", "> El portero vive solo — Rami")], now), null);
  assert.equal(frontQuote([piece("Vieja", "> Vamos — Iván", "2026-10-01")], now), null);
  assert.equal(frontQuote([piece("Oficial", "> Vamos — Iván", "2026-12-21", "comunicado")], now), null);
  assert.equal(frontQuote([], now), null);
});

const table = (...pts: number[]) => ({ rows: pts.map((points, i) => ({ teamId: String(i), name: `Equipo ${i}`, points })), us: "1" });
test("5.41.0 · el número: la racha de goles y, si no la hay, los puntos con el de encima", () => {
  const n = frontNumber([["Eisiel"], ["Samu"], ["Eisiel", "Eisiel"], ["Samu", "Eisiel", "Eisiel"]], null);
  assert.equal(n?.big, "5/7");
  assert.equal(n?.text, "Eisiel ha marcado 5 de los últimos 7 goles del Rayo");
  assert.equal(n?.note, "Los demás: Samu (2).");
  assert.equal(n?.bars?.length, 7);
  assert.equal(frontNumber([["A"], ["B", "C"], ["D", "E"]], null), null);
  assert.equal(frontNumber([], table(7, 5, 1))?.text, "puntos nos separan del Equipo 0, el equipo que tenemos encima");
  assert.equal(frontNumber([], table(6, 5, 1))?.text, "punto nos separa del Equipo 0, el equipo que tenemos encima");
  assert.equal(frontNumber([], table(30, 5, 1)), null);
  assert.equal(frontNumber([], { ...table(9, 5), us: "0" })?.text, "puntos le sacamos al Equipo 1, el segundo");
  assert.equal(frontNumber([], { ...table(9, 5), us: "nadie" }), null);
});

test("5.41.0 · Don Rayo de columnista y el próximo partido", () => {
  assert.deepEqual(pressColumn(["El palo no pagó.", "Lo pago yo.", "Sin recibo."], 1), { title: "El palo no pagó", text: "Lo pago yo." });
  assert.deepEqual(pressColumn(["Solo esto."]), { title: "Don Rayo ha hablado", text: "Solo esto." });
  assert.equal(fixtureTitle("RL Redux", { pos: 4, points: 19 }), "RL Redux llega cuarto, con 19 puntos");
  assert.equal(fixtureTitle("RL Redux", null), "Toca RL Redux");
});

test("5.41.0 · la portada no pierde ni repite ninguna noticia", () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ id: i, kind: i % 3 ? "cronica" : "comunicado", cover_url: i % 4 ? null : "x", match: i % 3 ? { goals_for: 1 } : null }));
  const p = planFront(items);
  assert.deepEqual([p.lead!, ...p.heads, ...p.cards, ...p.reports, ...p.lines].map((x) => x.id).sort((a, b) => a - b), items.map((x) => x.id));
  assert.equal(planFront([]).lead, null);
});

const zoneNow = Date.parse("2026-12-25T12:00:00Z");
const zonePiece = (id: string, day: string, body: string) => ({ id, kind: "cronica", title: "Crónica", body, published_at: `${day}T10:00:00Z`, match: { round: "Jornada 7" } });
const zoneItems = [zonePiece("b", "2026-12-23", "> Lo escrito en el texto\n> — Dani"), zonePiece("a", "2026-12-16", "Sin citas")];
test("lo dicho en la zona mixta va por delante de las citas, y la más corta", () => {
  const q = frontQuote(zoneItems, zoneNow, (a) => (a.id === "b" ? [{ text: "Una frase bastante más larga que la otra", by: "Javi" }, { text: "Frase corta", by: "Iván, dorsal 14" }] : []))!;
  assert.deepEqual([q.text, q.by, q.zone, q.item.id], ["Frase corta", "Iván, dorsal 14", true, "b"]);
});
test("sin zona mixta, como siempre", () => assert.equal(frontQuote(zoneItems, zoneNow)!.zone, false));
test("5.42.1 · un comunicado o una promoción por delante no dejan sin frase a la crónica", () => {
  const front = [piece("Oficial", "Texto", "2026-12-21", "comunicado"), piece("Oferta", "Texto", "2026-12-21", "promocion"), piece("Otro", "Texto", "2026-12-21", "comunicado"), piece("La chilena", "Sin citas")];
  assert.deepEqual(quoteItems(front, now).map((a) => a.title), ["La chilena"]);
  assert.equal(frontQuote(front, now, () => [{ text: "Frase corta", by: "Iván" }])?.item.title, "La chilena");
});
