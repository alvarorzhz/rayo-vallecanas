import { test } from "node:test";
import assert from "node:assert/strict";
import { isBot, webPage, webSource, webStats, type WebRow } from "../auditoria/web-visits.ts";

test("solo cuentan las páginas de la web del club", () => {
  const cases: Record<string, string | null> = {
    "/club": "club", "/club/partidos": "partidos", "/club/clasificacion": "clasificacion", "/club/juega": "juega", "/noticias": "la_voz",
    "/noticias/gana-el-rayo-1a2b": "gana-el-rayo-1a2b",
    "/club/otra": null, "/noticias/Con%20Espacios": null, "/noticias/a/b": null, "/login": null, "/": "club", "/rifa/x": null,
  };
  for (const [path, page] of Object.entries(cases)) assert.equal(webPage(path), page, path);
});

test("de dónde llega cada visita, sin guardar la dirección entera", () => {
  const host = "rayo-vallecanas.vercel.app";
  const from = (r: string, ua = "") => webSource(r, host, ua);
  assert.equal(from("https://www.google.com/"), "google");
  assert.equal(from("https://www.google.es/search?q=rayo"), "google");
  assert.equal(from("https://www.google.co.uk/"), "google");
  assert.equal(from("android-app://com.google.android.googlequicksearchbox/"), "google");
  assert.equal(from("https://l.instagram.com/?u=x"), "instagram");
  assert.equal(from("https://t.co/abc"), "x");
  assert.equal(from("https://www.futormes.com/mod/x.aspx?persona=1"), "futormes.com");
  assert.equal(from("https://notgoogle.com.evil.io/"), "notgoogle.com.evil.io");
  assert.equal(from(`https://${host}/club`), "interno");
  assert.equal(from(""), "directo");
  assert.equal(from("", "Mozilla/5.0 (iPhone) Instagram 300.0"), "instagram");
});

test("los robots no son gente", () => {
  for (const ua of ["", "Mozilla/5.0 (compatible; Googlebot/2.1)", "facebookexternalhit/1.1", "WhatsApp/2.23", "HeadlessChrome/120"]) assert.ok(isBot(ua), ua);
  for (const ua of ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36", "Mozilla/5.0 (iPhone) Instagram 300.0 (iPhone15,2)"]) assert.ok(!isBot(ua), ua);
});

test("las cuentas de la pantalla", () => {
  const r = (day: string, page: string, source: string, views: number, visits: number, people: number, device = "movil"): WebRow => ({ day, page, source, device, views, visits, people });
  const s = webStats([
    r("2026-12-23", "club", "google", 3, 3, 2), r("2026-12-24", "club", "directo", 1, 1, 1, "ordenador"),
    r("2026-12-24", "partidos", "interno", 5, 0, 0), r("2026-11-01", "club", "google", 9, 9, 9),
  ], "2026-12-24", 7, "2026-12-23");
  assert.deepEqual([s.visits, s.people, s.views, s.counted], [4, 3, 9, 2]);
  assert.equal(s.days.length, 7);
  assert.deepEqual(s.days.at(-1), { day: "2026-12-24", visits: 1, people: 1, views: 6 });
  assert.deepEqual(s.pages.map((p) => p.key), ["partidos", "club"]);
  assert.deepEqual(s.sources, [{ key: "google", visits: 3 }, { key: "directo", visits: 1 }], "pasear por dentro no es una procedencia");
  assert.equal(webStats([], "2026-12-24", 30, null).counted, 0);
});
