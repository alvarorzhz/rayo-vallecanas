/**
 * 5.47.3 · La copia de seguridad lee las tablas de 1000 en 1000 ordenadas por su clave (backupOrder). Si la clave
 * de una tabla no es «id» y falta en BACKUP_KEYS, la copia del lunes fallaría entera: se ve aquí antes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { admin } from "./helpers.ts";
import { BACKUP_TABLES, backupOrder } from "../../src/lib/sistema/backup-tables.ts";

test("todas las tablas de la copia se pueden leer ordenadas, y su orden no deja empates", async () => {
  const bad: string[] = [];
  await Promise.all(BACKUP_TABLES.map(async ([table]) => {
    const keys = backupOrder(table);
    let q = admin.from(table).select("*").range(0, 999);
    for (const k of keys) q = q.order(k);
    const { data, error } = await q;
    if (error) { bad.push(`${table}: ${error.message}`); return; }
    const seen = new Set((data as Record<string, unknown>[]).map((r) => keys.map((k) => String(r[k])).join("|")));
    if (seen.size !== data!.length) bad.push(`${table}: hay filas con la misma clave (${keys.join(", ")})`);
  }));
  assert.deepEqual(bad, []);
});
