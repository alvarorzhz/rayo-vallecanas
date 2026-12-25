// Dice qué pruebas hay que pasar según lo que cambia respecto a main (la lógica, en elegir-pruebas.mjs).
//
//   npm run pruebas:que                 lo que cambia esta rama (también lo que está sin confirmar)
//   npm run pruebas:que -- HEAD^1       respecto a otro punto
//
// En GitHub Actions deja además `partes`, `bd` y `e2e` para el resto del trabajo (tests.yml).
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { elegir } from "./elegir-pruebas.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const list = (...args) => git(...args, "-z").split("\0").filter(Boolean);
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : null);
const CODE = /\.(tsx?|css|mjs|json|md)$/;

const base = process.argv[2] ?? git("merge-base", "origin/main", "HEAD").trim();
const changed = [...new Set([...list("diff", "--name-only", "--no-renames", base), ...list("ls-files", "--others", "--exclude-standard")])];
const changes = changed.map((file) => {
  let before = null;
  if (CODE.test(file)) try { before = git("show", `${base}:${file}`); } catch { /* fichero nuevo */ }
  const lines = [];
  if (file.startsWith("e2e/")) for (const m of git("diff", "-U0", "--no-renames", base, "--", file).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    for (let i = 0; i < Math.max(1, Number(m[2] ?? 1)); i++) lines.push(Number(m[1]) + i);
  }
  return { file, before, after: CODE.test(file) ? read(file) : null, lines };
});

const src = [...new Set([...list("ls-files", "src"), ...list("ls-files", "--others", "--exclude-standard", "src")])].filter((f) => /\.(tsx?|css)$/.test(f) && !f.includes("__tests__") && existsSync(f));
const e2eText = list("ls-files", "e2e").map(read).join("\n");
const { todo, partes, bd, motivos } = elegir(changes, new Map(src.map((f) => [f, readFileSync(f, "utf8")])), e2eText);

const out = [
  todo ? "Todas las pruebas" : partes.length ? `Pruebas de: ${partes.join(", ")}` : bd ? "Pruebas de la base de datos, sin abrir la app" : "Solo lógica, tipos y lint",
  "",
  ...motivos.map((m) => `- ${m}`),
];
console.log(out.join("\n"));
if (!process.env.GITHUB_OUTPUT) {
  console.log("\nnpm test && npx tsc --noEmit && npm run lint");
  if (bd) console.log("npm run test:db");
  if (partes.length) console.log(todo ? "npm run test:e2e" : `E2E_PARTES=${partes.join(",")} npm run test:e2e`);
} else {
  appendFileSync(process.env.GITHUB_OUTPUT, `partes=${todo ? "" : partes.join(",")}\nbd=${bd}\ne2e=${partes.length > 0}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${out.join("\n")}\n`);
}
