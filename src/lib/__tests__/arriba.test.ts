import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// 5.42.1 · En el iPad instalado hay una franja negra fija arriba (--arriba): lo que se queda pegado al bajar tiene que
// dejarle sitio. Con un «top-6» a secas quedaba medio tapado (columnas de 5.38.0 sobre la franja de 5.36.2).
const root = join(import.meta.dirname, "../..");
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));

test("lo que se queda pegado arriba cuenta con la barra del sistema (--arriba)", () => {
  const bad = files.flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/"[^"\n]*"|`[^`]*`/g)]
    .map((m) => m[0])
    .filter((c) => /(^|[\s"`:])(sticky|fixed)(?=[\s"`])/.test(c) && /(^|[\s"`:])top-(\d*[1-9]|\[(?!calc\(var\(--arriba\)|var\(--arriba\)))/.test(c))
    .map((c) => `${f}: ${c.slice(0, 120)}`));
  assert.deepEqual(bad, []);
});
