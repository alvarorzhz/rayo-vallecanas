import { test } from "node:test";
import assert from "node:assert/strict";
import { madridStamp, suspensionState, suspensionsByPlayer, type ServedMatch, type Suspension } from "../partidos/suspensions.ts";

const s = (over: Partial<Suspension> = {}): Suspension => ({ id: "s1", player_id: "rami", matches: 1, reason: "Roja", created_at: "2026-11-29T19:20:00Z", ...over });
const m = (match_date: string, over: Partial<ServedMatch> = {}): ServedMatch => ({ match_date, kickoff: "18:00:00", status: "played", competition: "league", ...over });

test("la hora se pasa a Madrid", () => {
  assert.equal(madridStamp("2026-11-29T19:20:00Z"), "2026-11-29 20:20");
});

test("recién apuntada: le queda el partido entero", () => {
  const st = suspensionState(s(), [m("2026-11-29", { kickoff: "12:00:00" }), m("2026-12-06", { status: "scheduled" })]);
  assert.equal(st.left, 1);
  assert.equal(st.served, 0);
});

test("se cumple con el siguiente partido de liga jugado", () => {
  assert.equal(suspensionState(s(), [m("2026-12-06")]).left, 0);
});

test("los amistosos, los suspendidos y los que no tienen hora ese mismo día no cuentan", () => {
  const st = suspensionState(s({ matches: 2 }), [
    m("2026-12-01", { competition: "friendly" }),
    m("2026-12-02", { status: "cancelled" }),
    m("2026-11-29", { kickoff: null }),
    m("2026-12-13", { competition: "cup" }),
  ]);
  assert.equal(st.left, 1);
});

test("un partido el mismo día pero más tarde sí cuenta", () => {
  assert.equal(suspensionState(s(), [m("2026-11-29", { kickoff: "21:00:00" })]).left, 0);
});

test("por jugador: la pendiente y el historial", () => {
  const map = suspensionsByPlayer([
    s({ id: "old", created_at: "2026-10-01T10:00:00Z" }),
    s({ id: "new", matches: 2 }),
  ], [m("2026-10-05"), m("2026-12-06")]);
  const r = map.get("rami")!;
  assert.equal(r.active?.id, "new");
  assert.equal(r.active?.left, 1);
  assert.deepEqual(r.all.map((x) => x.id), ["new", "old"]);
  assert.equal(r.all[1].left, 0);
});
