import { test } from "node:test";
import assert from "node:assert/strict";
import { SKY_PREVIEW, skyScene } from "../partidos/match-sky.ts";
import { forecastKinds, pickPlayed, playedAsWeather, playedKinds, playedSky, previaWeatherLine, weatherHeadline, weatherLine, weatherStats, type PlayedWeather } from "../partidos/weather-history.ts";
import type { OpenMeteo } from "../partidos/weather.ts";

const fc = { hour: null, temp: 12, min: null, max: null, rain: 0, wind: 5, code: 1, night: false };

test("el cielo de la portada sale de la previsión", () => {
  assert.deepEqual(skyScene(fc), { kind: "clear", night: false, heavy: false, frost: false, windy: false, hot: false });
  assert.equal(skyScene({ ...fc, code: 61, rain: 60 }).kind, "rain");
  assert.equal(skyScene({ ...fc, code: 61, rain: 10 }).kind, "cloud", "lluvia poco probable: nublado, como dice el texto");
  assert.equal(skyScene({ ...fc, code: 3, rain: 70 }).kind, "rain");
  assert.equal(skyScene({ ...fc, code: 95, rain: 80 }).heavy, true);
  assert.equal(skyScene({ ...fc, code: 45, temp: 0 }).frost, true);
  assert.equal(skyScene({ ...fc, code: 45 }).kind, "fog");
  assert.equal(skyScene({ ...fc, code: 73, temp: 0 }).frost, false, "con nieve ya está blanco");
  assert.equal(skyScene({ ...fc, wind: 34 }).windy, true);
  assert.equal(skyScene({ ...fc, wind: null }).windy, false);
});

test("los cielos de muestra enseñan lo que dicen", () => {
  const k = (x: string) => skyScene(SKY_PREVIEW[x]).kind;
  assert.deepEqual(["sol", "nublado", "lluvia", "tormenta", "nieve", "niebla"].map(k), ["clear", "cloud", "rain", "storm", "snow", "fog"]);
  assert.ok(skyScene(SKY_PREVIEW.helada).frost && skyScene(SKY_PREVIEW.viento).windy && skyScene(SKY_PREVIEW.noche).night);
});

const past: OpenMeteo = {
  hourly: {
    time: ["2026-12-13T18:00", "2026-12-13T19:00", "2026-12-13T20:00", "2026-12-13T21:00"],
    temperature_2m: [6.4, 5.2, 4.8, 4], precipitation: [9, 1.2, 0.4, 7], weather_code: [3, 61, 61, 3], wind_speed_10m: [10, 12.4, 9, 9], is_day: [0, 0, 0, 0],
  },
};

test("el tiempo jugado: la hora más cercana al pitido y el agua de las dos horas del partido", () => {
  assert.deepEqual(pickPlayed(past, "2026-12-13", "18:30:00"), { match_at: "2026-12-13T18:30", temp: 5, rain_mm: 1.6, wind: 12, code: 61, night: true });
  assert.equal(pickPlayed(past, "2026-12-13", "18:15:00")?.temp, 6);
  assert.equal(pickPlayed(past, "2026-12-13", "20:30:00"), null, "faltan horas: se pide otro día");
  assert.equal(pickPlayed(past, "2026-12-14", "18:30:00"), null);
});

const w = (match_id: string, o: Partial<PlayedWeather> = {}): PlayedWeather => ({ match_id, match_at: "", temp: 12, rain_mm: 0, wind: 5, code: 1, night: false, ...o });

test("cada partido, en sus grupos", () => {
  assert.deepEqual(playedKinds(w("a", { rain_mm: 2, code: 3, temp: 3 })), ["lluvia", "frio"]);
  assert.deepEqual(playedKinds(w("a", { rain_mm: 0.1, code: 61 })), ["nublado"], "cuatro gotas no son lluvia");
  assert.deepEqual(playedKinds(w("a", { code: 45, temp: 1 })), ["niebla", "frio"]);
  assert.deepEqual(playedKinds(w("a", { code: 73, rain_mm: 1, temp: 0 })), ["nieve", "frio"]);
  assert.deepEqual(forecastKinds({ ...fc, code: 61, rain: 10 }), ["nublado"]);
  assert.deepEqual(forecastKinds({ ...fc, code: 61, rain: 80, wind: 40 }), ["lluvia", "viento"]);
  assert.equal(playedSky(w("a", { rain_mm: 2, code: 3 })).text, "Lluvia");
  assert.equal(playedSky(w("a", { code: 61 })).text, "Nublado");
  assert.equal(playedSky(w("a", { night: true })).icon, "🌙");
});

test("el cielo del post partido es el que hizo", () => {
  assert.equal(skyScene(playedAsWeather(w("a", { rain_mm: 3, code: 3 }))).kind, "rain");
  assert.equal(skyScene(playedAsWeather(w("a", { rain_mm: 0.1, code: 61 }))).kind, "cloud");
  assert.equal(skyScene(playedAsWeather(w("a", { code: 45 }))).kind, "fog");
});

const g = (id: string, gf: number, ga: number) => ({ id, status: "played" as const, goals_for: gf, goals_against: ga });

test("«con lluvia no hemos perdido nunca»", () => {
  const games = [g("1", 3, 1), g("2", 2, 2), g("3", 4, 0), g("4", 0, 2), g("5", 0, 1), g("6", 1, 0)];
  const rain = { rain_mm: 3, code: 61 };
  const stats = weatherStats(games, [w("1", rain), w("2", rain), w("3", rain), w("4"), w("5"), w("6", { code: 45 })]);
  assert.deepEqual(stats.map((s) => [s.kind, s.r.played]), [["lluvia", 3], ["despejado", 2], ["niebla", 1]]);
  assert.equal(weatherLine(stats[0]), "Con lluvia no hemos perdido nunca: 2 ganados y 1 empatado");
  assert.equal(weatherLine(stats[1]), "Con el cielo despejado aún no hemos puntuado: 2 derrotas");
  assert.equal(weatherLine(stats[2]), null, "con un partido no se saca ninguna conclusión");
  assert.match(weatherHeadline(stats)!, /^Con lluvia/);
  assert.equal(previaWeatherLine({ ...fc, code: 61, rain: 80 }, stats), "Con lluvia no hemos perdido nunca: 2 ganados y 1 empatado");
  assert.equal(previaWeatherLine({ ...fc, code: 45 }, stats), null);
  assert.equal(weatherHeadline([]), null);
});

test("frases con victorias, empates y derrotas", () => {
  const r = (W: number, D: number, L: number) => ({ played: W + D + L, W, D, L, gf: 0, ga: 0, cleanSheets: 0, points: W * 3 + D });
  assert.equal(weatherLine({ kind: "frio", r: r(2, 0, 0) }), "Con frío lo hemos ganado todo: 2 de 2");
  assert.equal(weatherLine({ kind: "frio", r: r(2, 1, 1) }), "Con frío llevamos 2 ganados, 1 empatado y 1 perdido");
  assert.equal(weatherLine({ kind: "viento", r: r(0, 1, 2) }), "Con viento aún no hemos ganado: 1 empatado y 2 perdidos");
});
