import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { LOAD_REPORT_SCRIPT, loadDetails, phoneSystem, phoneVersion, splitDetails, withDetails } from "../auditoria/load-report.ts";
import { groupErrors, STUCK_SCRIPT, type ErrorRow } from "../auditoria/error-log.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

test("los datos del atasco se cuentan en una línea", () => {
  const now = 1_800_000_000_000;
  assert.equal(
    loadDetails({ v: "5.47.1", at: now - 5000, away: 0, app: true, ping: 230, step: "archivos", files: 25, total: 28, first: 800, copy: true, end: "entro", endAt: 14 }, IPHONE, now),
    "la conexión respondía en 0,2 s · faltaban 3 de 28 archivos de la app · primera respuesta en 0,8 s · acabó entrando a los 14 s · abierta con la copia del móvil · móvil con la v5.47.1 · iPhone iOS 26 · app instalada",
  );
  assert.match(loadDetails({ v: "5.47.1", ping: -1, step: "datos", end: "sigue", endAt: 20, at: now - 240_000 }, "", now), /^la conexión no respondía · no llegaban los datos de la pantalla · a los 20 s seguía igual · el aviso llegó 240 s después · móvil con la v5\.47\.1$/);
});

test("5.47.2 · de una recarga por versión nueva dice si el servidor contestó", () => {
  const r = { v: "5.47.2", step: "recarga" };
  assert.match(loadDetails({ ...r, nav: "contestada", navMs: 1200, again: true }, "", 0), /recargando por versión nueva · el servidor contestó en 1,2 s, pero el móvil no cambió de página · se pidió otra vez/);
  assert.match(loadDetails({ ...r, nav: "esperando", again: false }, "", 0), /nueva · el servidor aún no había contestado · móvil/);
  assert.match(loadDetails({ ...r, nav: "sin-pedir" }, "", 0), /el móvil no llegó a pedir la página/);
});

test("lo que no cuadra no se guarda", () => {
  assert.equal(loadDetails({ v: "<b>", net: "x".repeat(50), ping: "1", step: "otro", end: "nada", endAt: Infinity, app: "si" }, "", 0), "el móvil aún tenía una versión anterior a la 5.47.1, que no manda más datos");
  assert.equal(phoneVersion({ v: "<b>" }), null);
  assert.equal(phoneSystem("Mozilla/5.0 (Linux; Android 15; K) Chrome/140"), "Android 15");
});

test("texto y datos caben en 400 letras y se vuelven a separar", () => {
  const m = withDetails("x".repeat(400), "d".repeat(350));
  assert.equal(m.length, 400);
  assert.equal(splitDetails(m).details, "d".repeat(300));
  assert.deepEqual(splitDetails("La app"), { text: "La app", details: null });
});

test("el mismo atasco con datos distintos se junta, también con los de antes", () => {
  const row = (user_id: string, message: string, last_at: string): ErrorRow => ({ user_id, message, last_at, sig: message, kind: "js", path: "/", digest: null, device: "movil", day: last_at.slice(0, 10), version: "5.47.1", hits: 1 });
  const rows = [row("a", withDetails("Lento", "uno"), "2026-12-29T10:00:00Z"), row("b", "Lento", "2026-12-27T10:00:00Z"), row("b", withDetails("Lento", "dos"), "2026-12-30T10:00:00Z")];
  for (const list of [rows, [...rows].reverse()]) {
    const g = groupErrors(list);
    assert.equal(g.length, 1);
    assert.equal(g[0].message, "Lento");
    assert.equal(g[0].hits, 3);
    assert.deepEqual(g[0].cases.map((c) => c.details), ["dos", "uno"]);
  }
});

/** El vigía en un navegador de mentira: reloj a mano y app a la vista o no. */
function watcher() {
  let now = 1_000_000;
  const timers: (() => void)[] = [];
  const calls: { away: number; t0: number }[] = [];
  const doc = {
    visibilityState: "visible", getElementById: () => null, body: { appendChild() {} },
    createElement: () => ({ setAttribute() {}, innerHTML: "" }),
  };
  class FakeDate extends Date { static now() { return now; } }
  const w: Record<string, unknown> = { __rvInforme: (o: { away: number; t0: number }) => calls.push(o) };
  vm.runInNewContext(STUCK_SCRIPT, { window: w, document: doc, location: { pathname: "/" }, navigator: { onLine: true }, Date: FakeDate, setInterval: (f: () => void) => timers.push(f), clearInterval: (i: number) => { timers[i - 1] = () => {}; } });
  return { doc, w, calls, pass: (ms: number, ticks = ms / 500) => { for (let i = 0; i < ticks; i++) { now += ms / ticks; timers.forEach((f) => f()); } } };
}

test("5.47.1 · el vigía salta a los 12 s a la vista, no por el rato que el móvil estuvo bloqueado", () => {
  const a = watcher();
  a.pass(11_500);
  assert.equal(a.calls.length, 0);
  a.pass(500);
  assert.equal(a.calls.length, 1);

  const b = watcher();
  b.pass(2000);
  b.pass(600_000, 1); // el iPhone congela la app: al volver, un solo tic
  assert.equal(b.calls.length, 0, "volver a la app no saca el aviso de golpe");
  b.doc.visibilityState = "hidden";
  b.pass(60_000);
  b.doc.visibilityState = "visible";
  assert.equal(b.calls.length, 0);
  b.pass(9500);
  assert.equal(b.calls.length, 1);
  assert.ok(b.calls[0].away >= 659_000);

  const c = watcher();
  c.pass(3000);
  c.w.__rvReady = true;
  c.pass(20_000);
  assert.equal(c.calls.length, 0);
});

test("el informe es JavaScript válido", () => assert.doesNotThrow(() => new vm.Script(LOAD_REPORT_SCRIPT)));
