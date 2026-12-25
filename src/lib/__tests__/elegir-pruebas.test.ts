import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PARTES, elegir, parteDe, partesDePruebas, soloRotulos } from "../../../scripts/elegir-pruebas.mjs";

// Una app en miniatura: La Voz tiene una pieza que también sale en Inicio, y todas las pantallas usan ui.tsx
const pantallas = ["(inicio)", "partidos", "plantilla", "loteria", "finanzas", "admin", "la-voz", "votaciones"];
const files = new Map<string, string>([
  ...pantallas.map((p): [string, string] => [`src/app/(app)/${p}/page.tsx`, `import { Card } from "@/components/ui";\nimport { euros } from "@/lib/comun/format";`]),
  ["src/app/(app)/(inicio)/page.tsx", 'import { Card } from "@/components/ui";\nimport { euros } from "@/lib/comun/format";\nimport { Story } from "@/components/news/story";'],
  ["src/app/(app)/la-voz/page.tsx", 'import { Card } from "@/components/ui";\nimport { euros } from "@/lib/comun/format";\nimport { Front } from "@/components/news/front";'],
  ["src/components/news/front.tsx", 'import { Story } from "./story";'],
  ["src/components/news/story.tsx", "export const Story = 1;"],
  ["src/components/ui.tsx", "export const Card = 1;"],
  ["src/lib/comun/format.ts", "export const euros = 1;"],
]);
const cambio = (file: string, before: string | null = "const a = 1;", after: string | null = "const a = 2;", lines: number[] = []) => ({ file, before, after, lines });
const que = (changes: ReturnType<typeof cambio>[], e2e = "") => {
  const { todo, partes, bd } = elegir(changes, files, e2e);
  return { todo, partes: todo ? "todas" : partes.join(","), bd };
};

test("tocar solo La Voz prueba solo La Voz; si la pieza sale en Inicio, también Inicio", () => {
  assert.deepEqual(que([cambio("src/components/news/front.tsx")]), { todo: false, partes: "voz", bd: false });
  assert.deepEqual(que([cambio("src/components/news/story.tsx")]), { todo: false, partes: "inicio,voz", bd: false });
});

test("un rótulo, la documentación y el número de versión no piden abrir la app", () => {
  const pkg = (v: string, dep = "1") => JSON.stringify({ version: v, dependencies: { next: dep } });
  assert.deepEqual(que([
    cambio("src/components/ui.tsx", "const A = () => <b>Vender</b>;", "const A = () => <b>Vender ya</b>;"),
    cambio("src/lib/sistema/changelog.ts"), cambio("CLAUDE.md"), cambio("package.json", pkg("5.0.0"), pkg("5.0.1")),
  ]), { todo: false, partes: "", bd: false });
  assert.equal(que([cambio("package.json", pkg("5.0.0"), pkg("5.0.1", "2"))]).todo, true, "una dependencia nueva lo pide todo");
});

test("un rótulo que busca alguna prueba sí cuenta, y tocar código junto al rótulo también", () => {
  const a = "const A = () => <b title=\"Hola equipo\">Vender ahora</b>;", b = a.replace("Vender ahora", "Dar números");
  assert.equal(soloRotulos("a.tsx", a, b, 'getByText("Otra cosa")'), true);
  assert.equal(soloRotulos("a.tsx", a, b, 'getByText("Vender")'), false);
  assert.equal(soloRotulos("a.tsx", a, b, "getByText(/Vender ahora/)"), false);
  assert.equal(soloRotulos("a.tsx", a, b.replace("title", "className"), ""), false);
  assert.equal(soloRotulos("a.ts", "// uno\nconst a = 1;", "// dos\nconst a = 1;", ""), true);
  assert.equal(soloRotulos("a.ts", 'const a = "pagado";', 'const a = "pendiente";', ""), false, "un texto suelto en el código puede ser lógica");
});

test("lo delicado y lo que no se sabe a qué afecta piden todo", () => {
  for (const f of ["supabase/migrations/20270101000000_x.sql", "src/proxy.ts", "src/lib/sistema/session.ts", "src/lib/loteria/lottery.ts", "src/app/(app)/finanzas/actions.ts", "src/app/(app)/loteria/[id]/actions.ts", "src/app/login/page.tsx", "e2e/helpers.mjs", "algo-nuevo.toml"]) {
    assert.equal(que([cambio(f)]).todo, true, f);
  }
});

test("una pieza común de pantalla abre todas las pantallas; una de lógica común lo pide todo", () => {
  assert.equal(que([cambio("src/components/ui.tsx")]).partes, "marco,estilos");
  assert.equal(que([cambio("src/lib/comun/format.ts")]).todo, true);
  assert.equal(que([cambio("src/app/globals.css", "a{}", "b{}")]).partes, "estilos");
});

test("al cambiar una prueba de e2e se pasa su parte", () => {
  const e2e = ['import { test } from "x";', 'describe("uno", { toca: ["votaciones"] }, () => {', '  test("a", { toca: ["voz"] }, () => {', "    pulsa();", "  });", '  test("b", () => {', "    pulsa();", "  });", "});", "function comun() {"].join("\n");
  assert.deepEqual([...partesDePruebas(e2e, [4])!], ["voz"]);
  assert.deepEqual([...partesDePruebas(e2e, [7])!], ["votaciones"]);
  assert.deepEqual([...partesDePruebas(e2e, [1])!], []);
  assert.equal(partesDePruebas('import x;\nconst comun = 1;', [2]), null);
});

test("las pruebas de e2e solo usan partes que existen, y toda parte tiene alguna", () => {
  const used = new Set<string>();
  for (const f of readdirSync("e2e")) for (const m of readFileSync(`e2e/${f}`, "utf8").matchAll(/toca: \[([^\]]*)\]/g)) for (const p of m[1].matchAll(/"([^"]+)"/g)) used.add(p[1]);
  assert.deepEqual([...used].filter((p) => !PARTES.includes(p)), []);
  assert.deepEqual(PARTES.filter((p) => !used.has(p)), []);
});

test("cada carpeta de pantallas está en una parte conocida", () => {
  const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" }).map((f) => `src/app/${f.replaceAll("\\", "/")}`);
  for (const f of pages) { const p = parteDe(f); if (p) assert.ok(PARTES.includes(p), `${f} → ${p}`); }
  assert.equal(parteDe("src/app/(app)/la-voz/[id]/page.tsx"), "voz");
  assert.equal(parteDe("src/app/rifa/[slug]/page.tsx"), "sorteos");
  assert.equal(parteDe("src/components/ui.tsx"), null);
});
