import { test } from "node:test";
import assert from "node:assert/strict";
import { driftedKeys, planUndo, sameValue } from "../auditoria/audit-undo.ts";
import { CRON_JOBS, cronDetail, cronHealth, cronOk } from "../sistema/cron-jobs.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const base = { record_id: "r1", old_data: null, new_data: null, changed: null };

test("4.39.0 · deshacer una modificación: vuelven los valores de antes de los campos que cambiaron", () => {
  const p = planUndo({ ...base, action: "UPDATE", table_name: "players", changed: ["nickname"], old_data: { nickname: "Rami", first_name: "Ramón" }, new_data: { nickname: "Ramiro", first_name: "Ramón" } });
  assert.deepEqual(p, { ok: true, op: "update", set: { nickname: "Rami" }, expect: { nickname: "Ramiro" } });
  // Un campo que estaba vacío vuelve a vacío
  const q = planUndo({ ...base, action: "UPDATE", table_name: "matches", changed: ["notes"], old_data: {}, new_data: { notes: "x" } });
  assert.deepEqual(q.ok && q.op === "update" && q.set, { notes: null });
});

test("4.39.0 · no se deshace lo que no se guardó entero ni lo de la rifa o las sesiones", () => {
  assert.equal(planUndo({ ...base, action: "UPDATE", table_name: "player_private", changed: ["phone"], old_data: { phone: "(dato privado)" }, new_data: { phone: "(dato privado)" } }).ok, false);
  assert.equal(planUndo({ ...base, action: "UPDATE", table_name: "news_articles", changed: ["body"], old_data: { body: "Hola… (900 caracteres)" }, new_data: { body: "x" } }).ok, false);
  assert.equal(planUndo({ ...base, action: "DELETE", table_name: "lottery_sales", old_data: { id: "r1" } }).ok, false);
  assert.equal(planUndo({ ...base, action: "CANCEL_SALE", table_name: "lottery_sales" }).ok, false);
  assert.equal(planUndo({ ...base, action: "DELETE", table_name: "profiles", old_data: { id: "r1" } }).ok, false);
  assert.equal(planUndo({ ...base, record_id: null, action: "UPDATE", table_name: "players", changed: ["nickname"], old_data: { nickname: "a" }, new_data: { nickname: "b" } }).ok, false);
});

test("4.39.0 · un borrado se recupera; un alta solo se deshace en registros sueltos", () => {
  assert.deepEqual(planUndo({ ...base, action: "DELETE", table_name: "finance_movements", old_data: { id: "r1", concept: "Balones", amount_cents: 3000 } }),
    { ok: true, op: "restore", row: { id: "r1", concept: "Balones", amount_cents: 3000 } });
  assert.deepEqual(planUndo({ ...base, action: "INSERT", table_name: "match_goals", new_data: { id: "r1" } }), { ok: true, op: "remove" });
  // Un partido nuevo arrastraría convocatoria, acta, votación…: desde su pantalla
  assert.equal(planUndo({ ...base, action: "INSERT", table_name: "matches", new_data: { id: "r1" } }).ok, false);
});

test("4.39.0 · si alguien lo cambió después, no se pisa", () => {
  assert.deepEqual(driftedKeys({ nickname: "Ramiro", n: 3 }, { nickname: "Ramiro", n: 3 }), []);
  assert.deepEqual(driftedKeys({ nickname: "Otro" }, { nickname: "Ramiro" }), ["nickname"]);
  // La misma hora escrita de dos formas
  assert.equal(sameValue("2026-11-29T22:00:00+00:00", "2026-11-29T22:00:00.000Z"), true);
  assert.equal(sameValue(null, undefined), true);
  assert.equal(sameValue(["a"], ["a"]), true);
});

test("4.39.0 · salud de las tareas: bien, falló, atrasada o sin datos", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const daily = { maxGapHours: 26 };
  assert.equal(cronHealth(daily, null, now), "nunca");
  assert.equal(cronHealth(daily, { started_at: "2026-11-30T00:15:00Z", ok: false }, now), "fallo");
  assert.equal(cronHealth(daily, { started_at: "2026-11-30T00:15:00Z", ok: true }, now), "ok");
  assert.equal(cronHealth(daily, { started_at: "2026-11-28T00:15:00Z", ok: true }, now), "atrasada");
  assert.equal(cronOk(200, { ok: true, closed: 1 }), true);
  assert.equal(cronOk(200, { status: "error", error: "x" }), false);
  assert.equal(cronOk(500, null), false);
  assert.equal(cronOk(200, { status: "nada-que-mirar" }), true);
  assert.equal(cronDetail({ ok: true, pending: 2, closed: 1, now: "x" }), "por cerrar: 2 · cerradas: 1");
  assert.equal(cronDetail({ greetings: [1, 2] }), "felicitaciones: 2");
  assert.equal(cronDetail({ status: "nada-que-mirar", raro: 3 }), "estado: nada que mirar · raro: 3");
});

test("4.39.0 · el panel conoce todas las tareas de vercel.json y cada una apunta sus vueltas", () => {
  const root = join(import.meta.dirname, "../../..");
  const crons = (JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).crons as { path: string }[]).map((c) => c.path.split("?")[0].split("/").pop()!);
  const keys = CRON_JOBS.map((j) => j.key);
  assert.deepEqual([...new Set(crons)].sort(), [...keys].sort());
  for (const k of keys) {
    const src = readFileSync(join(root, `src/app/api/cron/${k}/route.ts`), "utf8");
    assert.match(src, new RegExp(`export const GET = cronRoute\\("${k}", run\\)`), `${k} no apunta sus vueltas`);
  }
});
