#!/usr/bin/env node
// =====================================================================
// 4.46.6 · ¿Tiene producción exactamente lo que dice el repositorio?
//
// Compara la huella de la base de datos (public.schema_fingerprint(): funciones, políticas, columnas,
// disparadores, índices, tipos, tablas, cajones y migraciones apuntadas) del Supabase LOCAL, que tiene
// todas las migraciones del repositorio, con la de PRODUCCIÓN. Solo lee: no cambia nada en ningún sitio.
//
//   npx supabase start                      # el local, con las migraciones del repositorio
//   PROD_SUPABASE_URL=https://xxxx.supabase.co PROD_SERVICE_ROLE_KEY=eyJ... node scripts/comparar-bd.mjs
//
// En vez de conectarse a producción, también lee la huella de un archivo (una pieza por línea,
// «tipo|nombre|huella», la salida de `select kind||'|'||name||'|'||hash from schema_fingerprint()`):
//   node scripts/comparar-bd.mjs --prod huella-produccion.txt
//
// Sale con código 1 si hay diferencias. Si solo faltan migraciones por apuntar, escribe el SQL para apuntarlas.
// Más en docs/cambios-base-de-datos.md.
// =====================================================================
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { compareSchemas, parseLines, registerSql } from "./schema-compare.mjs";

const die = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(2); };
const args = process.argv.slice(2);
const prodFile = args.includes("--prod") ? args[args.indexOf("--prod") + 1] : null;

function localEnv() {
  const env = {};
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* sin .env.local: valen las variables de entorno */ }
  return { url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? "", key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY ?? "" };
}

async function fingerprint(url, key, where) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("schema_fingerprint");
  if (error) die(`No se ha podido leer la huella de ${where}: ${error.message}. ¿Se ha ejecutado la migración 20261203000320_schema_fingerprint.sql?`);
  return data;
}

const local = localEnv();
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(local.url) || !local.key) {
  die("El repositorio se lee del Supabase LOCAL: arranca `npx supabase start` y pon sus claves en .env.local.");
}
const repoRows = await fingerprint(local.url, local.key, "el Supabase local");

let prodRows;
if (prodFile) prodRows = parseLines(readFileSync(prodFile, "utf8"));
else {
  const url = (process.env.PROD_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.PROD_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) die("Faltan PROD_SUPABASE_URL y PROD_SERVICE_ROLE_KEY (o --prod <archivo>).");
  prodRows = await fingerprint(url, key, "producción");
}

const files = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4)).sort();
const r = compareSchemas(repoRows, prodRows, files);

const list = (title, items) => { if (items.length) console.log(`\n${title} (${items.length}):\n${items.map((i) => `  · ${i}`).join("\n")}`); };
list("Distinto en producción que en el repositorio", r.changed);
list("Solo en el repositorio (falta en producción)", r.onlyRepo);
list("Solo en producción (no está en ninguna migración)", r.onlyProd);
list("Migraciones sin apuntar en producción", r.notRegistered);
if (r.notRegistered.length && !r.changed.length && !r.onlyRepo.length && !r.onlyProd.length) {
  console.log("\nEl esquema coincide: solo falta apuntarlas. SQL para el SQL Editor:\n");
  console.log(registerSql(r.notRegistered));
}
console.log(r.same ? "\n✔ Producción tiene exactamente lo que dice el repositorio.\n" : "");
process.exit(r.same ? 0 : 1);
