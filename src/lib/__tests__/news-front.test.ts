import { test } from "node:test";
import assert from "node:assert/strict";
import { aroundUs, leadSize } from "../noticias/news-front.ts";

const rows = Array.from({ length: 12 }, (_, i) => ({ teamId: String(i + 1) }));
const ids = (us: string, n?: number) => aroundUs(rows, us, n).map((r) => Number(r.teamId));

test("la clasificación de portada deja al Rayo en medio", () => {
  assert.deepEqual(ids("6"), [4, 5, 6, 7, 8]);
});

test("arriba o abajo de la tabla, siguen saliendo cinco equipos", () => {
  assert.deepEqual(ids("1"), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids("12"), [8, 9, 10, 11, 12]);
});

test("sin nuestro equipo no hay recuadro, y una liga corta sale entera", () => {
  assert.deepEqual(ids("99"), []);
  assert.equal(aroundUs(rows.slice(0, 3), "2").length, 3);
});

test("cuanto más largo el titular, más pequeño", () => {
  assert.equal(leadSize("El Rayo no perdona en casa"), "s");
  assert.equal(leadSize("«Aquí nadie se rinde hasta que pita el árbitro»"), "m");
  // Una palabra muy larga no cabe a lo grande en un móvil estrecho, aunque el titular sea corto
  assert.equal(leadSize("Nuevo horario de entrenos"), "s");
  assert.equal(leadSize("Nuevos entrenamientos"), "l");
  assert.equal(leadSize("Internacionalización del vestuario"), "l");
  assert.equal(leadSize("El Rayo remonta en diez minutos de locura y duerme en puestos de ascenso"), "l");
});
