import { test } from "node:test";
import assert from "node:assert/strict";
import { clubYears } from "../fiestas/anniversary.ts";

test("cuenta los años solo el mismo día y mes", () => {
  assert.equal(clubYears("2024-12-03", "2026-12-03"), 2);
  assert.equal(clubYears("2025-12-03", "2026-12-03"), 1);
  assert.equal(clubYears("2024-12-04", "2026-12-03"), null);
});

test("el primer año no hay aniversario y sin fecha tampoco", () => {
  assert.equal(clubYears("2026-12-03", "2026-12-03"), null);
  assert.equal(clubYears(null, "2026-12-03"), null);
  assert.equal(clubYears("", "2026-12-03"), null);
});

test("29 de febrero: el 28 en años no bisiestos", () => {
  assert.equal(clubYears("2024-02-29", "2027-02-28"), 3);
  assert.equal(clubYears("2024-02-29", "2028-02-28"), null);
  assert.equal(clubYears("2024-02-29", "2028-02-29"), 4);
});
