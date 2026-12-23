import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INDEXNOW_KEY, indexNowBody } from "../noticias/indexnow.ts";
import { matchLd, type ClubMatch } from "../partidos/club-web.ts";

test("a los buscadores solo se les mandan páginas públicas, sin repetir", () => {
  const b = indexNowBody(["/noticias/una-noticia", "/club", "/club", "/club/partidos", "/club/otra", "/la-voz/123", "/finanzas", "/noticias/../admin"], "https://ejemplo.test");
  assert.deepEqual(b.urlList, ["https://ejemplo.test/noticias/una-noticia", "https://ejemplo.test/club", "https://ejemplo.test/club/partidos"]);
  assert.equal(b.host, "ejemplo.test");
});

test("el archivo de la clave está en public, dice la clave y no pasa por el login", () => {
  const root = new URL("../../../", import.meta.url);
  assert.equal(readFileSync(new URL(`public/${INDEXNOW_KEY}.txt`, root), "utf8"), INDEXNOW_KEY);
  assert.ok(readFileSync(new URL("src/proxy.ts", root), "utf8").includes(`${INDEXNOW_KEY}.txt`));
});

test("el próximo partido para Google: hora de Madrid, y solo el día si no hay hora", () => {
  const m: ClubMatch = { match_date: "2027-01-10", kickoff: "18:30:00", is_home: false, competition: "league", round: null, venue: "Campo X", maps_url: null, status: "scheduled", goals_for: null, goals_against: null, rival: { name: "Rival", short_name: null, crest_url: null, color: null } };
  const ld = matchLd(m)!;
  assert.equal(ld.startDate, "2027-01-10T17:30:00.000Z");
  assert.equal(ld.homeTeam.name, "Rival");
  assert.equal(ld.awayTeam.name, "Rayo Vallecañas");
  assert.equal(matchLd({ ...m, kickoff: null })!.startDate, "2027-01-10");
  assert.equal(ld.location.name, "Campo X");
  assert.deepEqual(ld.performer.map((t) => t.name), ["Rival", "Rayo Vallecañas"]);
  assert.equal(ld.organizer?.name, "Fut Tormes");
  assert.equal("organizer" in matchLd({ ...m, competition: "friendly" })!, false);
  // Sin campo no se manda: Google lo da por erróneo (aviso de Search Console, 5.21.1)
  assert.equal(matchLd({ ...m, venue: null }), null);
});
