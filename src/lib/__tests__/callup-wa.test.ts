import { test } from "node:test";
import assert from "node:assert/strict";
import { callupLinkExpiry, callupWaText, waSendUrl } from "../convocatorias/callup-wa.ts";

const m = {
  is_home: true, match_date: "2026-12-13", kickoff: "10:00:00", meet_time: "09:15:00", meet_place: "la puerta del campo",
  venue: "Campo del Rayo", rival: { name: "Piza 1904" },
};
const LINK = "https://rayo.example/convocatoria/v2.x";

test("el mensaje lleva nombre, partido, fecha, sitio, quedada y el enlace", () => {
  const t = callupWaText(m, "Valle", LINK);
  assert.match(t, /^¡Hola, Valle! ⚡ Estás convocado para el Rayo Vallecañas vs Piza 1904, el domingo 13 de diciembre a las 10:00\./);
  assert.match(t, /📍 Campo del Rayo/);
  assert.match(t, /🕒 Quedamos a las 09:15 en la puerta del campo\./);
  assert.ok(t.endsWith(`Contesta aquí con un toque: ${LINK}`));
});

test("fuera de casa pone primero al rival y sin quedada no sale la línea", () => {
  const t = callupWaText({ ...m, is_home: false, meet_time: null, meet_place: null, venue: null, kickoff: null }, "Iván", LINK);
  assert.match(t, /Piza 1904 vs Rayo Vallecañas, el domingo 13 de diciembre\./);
  assert.doesNotMatch(t, /Quedamos|📍/);
});

test("el enlace de WhatsApp usa el teléfono internacional y codifica emojis y saltos", () => {
  const url = waSendUrl("612 34 56 78", "¡Hola! ⚡\nSí");
  assert.equal(url, `https://api.whatsapp.com/send?phone=34612345678&text=${encodeURIComponent("¡Hola! ⚡\nSí")}`);
  assert.equal(waSendUrl(null, "x"), null);
  assert.equal(waSendUrl("123", "x"), null);
});

test("el enlace vale hasta el final del día siguiente al partido", () => {
  assert.equal(callupLinkExpiry("2026-12-13").toISOString(), "2026-12-14T23:59:59.000Z");
});
