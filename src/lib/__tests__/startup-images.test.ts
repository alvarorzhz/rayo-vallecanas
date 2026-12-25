import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IPHONES, STARTUP_IMAGES, startupFile } from "../sistema/startup-images.ts";

test("cada iPhone tiene su imagen de arranque, con la medida exacta", () => {
  for (const [w, h, r] of IPHONES) {
    const png = readFileSync(new URL(`../../../public${startupFile(w, h, r)}`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w * r, h * r], startupFile(w, h, r));
  }
  assert.equal(new Set(STARTUP_IMAGES.map((i) => i.media)).size, IPHONES.length);
});
