// Qué pruebas pide un cambio (norma de Alvaro, 25-12-2026: repasar solo lo que se toca, y todo solo en lo
// delicado). Lógica sin efectos, probada en src/lib/__tests__/elegir-pruebas.test.ts; la usa que-pruebas.mjs.
//
// De cada fichero tocado se sigue quién lo importa hasta llegar a las pantallas: las «partes» de esas pantallas
// son las que se prueban. Las pruebas de e2e/ dicen a qué partes pertenecen con `toca: [...]`.
import { dirname, join } from "node:path/posix";
import ts from "typescript";

/** Partes de la app. «marco» es lo que envuelve a todas (barra, escudo de carga, avisos de versión);
 * «estilos», abrir todas las pantallas (y guardar algún formulario) para ver que nada se sale ni se rompe. */
export const PARTES = ["inicio", "partidos", "plantilla", "sorteos", "finanzas", "gestion", "voz", "votaciones", "perfil", "novedades", "publico", "marco", "estilos"];

/** Lo delicado: base de datos, entrar y permisos, dinero, rifa, dependencias y las propias pruebas. */
const DELICADO = [
  /^supabase\//, /^src\/proxy\.ts$/, /^src\/lib\/supabase\//, /^src\/lib\/sistema\/(session|roles|password|app-settings(-server)?)\.ts$/,
  /^src\/lib\/(finanzas|loteria)\//, /^src\/app\/\(app\)\/(finanzas|loteria|mis-ventas|admin\/usuarios|admin\/perfiles)\/(.*\/)?actions\.ts$/,
  /^src\/app\/(auth|login)\//, /^src\/app\/account-actions\.ts$/, /^src\/lib\/push\/(signed-token|token-guard)\.ts$/,
  /^(next\.config\.ts|postcss\.config\.mjs|tsconfig\.json)$/,
  /^\.github\//, /^scripts\/(elegir|que)-pruebas\.mjs$/, /^e2e\/helpers\.mjs$/,
];

/** Un fichero que llega a tantas partes es una pieza común. Si es de un dominio (o un componente), se prueban su
 * parte y se abren todas las pantallas, sin repetir los recorridos de las demás; si no (lib/comun, sesión…), todo. */
const PIEZA_COMUN = 8;
const DOMINIO = { partidos: "partidos", liga: "partidos", convocatorias: "partidos", mvp: "partidos", temporada: "inicio", fiestas: "inicio", noticias: "voz", plantilla: "plantilla", votaciones: "votaciones", material: "gestion", auditoria: "gestion" };

function piezaComun(file) {
  const domain = file.match(/^src\/lib\/([^/]+)\//)?.[1];
  if (/^src\/components\//.test(file)) return new Set(["marco", "estilos"]);
  return DOMINIO[domain] ? new Set([DOMINIO[domain], "inicio", "marco", "estilos"]) : null;
}

const APP = { "(inicio)": "inicio", partidos: "partidos", plantilla: "plantilla", loteria: "sorteos", "mis-ventas": "sorteos", finanzas: "finanzas", admin: "gestion", "la-voz": "voz", votaciones: "votaciones", perfil: "perfil", novedades: "novedades" };
const API = { loteria: "sorteos", rifa: "sorteos", admin: "gestion", cron: "gestion", patrocinadores: "finanzas", finanzas: "finanzas", noticias: "voz", "voz-prueba": "voz", convocatoria: "partidos", partidos: "partidos", liga: "partidos", calendario: "perfil", votacion: "votaciones", gala: "votaciones", cromo: "plantilla", plantilla: "plantilla", resumen: "partidos", felicitacion: "inicio", visita: "publico", novedades: "novedades" };

/** La parte a la que pertenece un fichero de src/app que Next sirve por sí mismo, o null si no es de esos. */
export function parteDe(file) {
  if (!/^src\/app\/(.*\/)?(page|route|layout|loading|error|global-error|not-found|manifest|robots|sitemap)\.tsx?$/.test(file)) return null;
  const [a, b] = file.replace("src/app/", "").split("/");
  if (a === "(app)") return APP[b] ?? "marco";
  if (a === "api") return API[b] ?? "marco";
  if (a === "noticias") return "voz";
  if (a === "rifa") return "sorteos";
  return /^(layout|error|global-error|not-found|manifest)\./.test(a) ? "marco" : "publico";
}

/** Quién importa a quién, al revés: fichero → los que lo usan. `files` es un mapa ruta → texto de src/. */
export function quienUsa(files) {
  const users = new Map();
  for (const [file, text] of files) {
    for (const m of text.matchAll(/(?:import|export)\s+(?!type\b)[^;"']*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']/g)) {
      const spec = m[1] ?? m[2] ?? m[3];
      const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? join(dirname(file), spec) : null;
      const target = base && [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => files.has(f));
      if (target) users.set(target, (users.get(target) ?? new Set()).add(file));
    }
  }
  return users;
}

/** Las partes a las que llega un fichero, directamente o a través de quienes lo usan. */
export function partesDe(file, users) {
  const seen = new Set([file]);
  for (const f of seen) for (const u of users.get(f) ?? []) seen.add(u);
  return new Set([...seen].map(parteDe).filter(Boolean));
}

const ROTULOS = new Set(["placeholder", "title", "alt", "aria-label"]);

/** Un fichero de código en piezas: `codigo` sin comentarios ni rótulos, y `rotulos` con los textos que se leen. */
function desmontar(file, text) {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const codigo = [], rotulos = [];
  const walk = (n) => {
    const label = ts.isJsxText(n) || (ts.isStringLiteral(n) && ts.isJsxAttribute(n.parent) && ROTULOS.has(n.parent.name.getText(src)));
    if (label) {
      const t = n.text.replace(/\s+/g, " ").trim();
      if (t) { codigo.push("«rótulo»"); rotulos.push(t); }
      return;
    }
    const kids = n.getChildren(src).filter((k) => k.kind < ts.SyntaxKind.FirstJSDocNode || k.kind > ts.SyntaxKind.LastJSDocNode);
    if (kids.length) kids.forEach(walk);
    else codigo.push(n.getText(src));
  };
  walk(src);
  return { codigo: codigo.join("\u0000"), rotulos };
}

/** ¿Solo cambian rótulos o comentarios? No vale si alguna prueba de e2e/ busca un texto que desaparece. */
export function soloRotulos(file, before, after, e2eText) {
  if (before == null || after == null || !/\.tsx?$/.test(file)) return false;
  const a = desmontar(file, before), b = desmontar(file, after);
  if (a.codigo !== b.codigo) return false;
  const changed = a.rotulos.map((t, i) => [t, b.rotulos[i]]).filter(([x, y]) => x !== y);
  const wanted = changed.length ? [...e2eText.matchAll(/(["'`/])((?:(?!\1).){4,}?)\1/g)].map((m) => m[2]) : [];
  return !changed.some(([x, y]) => wanted.some((w) => x.includes(w) && !y.includes(w)) || e2eText.includes(x));
}

/** package.json y package-lock.json cambian en cada versión: solo cuentan si cambia algo más que el número. */
function soloVersion(before, after) {
  const bare = (t) => { const o = JSON.parse(t); delete o.version; if (o.packages?.[""]) delete o.packages[""].version; return JSON.stringify(o); };
  return before != null && after != null && bare(before) === bare(after);
}

/** Las partes de las pruebas de un fichero de e2e/ que caen en las líneas cambiadas (null = algo común a varias).
 * Una prueba sin `toca` vale por el `toca` de su describe; los import y los comentarios sueltos no cuentan. */
export function partesDePruebas(text, lines) {
  const rows = text.split("\n");
  const found = new Set();
  for (const n of lines) {
    let i = Math.min(n, rows.length) - 1;
    if (/^(import .*|\/\/.*|)$/.test(rows[i] ?? "")) continue;
    let m = null, inTest = false;
    for (; i >= 0 && !m; i--) {
      const start = rows[i].match(/^\s*(?:for \(.*\) )?(test|describe)\(/);
      if (!start || (inTest && start[1] === "test")) continue;
      m = rows[i].match(/toca: \[([^\]]*)\]/);
      if (!m && start[1] === "describe") return null;
      inTest = true;
    }
    if (!m) return null;
    for (const p of m[1].matchAll(/"([a-z]+)"/g)) found.add(p[1]);
  }
  return found;
}

/**
 * Decide las pruebas de un cambio.
 * `changes`: [{ file, before, after, lines }] (textos null si no existía o ya no existe; `lines`, las cambiadas).
 * `files`: mapa ruta → texto de src/. `e2eText`: todas las pruebas de e2e/ juntas.
 * Devuelve { todo, partes, bd, motivos }.
 */
export function elegir(changes, files, e2eText) {
  const users = quienUsa(files);
  const partes = new Set(), motivos = [];
  let todo = false, bd = false;
  const add = (file, set, why) => { for (const p of set) partes.add(p); motivos.push(`${file}: ${why ?? ([...set].join(", ") || "nada")}`); };
  const all = (file, why) => { todo = true; motivos.push(`${file}: TODO (${why})`); };

  for (const { file, before, after, lines } of changes) {
    if (/^package(-lock)?\.json$/.test(file)) {
      if (!soloVersion(before, after)) all(file, "dependencias u órdenes");
    } else if (/\.md$|^docs\/|__tests__\/|^src\/lib\/sistema\/changelog\.ts$|^(eslint\.config\.mjs|\.env\.example|\.gitignore)$/.test(file)) {
      motivos.push(`${file}: basta con npm test`);
    } else if (/^tests\/db\//.test(file)) {
      bd = true;
      motivos.push(`${file}: base de datos`);
    } else if (/\.tsx?$/.test(file) && soloRotulos(file, before, after, e2eText)) {
      motivos.push(`${file}: solo textos o comentarios`);
    } else if (DELICADO.some((r) => r.test(file))) {
      all(file, "delicado");
    } else if (/^e2e\//.test(file)) {
      const p = after == null ? new Set() : partesDePruebas(after, lines ?? []);
      if (p) add(file, p); else all(file, "cambia algo común a sus pruebas");
    } else if (/^src\/app\/(globals|oscuro)\.css$/.test(file)) {
      add(file, new Set(["estilos"]));
    } else if (/^src\//.test(file)) {
      if (/^src\/lib\//.test(file)) bd = true;
      const p = partesDe(file, users);
      if (/\.css$/.test(file)) p.add("estilos");
      if (p.size < PIEZA_COMUN) { add(file, p); continue; }
      const own = piezaComun(file);
      if (own) add(file, own, `${[...own].join(", ")} (pieza común)`); else all(file, "pieza común");
    } else if (file === "vercel.json") {
      add(file, new Set(["gestion"]), "gestion (tareas automáticas)");
    } else if (/^public\//.test(file)) {
      add(file, new Set(["marco", "publico"]));
    } else if (/^scripts\//.test(file)) {
      motivos.push(`${file}: no forma parte de la app`);
    } else {
      all(file, "no sé a qué afecta");
    }
  }
  if (todo) return { todo, partes: [...PARTES], bd: true, motivos };
  return { todo, partes: PARTES.filter((p) => partes.has(p)), bd, motivos };
}
