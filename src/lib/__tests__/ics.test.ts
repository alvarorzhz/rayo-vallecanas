import { test } from "node:test";
import assert from "node:assert/strict";
import { clubCalendar, matchesCalendar, matchTitle } from "../partidos/ics.ts";
import { readCalendarToken, signCalendarToken } from "../partidos/calendar-token.ts";
import type { ClubMatch } from "../partidos/club-web.ts";
import type { MatchRow } from "../partidos/matches.ts";

const base = {
  id: "3ce3ae4b-ad87-4b87-b5ed-9d26b00365fb", match_date: "2026-12-06", kickoff: "18:30:00", is_home: true, status: "scheduled",
  goals_for: null, goals_against: null, notes: null, venue: "Campo de Vallecas", maps_url: null, competition: "league", round: "Jornada 9",
  rival: { name: "Racing Puente", short_name: null, color: null },
} as unknown as MatchRow;
const m = (x: Partial<MatchRow>) => ({ ...base, ...x }) as MatchRow;
const NOW = new Date("2026-11-28T10:00:00Z");

test("el calendario lleva cada partido con su hora de Madrid pasada a UTC y aviso 2 horas antes", () => {
  const ics = matchesCalendar([base], "https://rayo.test", NOW);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART:20261206T173000Z/); // 18:30 en invierno = 17:30 UTC
  assert.match(ics, /DTEND:20261206T190000Z/);
  assert.match(ics, /TRIGGER:-PT2H/);
  assert.match(ics, /UID:partido-3ce3ae4b-ad87-4b87-b5ed-9d26b00365fb@rayo-vallecanas/);
  assert.match(ics, /REFRESH-INTERVAL;VALUE=DURATION:PT3H/);
  assert.ok(!ics.split("\r\n").some((l) => Buffer.byteLength(l) > 75), "ninguna línea pasa de 75 bytes");
});

test("en verano se resta una hora más", () => {
  assert.match(matchesCalendar([m({ match_date: "2027-05-09", kickoff: "10:00:00" })], "https://rayo.test", NOW), /DTSTART:20270509T080000Z/);
});

test("sin hora, el partido ocupa el día entero y no lleva aviso", () => {
  const ics = matchesCalendar([m({ kickoff: null })], "https://rayo.test", NOW);
  assert.match(ics, /DTSTART;VALUE=DATE:20261206/);
  assert.match(ics, /DTEND;VALUE=DATE:20261207/);
  assert.doesNotMatch(ics, /VALARM/);
});

test("el título lleva el resultado si ya se jugó y el estado si se aplazó o suspendió", () => {
  assert.equal(matchTitle(base), "⚽ Rayo Vallecañas vs Racing Puente");
  assert.equal(matchTitle(m({ status: "played", goals_for: 3, goals_against: 1 })), "⚽ Rayo Vallecañas 3-1 Racing Puente");
  assert.equal(matchTitle(m({ status: "played", goals_for: 3, goals_against: 1, is_home: false })), "⚽ Racing Puente 1-3 Rayo Vallecañas");
  assert.equal(matchTitle(m({ status: "postponed" })), "⚽ Aplazado · Rayo Vallecañas vs Racing Puente");
  assert.match(matchesCalendar([m({ status: "cancelled" })], "https://rayo.test", NOW), /STATUS:CANCELLED/);
  assert.doesNotMatch(matchesCalendar([m({ status: "played", goals_for: 1, goals_against: 0 })], "https://rayo.test", NOW), /VALARM/);
});

test("comas, puntos y comas y saltos de línea se escapan", () => {
  const ics = matchesCalendar([m({ venue: "Polideportivo, pista 2; entrada norte", notes: "Traer\npeto" })], "https://rayo.test", NOW);
  assert.match(ics, /LOCATION:Polideportivo\\, pista 2\x5c; entrada norte/);
  assert.match(ics, /Traer\\npeto/);
});

const KEY = "clave-de-prueba";
const USER = "91724116-3fb8-4a95-99f0-283a9c211154";

test("el enlace del calendario se lee con su usuario y cuándo se emitió", () => {
  const t = signCalendarToken(KEY, USER, 1_700_000_000_000);
  assert.deepEqual(readCalendarToken(KEY, t, 1_800_000_000_000), { userId: USER, issuedAt: 1_700_000_000_000 });
});

test("un enlace del calendario tocado, con otra clave o de otro uso no vale", () => {
  const t = signCalendarToken(KEY, USER, 1_700_000_000_000);
  assert.equal(readCalendarToken("otra", t), null);
  assert.equal(readCalendarToken(KEY, t.replace(USER, "a6d0c3cd-ae94-42f6-bf82-8c556cb25cdd")), null);
  assert.equal(readCalendarToken(KEY, t.slice(0, -2) + "xx"), null);
  assert.equal(readCalendarToken(KEY, "v2.callup.a.b.1.2.firma"), null);
  assert.equal(readCalendarToken(KEY, signCalendarToken(KEY, USER, Date.now() + 3_600_000)), null, "emitido en el futuro");
});

test("4.35.1 · el texto escapa punto y coma, comas, barras y saltos de línea", async () => {
  const { esc } = await import("../partidos/ics.ts");
  assert.equal(esc("Campo 1; vestuario 3, al fondo\\pasillo\nhora"), "Campo 1\x5c; vestuario 3\\, al fondo\\\\pasillo\\nhora");
  const ics = matchesCalendar([m({ venue: "Aldehuela; campo 2" })], "https://rayo.test", NOW);
  assert.match(ics, /LOCATION:Aldehuela\x5c; campo 2/);
});

const uids = (ics: string) => [...ics.replace(/\r\n /g, "").matchAll(/UID:(.+?)\r/g)].map((x) => x[1]);
const LINK = "https://rayo.test/club/partidos";

test("5.28.0 · el calendario de la afición lleva a la web y nunca enseña notas ni enlaces de la app", () => {
  const ics = clubCalendar([m({ notes: "Pagar al árbitro" }) as ClubMatch], "2026/27", LINK, NOW).replace(/\r\n /g, "");
  assert.match(ics, /DTSTART:20261206T173000Z/);
  assert.match(ics, /DESCRIPTION:Liga · Jornada 9.*rayo\.test\/club\/partidos/);
  assert.doesNotMatch(ics, /árbitro/);
  assert.doesNotMatch(ics, /3ce3ae4b|\/partidos\/3/);
});

test("5.28.0 · un partido que cambia de día u hora conserva su identificador; los repetidos no se pisan", () => {
  const [a] = uids(clubCalendar([base], "2026/27", LINK, NOW));
  assert.equal(a, "web-2026-27-league-racing-puente-casa-1@rayo-vallecanas");
  assert.deepEqual(uids(clubCalendar([m({ match_date: "2027-01-10", kickoff: null })], "2026/27", LINK, NOW)), [a]);
  const all = uids(clubCalendar([base, m({ is_home: false }), m({ competition: "friendly" }), m({ match_date: "2027-02-07" })], "2026/27", LINK, NOW));
  assert.equal(new Set(all).size, 4);
});
