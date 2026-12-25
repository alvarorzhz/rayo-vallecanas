import { test } from "node:test";
import assert from "node:assert/strict";
import { PER_MATCH, datoDonRayo, datosAbsurdos, informeAbsurdo, type HistMatch, type Upcoming } from "../fiestas/absurdo.ts";
import { conditions, fullMoon, nearHoliday, newMoon, summerTime, zodiac } from "../fiestas/absurdo-condiciones.ts";

const names = new Map([["pitu", "Pitu"], ["dani", "Dani"], ["fuentes", "Fuentes"], ["leo", "Leo"]]);
const m = (id: string, date: string, gf: number, ga: number, extra: Partial<HistMatch> = {}): HistMatch =>
  ({ id, date, kickoff: "10:00:00", rival: "Helmántica CF", gf, ga, home: true, venue: null, locker: null, firstYes: null, yes: null, no: null, goals: [], apps: [], mvp: null, ...extra });

// Pitu contesta el primero en 3 partidos: 2 victorias y un empate. En el resto se pierde.
const hist = [
  m("1", "2026-10-03", 2, 1, { firstYes: "pitu" }),
  m("2", "2026-10-10", 1, 1, { firstYes: "pitu" }),
  m("3", "2026-10-17", 3, 0, { firstYes: "pitu" }),
  m("4", "2026-10-24", 0, 2, { firstYes: "dani" }),
  m("5", "2026-10-31", 1, 3, { firstYes: "dani" }),
];
const up: Upcoming = { id: "x", date: "2026-11-28", kickoff: "10:00:00", rival: "Pinto", home: true, venue: null, locker: null, firstYes: null, going: [] };
const invicto = (x: { key: string; text: string }) => x.key === "voy-pitu" && /2 victorias y 1 empate en 3 partidos\.$/.test(x.text);

test("encuentra la racha de quien contesta el primero", () => {
  const d = datosAbsurdos(hist, up, names).find(invicto);
  assert.ok(d);
  assert.match(d.text, /^Cuando Pitu contesta «Voy» el primero, /);
  assert.equal(d.now, null);
});

test("si la condición se cumple ahora, lo dice y puntúa más", () => {
  const antes = datosAbsurdos(hist, up, names).find(invicto)!;
  const d = datosAbsurdos(hist, { ...up, firstYes: "pitu" }, names).find(invicto)!;
  assert.equal(d.now, "Y esta vez Pitu ya ha contestado el primero 👀");
  assert.equal(d.score, antes.score + 6);
});

test("nunca se le echa la culpa a una persona: ni derrotas, ni pocos goles, ni muchos en contra", () => {
  // Con Dani de primero y en el campo se pierde siempre y por mucho
  const app = (id: string) => ({ id, number: 7, keeper: false, yellows: 0, red: false });
  const h = [
    ...hist.slice(0, 3).map((x) => ({ ...x, gf: 5, ga: 0, apps: [app("pitu")] })),
    ...hist.slice(3).map((x) => ({ ...x, gf: 0, ga: 6, apps: [app("dani")] })),
    m("6", "2026-11-07", 0, 6, { firstYes: "dani", apps: [app("dani")] }),
  ];
  const all = datosAbsurdos(h, up, names);
  assert.ok(all.some((x) => x.key === "juega-pitu"));
  for (const x of all.filter((c) => c.key.endsWith("-dani"))) assert.doesNotMatch(x.text, /derrota|no ha ganado|encoge|llueven|apretados/);
});

test("las condiciones sin persona sí pueden ser gafes", () => {
  const h = hist.map((x, i) => (i >= 2 ? { ...x, kickoff: "10:30:00", gf: 0, ga: 1 } : x));
  assert.ok(datosAbsurdos(h, up, names).some((x) => x.key === "media" && /^Cuando el partido empieza a y media, el Rayo no ha ganado nunca: 3 partidos, 3 derrotas y 0 empates\./.test(x.text)));
});

test("si pasa en todos los partidos no es dato (es la temporada)", () => {
  assert.ok(!datosAbsurdos(hist, up, names).some((x) => x.key === "dia-6"));
});

test("con menos de 4 partidos el departamento no abre", () => {
  const i = informeAbsurdo(hist.slice(0, 3), up, names);
  assert.deepEqual(i, { previa: [], donRayo: null, cronica: null });
  assert.equal(datoDonRayo(hist.slice(0, 3), up, names, "previa"), null);
});

test("5.36.0 · de quién marca no se dice que entonces se marcan más goles (sería trampa)", () => {
  const h = hist.map((x) => ({ ...x, goals: Array.from({ length: x.gf }, () => ({ scorer: x.gf > 1 ? "fuentes" : "leo", assist: null, own: false })) }));
  for (const x of datosAbsurdos([...h, m("6", "2026-11-07", 4, 0, { goals: [{ scorer: "fuentes", assist: null, own: false }] })], up, names).filter((c) => /^(marca|abre|cierra|asis|mvp)-/.test(c.key))) {
    assert.doesNotMatch(x.text, /por partido|moja|suman/);
  }
});

test("4.34.0 · datos de calendario: la luna, el horario y los festivos de Salamanca", () => {
  assert.ok(fullMoon("2026-11-24"));
  assert.ok(!fullMoon("2026-11-10"));
  assert.ok(newMoon("2026-11-09"));
  assert.ok(summerTime("2026-07-01"));
  assert.ok(!summerTime("2026-11-28"));
  assert.ok(nearHoliday("2026-06-13")); // San Juan de Sahagún
  assert.ok(nearHoliday("2026-04-14")); // Lunes de Aguas
  assert.ok(!nearHoliday("2026-11-20"));
  const lunas = ["2026-09-26", "2026-10-26", "2026-11-24"].map((d, i) => m(`l${i}`, d, 2, 0));
  const otros = ["2026-10-05", "2026-10-12", "2026-11-09"].map((d, i) => m(`o${i}`, d, 0, 1));
  const d = datosAbsurdos([...lunas, ...otros], { ...up, date: "2026-12-24" }, names).find((x) => x.key === "luna-llena");
  assert.match(d!.text, /^Con luna llena \(o casi\)/);
  assert.equal(d!.now, "Y el próximo es con luna llena 🌕 👀");
});

test("5.36.0 · el zodiaco, con los cambios de signo", () => {
  assert.deepEqual(["2026-01-19", "2026-01-20", "2026-09-22", "2026-09-23", "2026-10-23", "2026-12-21", "2026-12-22", "2026-12-31"].map(zodiac),
    ["Capricornio", "Acuario", "Virgo", "Libra", "Escorpio", "Sagitario", "Capricornio", "Capricornio"]);
});

test("5.36.0 · el campo, el vestuario y los días de descanso", () => {
  const h = hist.map((x, i) => ({ ...x, venue: i % 2 ? "La Aldehuela A1" : "la aldehuela C1", locker: "3" }));
  const by = new Map(conditions(h, names).map((c) => [c.key, c]));
  assert.equal(by.get("campo-la aldehuela C1")!.test(h[2]), true);
  assert.equal(by.get("campo-la aldehuela C1")!.test({ ...h[2], venue: null }), null);
  assert.equal(by.get("vestuario-3")!.label, "cuando nos cambiamos en el vestuario 3");
  assert.equal(by.get("descansados")!.now(up), "Y esta vez llevamos 28 días parados 👀");
  assert.equal(by.get("seguidos")!.now(up), null);
  assert.equal(by.get("consonante")!.now(up), "Y Pinto empieza por consonante 👀");
  assert.equal(by.get("vocal")!.now({ ...up, rival: "Inter de Mitente" }), "E Inter de Mitente empieza por vocal 👀");
});

// ---- Una temporada entera, para ver que no se repite
const SQUAD = ["pitu", "dani", "fuentes", "leo"];
const RIVALS = ["Helmántica CF", "Celta de Vino", "Alfaro CF", "Racing Puente", "Deportivo Tormes", "Atlético Garrido", "Pinto", "Unión Carbajosa"];
const season: HistMatch[] = Array.from({ length: 20 }, (_, i) => {
  const gf = [3, 2, 4, 1, 2, 0, 5, 2, 1, 3][i % 10], ga = [1, 2, 0, 2, 1, 3, 2, 0, 1, 4, 2][i % 11];
  return m(`p${i}`, new Date(Date.UTC(2026, 8, 19 + i * 7 + (i % 3 ? 0 : 1), 12)).toISOString().slice(0, 10), gf, ga, {
    kickoff: ["10:00:00", "11:30:00", "16:00:00", "20:30:00"][i % 4], rival: RIVALS[i % 8], home: i % 2 === 0, venue: `La Aldehuela ${["A1", "B2", "C1"][i % 3]}`,
    firstYes: SQUAD[(i * 3) % 4], yes: 9 + (i % 5), no: i % 4, mvp: SQUAD[(i + 1) % 4],
    goals: Array.from({ length: gf }, (_, g) => ({ scorer: SQUAD[(i + g) % 4], assist: SQUAD[(i + g + 1) % 4], own: false })),
    apps: SQUAD.map((id, j) => ({ id, number: j * 5 + 2, keeper: j === 0, yellows: (i + j) % 5 === 0 ? 1 : 0, red: false })).filter((_, j) => (i + j) % 6 !== 0),
  });
});
const upOf = (x: HistMatch): Upcoming => ({ ...x, going: x.apps.map((a) => a.id) });
const previas = season.slice(4).map((x, i) => informeAbsurdo(season.slice(0, i + 4), upOf(x), names));

test("5.36.0 · en cada previa hay varios datos distintos, y Don Rayo cuenta otro", () => {
  for (const p of previas) {
    assert.equal(p.previa.length, PER_MATCH);
    assert.equal(new Set(p.previa.map((d) => d.text)).size, PER_MATCH);
    assert.ok(p.donRayo && !p.previa.some((d) => d.text === p.donRayo!.text));
  }
});

test("5.36.0 · no se repite el asunto en, por lo menos, los tres partidos siguientes", () => {
  // El principio de la frase dice de qué va («Los sábados», «Con Dani en el campo»…); en las cuentas, las tres primeras palabras
  const about = (t: string) => (t.includes(",") ? t.slice(0, t.indexOf(",")) : t.split(" ").slice(0, 3).join(" ")).replace(/\d+/g, "#");
  const topics = previas.map((p) => p.previa.map((d) => about(d.text)));
  topics.forEach((ts, i) => {
    const recent = topics.slice(Math.max(0, i - 3), i).flat();
    for (const x of ts) assert.ok(!recent.includes(x), `«${x}» se repite en la previa ${i}`);
  });
});

test("5.36.0 · el informe de un partido no cambia al recargar ni cuando se juegan los siguientes", () => {
  const past = season.slice(0, 10);
  assert.deepEqual(informeAbsurdo([...past].reverse(), upOf(season[10]), names), informeAbsurdo(past, upOf(season[10]), names));
  assert.deepEqual(informeAbsurdo(season, upOf(season[10]), names).previa, informeAbsurdo(past, upOf(season[10]), names).previa);
});

test("5.36.0 · la fórmula de la casa siempre da ganador al Rayo", () => {
  for (const r of RIVALS) for (let d = 1; d <= 28; d++) {
    const u = { ...up, rival: r, date: `2026-11-${String(d).padStart(2, "0")}`, going: SQUAD.concat("a") };
    for (const f of datosAbsurdos(hist, u, names).filter((x) => x.family === "formula")) {
      const [, a, b] = f.text.match(/da (\d+)-(\d+) para el Rayo/)!;
      assert.ok(Number(a) > Number(b), f.text);
    }
  }
});

test("4.38.0 · el dato para Don Rayo va sin emojis, en la previa y en la crónica", () => {
  season.slice(5).forEach((x, i) => {
    const past = season.slice(0, i + 5);
    for (const d of [datoDonRayo(past, upOf(x), names, "previa"), datoDonRayo([...past, x], upOf(x), names, "cronica")]) {
      assert.ok(d);
      assert.doesNotMatch(d, /\p{Extended_Pictographic}/u);
    }
  });
});

test("4.38.0 · en la crónica, mejor uno que se ha vuelto a cumplir hoy", () => {
  const today = m("6", "2026-11-07", 2, 0, { firstYes: "pitu" });
  assert.match(datoDonRayo([...hist, today], upOf(today), names, "cronica")!, /Y hoy se ha vuelto a cumplir\.$/);
});
