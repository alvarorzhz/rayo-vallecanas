import { test } from "node:test";
import assert from "node:assert/strict";
import { goalsLine, pickSaid, quotesBy, resultTitle, scoreOf, splitExpired } from "../noticias/voice-box.ts";
import { planFront } from "../noticias/news-layout.ts";

const now = Date.parse("2027-01-12T10:00:00Z");
const match = (id: string, day: string, goals: [number, number] | null = [2, 0]) => ({ id, match_date: day, status: goals ? "played" : "scheduled", goals_for: goals?.[0] ?? null, goals_against: goals?.[1] ?? null, is_home: true, round: "Jornada 8" });
const piece = (id: string, kind: string, at: string, m: ReturnType<typeof match> | null = null) => ({ id, kind, published_at: `${at}T10:00:00Z`, cover_url: null, match: m });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join();

test("5.45.0 · la previa manda hasta que se juega; después, el resultado", () => {
  const old = piece("vieja", "cronica", "2027-01-04", match("a", "2027-01-03"));
  const before = splitExpired([piece("previa", "previa", "2027-01-09", match("b", "2027-01-10", null)), old], now);
  assert.deepEqual([ids(before.fresh), before.result], ["previa,vieja", null]);
  const items = [piece("previa", "previa", "2027-01-09", match("b", "2027-01-10")), old];
  const after = splitExpired(items, now);
  assert.deepEqual([ids(after.fresh), ids(after.expired), after.result?.id], ["vieja", "", "previa"]);
  // Si un comunicado de antes del partido iba por delante, también abre el resultado
  assert.equal(splitExpired([piece("oficial", "comunicado", "2027-01-10"), ...items], now).result?.id, "previa");
});

test("5.45.0 · con la crónica publicada, con algo más nuevo o pasada una semana, la previa va al final", () => {
  const previa = piece("previa", "previa", "2027-01-09", match("b", "2027-01-10"));
  const cronica = piece("cronica", "cronica", "2027-01-11", match("b", "2027-01-10"));
  for (const [list, at] of [[[cronica, previa], now], [[piece("oficial", "comunicado", "2027-01-11"), previa], now], [[previa, piece("x", "entrevista", "2027-01-02")], now + 10 * 86_400_000]] as const) {
    const s = splitExpired([...list], at);
    assert.equal(s.result, null);
    assert.equal(ids(s.expired), "previa");
  }
  // Solo hay previas viejas: se quedan como están
  assert.equal(ids(splitExpired([previa], now + 30 * 86_400_000).fresh), "previa");
  assert.deepEqual(splitExpired([], now), { fresh: [], expired: [], result: null });
});

test("5.45.0 · con el resultado abriendo, la portada tampoco pierde ni repite noticias", () => {
  const items = Array.from({ length: 9 }, (_, i) => piece(String(i), i % 2 ? "cronica" : "comunicado", "2027-01-04"));
  const old = [piece("p", "previa", "2027-01-01")];
  const p = planFront(items, { result: true, expired: old });
  assert.equal(p.lead, null);
  assert.equal([...p.heads, ...p.cards, ...p.reports, ...p.lines].map((x) => x.id).sort().join(), "0,1,2,3,4,5,6,7,8,p");
});

test("5.45.0 · el titular y los goles del resultado", () => {
  assert.equal(resultTitle({ goals_for: 2, goals_against: 0 }, "Helmántica CF"), "El Rayo gana a Helmántica CF");
  assert.equal(resultTitle({ goals_for: 2, goals_against: 0 }, "Helmántica CF", true), "El Rayo gana al líder");
  assert.equal(resultTitle({ goals_for: 1, goals_against: 1 }, "Los Troncos"), "El Rayo empata con Los Troncos");
  assert.equal(resultTitle({ goals_for: 0, goals_against: 1 }, "Los Troncos", true), "El Rayo cae ante el líder");
  const g = (name: string | null, own = false) => ({ name, own });
  assert.equal(goalsLine([g("Dani"), g("Fuentes")]), "Goles de Dani y Fuentes.");
  assert.equal(goalsLine([g("Javi"), g("Dani"), g("Dani"), g("Iván")]), "Goles de Dani (2), Javi e Iván.");
  assert.equal(goalsLine([g("Dani")]), "Gol de Dani.");
  assert.equal(goalsLine([g("Dani"), g(null, true)]), "Goles de Dani, y otro en propia puerta.");
  assert.equal(goalsLine([]), "");
  assert.equal(scoreOf({ is_home: false, goals_for: 2, goals_against: 0 }), "0-2");
});

test("5.45.0 · las frases de un jugador: solo las suyas, sin repetir y sin el titular de su entrevista", () => {
  const items = [
    { id: "a", title: "Crónica", body: "> La vi dentro — Dani\n\n> Yo corría — Javi\n\n> Otra cosa — Dani, dorsal 4", published_at: "2026-12-22T10:00:00Z", match: { round: "Jornada 7" } },
    { id: "b", title: "Más", body: "> La vi dentro. — Dani, dorsal 10\n\n> En el barrio se aprende — Dani\n\n> Sin nombre", published_at: "2026-12-10T10:00:00Z", match: null },
  ];
  const said = quotesBy(items, "Dani", [10, 9], () => "Crónica");
  assert.deepEqual(said.map((q) => q.text), ["La vi dentro", "La vi dentro.", "En el barrio se aprende"]);
  const shown = pickSaid(said, ["«En el barrio se aprende a regatear charcos»"]);
  assert.deepEqual(shown.map((q) => [q.text, q.round, q.href]), [["La vi dentro", "Jornada 7", "/la-voz/a"]]);
});
