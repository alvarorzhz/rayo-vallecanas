import { test } from "node:test";
import assert from "node:assert/strict";
import { googleVerification, jsonLdText } from "../comun/site.ts";

test("jsonLdText no deja cerrar la etiqueta script con un titular", () => {
  const out = jsonLdText({ headline: "Goleada </script><script>alert(1)</script> & más" });
  assert.ok(!out.includes("<"));
  assert.ok(!out.includes(">"));
  assert.ok(!out.includes("&"));
  assert.deepEqual(JSON.parse(out), { headline: "Goleada </script><script>alert(1)</script> & más" });
});

test("googleVerification solo acepta un código limpio", () => {
  const old = process.env.GOOGLE_SITE_VERIFICATION;
  process.env.GOOGLE_SITE_VERIFICATION = "abcDEF123_-xyz789";
  assert.equal(googleVerification(), "abcDEF123_-xyz789");
  process.env.GOOGLE_SITE_VERIFICATION = '"><script>';
  assert.equal(googleVerification(), undefined);
  process.env.GOOGLE_SITE_VERIFICATION = "";
  assert.equal(googleVerification(), undefined);
  if (old === undefined) delete process.env.GOOGLE_SITE_VERIFICATION; else process.env.GOOGLE_SITE_VERIFICATION = old;
});
