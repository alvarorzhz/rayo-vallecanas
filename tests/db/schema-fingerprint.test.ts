/**
 * 4.46.6 · Huella de la base de datos (schema_fingerprint) para comparar producción con el repositorio.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { admin, as, ok, rejects } from "./helpers.ts";

type Row = { kind: string; name: string; hash: string };

describe("huella de la base de datos", () => {
  test("solo la lee la clave de servicio", async () => {
    const [sup, dani] = await Promise.all([as("superadmin"), as("dani")]);
    await rejects(dani.db.rpc("schema_fingerprint"), /permission denied/);
    await rejects(sup.db.rpc("schema_fingerprint"), /permission denied/);
  });

  test("trae todas las piezas, siempre igual, y todas las migraciones del repositorio apuntadas", async () => {
    const a = ok(await admin.rpc("schema_fingerprint")) as Row[];
    const b = ok(await admin.rpc("schema_fingerprint")) as Row[];
    const key = (r: Row) => `${r.kind}|${r.name}|${r.hash}`;
    assert.deepEqual(a.map(key).sort(), b.map(key).sort(), "la huella no cambia si no cambia nada");

    const kinds = new Set(a.map((r) => r.kind));
    for (const k of ["funcion", "politica", "columna", "disparador", "indice", "tipo", "tabla", "cajon", "migracion"]) assert.ok(kinds.has(k), `falta ${k}`);
    assert.ok(a.some((r) => r.kind === "funcion" && r.name === "has_perm(p_module app_module, p_action app_action)"));

    const files = readdirSync(new URL("../../supabase/migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4));
    const registered = new Set(a.filter((r) => r.kind === "migracion").map((r) => r.name));
    assert.deepEqual(files.filter((f) => !registered.has(f)), []);
  });
});
