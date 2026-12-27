import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

/**
 * public/sw.js con una caché y una red de mentira: qué se enseña al abrir cuando el móvil tarda en leer lo guardado o la
 * caché no contesta. Los relojes van 100 veces más rápido.
 */
const SW = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
const FAST = 100;
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms / FAST));

type Net = (url: string) => Promise<Response>;
function load({ saved = {}, delay = 0, net }: { saved?: Record<string, string>; /** Lo que tarda en contestar la caché (Infinity: nunca). */ delay?: number; net: Net }) {
  const on: Record<string, (e: unknown) => void> = {};
  const read = async (req: { url: string } | string) => {
    if (delay === Infinity) await new Promise(() => {});
    await wait(delay);
    const body = saved[new URL(typeof req === "string" ? req : req.url, "https://rayo.test").pathname];
    return body === undefined ? undefined : new Response(body, { headers: { date: new Date().toUTCString() } });
  };
  const store = { match: read, put: async () => {}, delete: async () => true, keys: async () => [], addAll: async () => {} };
  const self = { addEventListener: (type: string, fn: (e: unknown) => void) => { on[type] = fn; }, location: { origin: "https://rayo.test" }, registration: {}, navigator: {}, clients: {} };
  vm.runInNewContext(SW, {
    self, URL, Response, Headers, Promise, Date, Map, Math, Number,
    caches: { open: async () => store, match: read, keys: async () => [], delete: async () => true },
    fetch: (r: { url: string } | string) => net(typeof r === "string" ? r : r.url),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms / FAST), clearTimeout,
  });
  return async (path: string, mode = "navigate") => {
    let answer: Promise<Response> | undefined;
    on.fetch({ request: { url: `https://rayo.test${path}`, method: "GET", mode }, respondWith: (p: Promise<Response>) => { answer = p; }, waitUntil: () => {} });
    const r = await Promise.race([answer!, wait(30_000).then(() => null)]);
    return r && { status: r.status, text: await r.text() };
  };
}
const offline: Net = async () => { throw new TypeError("sin red"); };
const online: Net = async () => new Response("de la red");

test("sin cobertura, si el móvil tarda en leer lo guardado, se espera a la copia", async () => {
  const open = load({ saved: { "/partidos": "copia", "/offline": "sin conexión", "/_next/static/a.js": "código" }, delay: 3000, net: offline });
  assert.equal((await open("/partidos"))?.text, "copia");
  assert.equal((await open("/finanzas"))?.text, "sin conexión");
  assert.equal((await open("/_next/static/a.js", "no-cors"))?.text, "código");
});

test("con cobertura, una caché que no contesta no deja la app esperando", async () => {
  const open = load({ delay: Infinity, net: online });
  assert.equal((await open("/partidos"))?.text, "de la red");
  assert.equal((await open("/_next/static/a.js", "no-cors"))?.text, "de la red");
});

test("ni red ni caché: sale la pantalla de recargar", async () => {
  const r = await load({ delay: Infinity, net: offline })("/partidos");
  assert.equal(r?.status, 503);
  assert.match(r!.text, /Recargar/);
});

test("abre al momento con la copia guardada", async () => {
  const r = await load({ saved: { "/partidos": "<head></head>copia" }, net: online })("/partidos");
  assert.match(r!.text, /__rvStale=1.*copia/);
});
