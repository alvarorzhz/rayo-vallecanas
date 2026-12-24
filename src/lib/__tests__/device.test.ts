import { test } from "node:test";
import assert from "node:assert/strict";
import { isAppleTouch } from "../push/device.ts";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

test("5.28.0 · el iPad, que se presenta como un Mac, se reconoce por la pantalla táctil", () => {
  assert.equal(isAppleTouch(MAC, 5), true);
  assert.equal(isAppleTouch(MAC, 0), false, "un Mac de verdad");
});

test("el iPhone y los iPad antiguos se reconocen por su nombre; un Android táctil, no", () => {
  assert.equal(isAppleTouch("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15", 5), true);
  assert.equal(isAppleTouch("Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15"), true);
  assert.equal(isAppleTouch("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", 5), false);
});
