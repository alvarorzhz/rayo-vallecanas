import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_VERSION, CHANGELOG, releaseToAnnounce, visibleChanges, type Release } from "../sistema/changelog.ts";

const r = (version: string, quiet = false): Release => ({ version, date: "2026-01-01", title: version, changes: ["x"], quiet });

test("el registro de versiones está en orden y sin repetidos", () => {
  const num = (v: string) => v.split(".").map(Number).reduce((a, n) => a * 1000 + n, 0);
  for (const rel of CHANGELOG) {
    assert.match(rel.version, /^\d+\.\d+\.\d+$/);
    assert.match(rel.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(rel.title.trim() && rel.changes.length > 0, rel.version);
  }
  for (let i = 1; i < CHANGELOG.length; i++) {
    assert.ok(num(CHANGELOG[i - 1].version) > num(CHANGELOG[i].version), `${CHANGELOG[i - 1].version} debe ir después de ${CHANGELOG[i].version}`);
    assert.ok(CHANGELOG[i - 1].date >= CHANGELOG[i].date, `la fecha de ${CHANGELOG[i - 1].version} es anterior a la de ${CHANGELOG[i].version}`);
  }
  assert.equal(APP_VERSION, CHANGELOG[0].version);
});

test("sin huecos en los números de versión", () => {
  // Cada versión es la anterior + 1 en el parche, o la siguiente menor/mayor empezando en 0. Si un número se
  // reservó y salió con otro, va una entrada «Mantenimiento interno» con quiet: true (como la 3.9.0).
  const asc = [...CHANGELOG].reverse().map((r) => r.version.split(".").map(Number));
  for (let i = 1; i < asc.length; i++) {
    const [pa, pb, pc] = asc[i - 1], [a, b, c] = asc[i];
    const ok = (a === pa && b === pb && c === pc + 1) || (a === pa && b === pb + 1 && c === 0) || (a === pa + 1 && b === 0 && c === 0);
    assert.ok(ok, `hueco entre ${asc[i - 1].join(".")} y ${asc[i].join(".")}: añade las versiones que faltan`);
  }
});

test("quien está al día no ve ningún aviso", () => {
  assert.equal(releaseToAnnounce("3.0.0", [r("3.0.0"), r("2.0.0")]), null);
});

test("se anuncia la versión nueva", () => {
  assert.equal(releaseToAnnounce("2.0.0", [r("3.0.0"), r("2.0.0")])?.version, "3.0.0");
});

test("una versión silenciosa no tapa el aviso de la anterior que aún no se había visto", () => {
  const log = [r("3.2.0", true), r("3.1.0"), r("3.0.0")];
  assert.equal(releaseToAnnounce("3.0.0", log)?.version, "3.1.0");
  // Si ya vio la 3.1.0, la silenciosa no enseña nada
  assert.equal(releaseToAnnounce("3.1.0", log), null);
});

test("si faltan varias, se anuncia la más reciente", () => {
  assert.equal(releaseToAnnounce("1.0.0", [r("3.0.0"), r("2.0.0"), r("1.0.0")])?.version, "3.0.0");
});

test("sin versión guardada o con una desconocida se anuncia la última con novedades", () => {
  const log = [r("3.2.0", true), r("3.1.0"), r("3.0.0")];
  assert.equal(releaseToAnnounce(null, log)?.version, "3.1.0");
  assert.equal(releaseToAnnounce("0.0.1", log)?.version, "3.1.0");
  assert.equal(releaseToAnnounce(null, [r("1.0.0", true)]), null);
  assert.equal(releaseToAnnounce(null, []), null);
});

test("a un jugador no se le cuentan los cambios de gestión ni se le abre una versión solo de gestión", () => {
  const mixta: Release = { version: "3.1.0", date: "2026-01-01", title: "m", changes: ["para todos", { staff: "solo gestión" }] };
  const gestion: Release = { version: "3.2.0", date: "2026-01-01", title: "g", changes: [{ staff: "solo gestión" }] };
  assert.deepEqual(visibleChanges(mixta, false), ["para todos"]);
  assert.deepEqual(visibleChanges(mixta, true), ["para todos", "solo gestión"]);
  const log = [gestion, mixta, r("3.0.0")];
  assert.equal(releaseToAnnounce("3.0.0", log, true)?.version, "3.2.0");
  assert.equal(releaseToAnnounce("3.0.0", log, false)?.version, "3.1.0");
  assert.equal(releaseToAnnounce("3.1.0", log, false), null);
});

test("4.46.2 · el trozo que va al navegador anuncia lo mismo que el registro entero y pesa poco", async () => {
  const { announceWindow, pickRelease } = await import("../sistema/changelog-core.ts");
  for (const staff of [true, false]) {
    const win = announceWindow(CHANGELOG, staff);
    assert.ok(win.length >= 1 && win.length < 10, `ventana de ${win.length} versiones`);
    assert.equal(win[0].version, APP_VERSION);
    assert.ok(win.every((r) => r.changes.every((c) => typeof c === "string")), "solo textos que esa persona puede ver");
    for (const seen of [null, "0.0.1", ...CHANGELOG.map((r) => r.version)]) {
      assert.equal(pickRelease(seen, win, staff)?.version ?? null, releaseToAnnounce(seen, CHANGELOG, staff)?.version ?? null, `vio ${seen}`);
    }
  }
  // Con versiones de prueba: silenciosas arriba y una solo de gestión
  const mixta: Release = { version: "3.1.0", date: "2026-01-01", title: "m", changes: ["para todos", { staff: "solo gestión" }] };
  const gestion: Release = { version: "3.2.0", date: "2026-01-01", title: "g", changes: [{ staff: "solo gestión" }] };
  const log = [r("3.3.0", true), gestion, mixta, r("3.0.0")];
  for (const staff of [true, false]) for (const seen of [null, "3.3.0", "3.2.0", "3.1.0", "3.0.0", "1.0.0"]) {
    assert.equal(pickRelease(seen, announceWindow(log, staff), staff)?.version ?? null, releaseToAnnounce(seen, log, staff)?.version ?? null, `${staff} ${seen}`);
  }
  assert.deepEqual(announceWindow(log, false).at(-1)?.changes, ["para todos"]);
});

test("4.52.2 · se queda con la marca más reciente entre la del móvil y la de la cuenta", async () => {
  const { laterVersion, pickRelease } = await import("../sistema/changelog-core.ts");
  assert.equal(laterVersion("4.52.1", "4.52.2"), "4.52.2");
  assert.equal(laterVersion("4.52.10", "4.52.9"), "4.52.10");
  assert.equal(laterVersion("4.9.0", "4.10.0"), "4.10.0");
  assert.equal(laterVersion(null, "4.52.1"), "4.52.1");
  assert.equal(laterVersion("4.52.1", undefined), "4.52.1");
  assert.equal(laterVersion("basura", "4.0.0"), "4.0.0");
  assert.equal(laterVersion(null, null), null);
  // Vista en otro dispositivo (marca en la cuenta) y este móvil sin marca: no se vuelve a anunciar
  assert.equal(pickRelease(laterVersion(null, APP_VERSION), CHANGELOG), null);
});
