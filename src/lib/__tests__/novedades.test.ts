import { test } from "node:test";
import assert from "node:assert/strict";
import { groupOlderReleases } from "../novedades.ts";

const r = (version: string, date: string) => ({ version, date });

test("las versiones anteriores se agrupan por tandas de diez, la más nueva primero", () => {
  const g = groupOlderReleases([r("4.41.0", "2026-11-30"), r("4.39.2", "2026-11-30"), r("4.30.0", "2026-11-23"), r("4.9.1", "2026-11-12"), r("3.28.2", "2026-11-11")]);
  assert.deepEqual(g.map((x) => x.label), ["Versiones 4.40 a 4.49", "Versiones 4.30 a 4.39", "Versiones 4.0 a 4.9", "Versiones 3.20 a 3.29"]);
  assert.deepEqual(g[1].releases.map((x) => x.version), ["4.39.2", "4.30.0"]);
  assert.equal(g[1].dates, "23 nov – 30 nov");
  assert.equal(g[0].dates, "30 nov");
});
