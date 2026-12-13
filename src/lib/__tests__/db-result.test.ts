import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { dbMessage, logDbError, must } from "../comun/db-result.ts";

test("must devuelve el resultado si no hay error", () => {
  const res = { data: [1, 2], error: null };
  assert.equal(must(res), res);
});

test("must lanza con un mensaje legible si hay error", () => {
  assert.throws(() => must({ data: null, error: { message: "permiso denegado" } }, "No se ha podido anular"), {
    message: "No se ha podido anular: permiso denegado",
  });
  assert.throws(() => must({ data: null, error: new Error("se cortó") }), { message: "se cortó" });
});

test("logDbError avisa en el registro sin lanzar", () => {
  const seen: unknown[][] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => void seen.push(a);
  try {
    assert.equal(logDbError({ error: null }, "algo"), false);
    assert.equal(logDbError({ error: { message: "fallo" } }, "registro de uso"), true);
  } finally {
    console.error = orig;
  }
  assert.deepEqual(seen, [["[bd] registro de uso:", "fallo"]]);
  assert.equal(dbMessage("texto"), "texto");
});

// ---------------------------------------------------------------------------------------------------------
// Vigía: nadie vuelve a escribir en la base de datos tirando el resultado (`await supabase.from(…).update(…);`
// suelto). Hay que quedarse con { error } o pasarlo por must()/logDbError() de src/lib/comun/db-result.ts.
// ---------------------------------------------------------------------------------------------------------
const SRC = join(import.meta.dirname, "..", "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "__tests__" ? [] : files(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

/** Escrituras cuyo resultado nadie mira: un `await cliente.from(…)/rpc(…)` que empieza la sentencia. */
export function discardedWrites(code: string): string[] {
  const found: string[] = [];
  const start = /(^|[;{}]|\)|\belse)\s*await\s+(supabase|admin|db|sb|client)\s*\.\s*(from|rpc)\s*\(/gm;
  for (const m of code.matchAll(start)) {
    const from = m.index! + m[0].indexOf("await");
    const end = code.indexOf(";", from);
    const stmt = code.slice(from, end < 0 ? undefined : end + 1);
    if (m[3] === "rpc" || /\.\s*(insert|update|delete|upsert)\s*\(/.test(stmt)) {
      found.push(stmt.split("\n")[0].trim());
    }
  }
  return found;
}

test("el vigía reconoce lo que tira el resultado y deja pasar lo que lo mira", () => {
  assert.equal(discardedWrites(`  await supabase.from("x").update({ a: 1 }).eq("id", 1);`).length, 1);
  assert.equal(discardedWrites(`if (gone) await admin.from("x").delete().eq("id", 1);`).length, 1);
  assert.equal(discardedWrites(`  await supabase.rpc("algo", {\n    p: 1,\n  });`).length, 1);
  assert.equal(discardedWrites(`  const { error } = await supabase.from("x").update({ a: 1 });`).length, 0);
  assert.equal(discardedWrites(`  must(await supabase.rpc("algo"), "no");`).length, 0);
  assert.equal(discardedWrites(`  logDbError(await admin.from("x").insert({}), "x");`).length, 0);
  assert.equal(discardedWrites(`  return await supabase.rpc("algo");`).length, 0);
  assert.equal(discardedWrites(`  await supabase.from("x").select("id");`).length, 0);
});

test("ninguna escritura en la base de datos tira el resultado", () => {
  const bad = files(SRC).flatMap((f) => discardedWrites(readFileSync(f, "utf8")).map((s) => `${relative(SRC, f)}: ${s}`));
  assert.deepEqual(bad, [], `Estas escrituras no miran si fallaron; usa must() o logDbError() de src/lib/comun/db-result.ts:\n${bad.join("\n")}`);
});
