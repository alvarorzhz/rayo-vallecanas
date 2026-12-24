import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMA_SCRIPT, isDark, isTema } from "../sistema/tema.ts";

test("isDark: Automático sigue al sistema; Claro y Oscuro mandan", () => {
  assert.equal(isDark("auto", true), true);
  assert.equal(isDark("auto", false), false);
  assert.equal(isDark("oscuro", false), true);
  assert.equal(isDark("claro", true), false);
});

test("isDark: las páginas públicas para gente de fuera siempre en claro", () => {
  for (const p of ["/rifa/navidad", "/noticias", "/club", "/noticias/cronica-x", "/convocatoria/abc", "/privacidad", "/privacidad/equipo"]) assert.equal(isDark("oscuro", true, p), false, p);
  for (const p of ["/", "/partidos", "/login", "/perfil", "/la-voz", "/rifas-raras"]) assert.equal(isDark("oscuro", true, p), true, p);
});

test("isTema solo admite los tres valores", () => {
  assert.ok(isTema("auto") && isTema("claro") && isTema("oscuro"));
  assert.ok(!isTema("dark") && !isTema(null) && !isTema(1));
});

test("TEMA_SCRIPT es JavaScript válido", () => {
  assert.doesNotThrow(() => new Function(TEMA_SCRIPT));
});
