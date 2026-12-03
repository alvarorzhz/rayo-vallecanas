// 4.46.6 · Lógica del comparador de esquemas (scripts/comparar-bd.mjs). Sin dependencias: se prueba en
// src/lib/__tests__/schema-compare.test.ts.

/** Piezas que pueden diferir sin que sea un problema. */
export const EXPECTED = [
  // El cajón de copias lo crea la primera copia de los lunes, no una migración
  (kind, name) => kind === "cajon" && name === "backups",
  // Las primeras migraciones de producción se apuntaron con otro nombre (ver la migración 000320)
  (kind) => kind === "migracion-antigua",
];

/** Convierte las filas { kind, name, hash } en un mapa «tipo|nombre» → huella. */
export function toMap(rows) {
  const map = new Map();
  for (const r of rows) map.set(`${r.kind}|${r.name}`, r.hash ?? "");
  return map;
}

/** Lee el formato de texto «tipo|nombre|huella» (una pieza por línea). */
export function parseLines(text) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [kind, ...rest] = l.split("|");
    const hash = rest.length > 1 ? rest.pop() : "";
    return { kind, name: rest.join("|"), hash };
  });
}

/**
 * Compara la huella del repositorio (Supabase local con todas las migraciones) con la de producción.
 * `files` son los nombres de supabase/migrations sin «.sql».
 */
export function compareSchemas(repoRows, prodRows, files = []) {
  const repo = toMap(repoRows), prod = toMap(prodRows);
  const ok = (key) => { const [kind, ...n] = key.split("|"); return EXPECTED.some((f) => f(kind, n.join("|"))); };
  const onlyRepo = [], onlyProd = [], changed = [];
  for (const [k, h] of repo) {
    if (k.startsWith("migracion|")) continue;
    if (!prod.has(k)) { if (!ok(k)) onlyRepo.push(k); }
    else if (prod.get(k) !== h && !ok(k)) changed.push(k);
  }
  for (const k of prod.keys()) if (!repo.has(k) && !k.startsWith("migracion|") && !ok(k)) onlyProd.push(k);
  const registered = new Set([...prod.keys()].filter((k) => k.startsWith("migracion|")).map((k) => k.slice("migracion|".length)));
  const notRegistered = files.filter((f) => !registered.has(f));
  return { onlyRepo: onlyRepo.sort(), onlyProd: onlyProd.sort(), changed: changed.sort(), notRegistered, same: !onlyRepo.length && !onlyProd.length && !changed.length && !notRegistered.length };
}

/** SQL para apuntar migraciones como ejecutadas (se pega al final del SQL que se ejecuta en el SQL Editor). */
export function registerSql(files) {
  if (!files.length) return "";
  const values = files.map((f) => {
    const m = /^(\d{14})_(.+)$/.exec(f);
    if (!m) throw new Error(`Nombre de migración raro: ${f}`);
    return `  ('${m[1]}', '${m[2].replace(/'/g, "''")}')`;
  });
  return `insert into supabase_migrations.schema_migrations (version, name) values\n${values.join(",\n")}\non conflict (version) do nothing;\n`;
}
