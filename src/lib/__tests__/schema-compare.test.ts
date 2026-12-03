import { test } from "node:test";
import assert from "node:assert/strict";
import { compareSchemas, parseLines, registerSql } from "../../../scripts/schema-compare.mjs";

const repo = [
  { kind: "funcion", name: "has_perm()", hash: "a" },
  { kind: "politica", name: "public.x.sel", hash: "b" },
  { kind: "cajon", name: "avatars", hash: "c" },
  { kind: "migracion", name: "20261104000001_core", hash: "" },
];

test("iguales: no hay nada que avisar", () => {
  const prod = [...repo, { kind: "cajon", name: "backups", hash: "z" }, { kind: "migracion-antigua", name: "20261104000001_core", hash: "" }];
  assert.equal(compareSchemas(repo, prod, ["20261104000001_core"]).same, true);
});

test("encuentra lo cambiado, lo que falta y lo que sobra", () => {
  const prod = [
    { kind: "funcion", name: "has_perm()", hash: "OTRA" },
    { kind: "cajon", name: "avatars", hash: "c" },
    { kind: "funcion", name: "vieja()", hash: "v" },
  ];
  const r = compareSchemas(repo, prod, ["20261104000001_core"]);
  assert.deepEqual(r.changed, ["funcion|has_perm()"]);
  assert.deepEqual(r.onlyRepo, ["politica|public.x.sel"]);
  assert.deepEqual(r.onlyProd, ["funcion|vieja()"]);
  assert.deepEqual(r.notRegistered, ["20261104000001_core"]);
  assert.equal(r.same, false);
});

test("lee el formato de texto y escribe el SQL para apuntar migraciones", () => {
  assert.deepEqual(parseLines("funcion|f(a text)|abc\nmigracion|20261104000001_core|\n"), [
    { kind: "funcion", name: "f(a text)", hash: "abc" },
    { kind: "migracion", name: "20261104000001_core", hash: "" },
  ]);
  const sql = registerSql(["20261104000001_core", "20261203000320_schema_fingerprint"]);
  assert.match(sql, /\('20261104000001', 'core'\),\n {2}\('20261203000320', 'schema_fingerprint'\)\non conflict \(version\) do nothing;/);
  assert.equal(registerSql([]), "");
});
