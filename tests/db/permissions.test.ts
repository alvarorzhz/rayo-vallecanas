/**
 * 4.46.1 · Permisos (auditoría de seguridad del 2026-12-02): a un gestor solo lo cambia el
 * superadministrador, nadie se cambia a sí mismo perfil/acceso/permisos, datos de la cuenta que
 * solo toca el servidor, log_export con permiso y tope, y la lista de personas para jugadores.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects } from "./helpers.ts";

const created: string[] = [];
// Se borran al acabar: otras pruebas cuentan las personas de los datos de ejemplo
after(async () => {
  for (const id of created) await admin.auth.admin.deleteUser(id);
});

/** Una cuenta nueva con el perfil que se pida (para no tocar a las de los datos de ejemplo). */
async function account(role: "admin" | "player", active = true) {
  const t = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const { data, error } = await admin.auth.admin.createUser({ email: `perm${t}@rayo.test`, password: "Perm1234!x", email_confirm: true, user_metadata: { full_name: `Perm ${t}` } });
  if (error) throw error;
  created.push(data.user.id);
  // El perfil y el acceso los cambia alguien con permiso (como en la app), aquí el superadmin
  const { db: su } = await as("superadmin");
  if (role !== "player" || !active) ok(await su.from("profiles").update({ role, active }).eq("id", data.user.id));
  return data.user.id;
}

describe("4.46.1 · un gestor no toca a otro gestor", () => {
  test("no le cambia el perfil ni el acceso ni sus permisos a medida", async () => {
    const other = await account("admin");
    const { db } = await as("gestor");
    await rejects(db.from("profiles").update({ active: false }).eq("id", other), /superadministrador/);
    await rejects(db.from("profiles").update({ role: "player" }).eq("id", other), /superadministrador/);
    await rejects(db.from("user_permissions").insert({ user_id: other, module: "finances", can_read: false }), /row-level security/);
    await rejects(db.rpc("remove_member", { p_uid: other }), /./);
    const row = ok(await admin.from("profiles").select("role, active").eq("id", other).single()) as { role: string; active: boolean };
    assert.deepEqual(row, { role: "admin", active: true });
  });

  test("a los jugadores los sigue gestionando", async () => {
    const p = await account("player");
    const { db } = await as("gestor");
    ok(await db.from("profiles").update({ active: false }).eq("id", p));
    ok(await db.from("profiles").update({ active: true }).eq("id", p));
    ok(await db.from("user_permissions").insert({ user_id: p, module: "news", can_read: true, can_create: true }));
    ok(await db.from("user_permissions").delete().eq("user_id", p).eq("module", "news"));
    // y puede hacerle gestor (alta de un gestor nuevo)
    ok(await db.from("profiles").update({ role: "admin" }).eq("id", p));
  });

  test("nadie salvo el superadmin se cambia a sí mismo perfil, acceso o permisos", async () => {
    const { db, id } = await as("gestor");
    await rejects(db.from("profiles").update({ role: "player" }).eq("id", id), /propio/);
    await rejects(db.from("user_permissions").insert({ user_id: id, module: "finances", can_read: true }), /row-level security/);
    const { db: su } = await as("superadmin");
    const other = await account("admin");
    ok(await su.from("profiles").update({ active: false }).eq("id", other));
    ok(await su.from("user_permissions").insert({ user_id: other, module: "news", can_read: true }));
  });
});

describe("4.46.1 · datos de la cuenta que solo cambia el servidor", () => {
  test("un jugador no se quita «debe cambiar la contraseña» ni cambia su email o la baja", async () => {
    const { db, id } = await as("dani");
    await rejects(db.from("profiles").update({ must_change_password: true }).eq("id", id), /no se puede cambiar/);
    await rejects(db.from("profiles").update({ email: "otro@rayo.test" }).eq("id", id), /no se puede cambiar/);
    await rejects(db.from("profiles").update({ removed_at: new Date().toISOString() }).eq("id", id), /no se puede cambiar/);
    // lo suyo de siempre, sí
    ok(await db.from("profiles").update({ notify_sales: true }).eq("id", id));
  });

  test("con la clave de servicio, sí", async () => {
    const p = await account("player");
    ok(await admin.from("profiles").update({ must_change_password: true }).eq("id", p));
    ok(await admin.from("profiles").update({ must_change_password: false }).eq("id", p));
  });
});

describe("4.46.1 · log_export", () => {
  test("un jugador no puede apuntar exportaciones de Finanzas ni de otra cosa", async () => {
    const { db } = await as("dani");
    await rejects(db.rpc("log_export", { p_table: "finance_movements", p_record: "xlsx", p_data: {} }), /permiso/);
    await rejects(db.rpc("log_export", { p_table: "lo_que_sea", p_record: "x", p_data: {} }), /permiso/);
  });

  test("un gestor sí, pero con tope de tamaño", async () => {
    const { db } = await as("gestor");
    ok(await db.rpc("log_export", { p_table: "finance_movements", p_record: "xlsx", p_data: { rows: 3 } }));
    await rejects(db.rpc("log_export", { p_table: "squad_members", p_record: "xlsx", p_data: { x: "a".repeat(6000) } }), /grande/);
  });
});

describe("4.46.1 · lista de personas", () => {
  test("un jugador no ve las cuentas deshabilitadas ni el perfil de cada uno", async () => {
    const off = await account("player", false);
    const { db, id } = await as("dani");
    const rows = ok(await db.from("member_directory").select("id, role, active")) as { id: string; role: string | null; active: boolean }[];
    assert.ok(!rows.some((r) => r.id === off), "la cuenta deshabilitada no sale");
    assert.ok(rows.every((r) => r.role === null), "sin perfil");
    assert.ok(rows.some((r) => r.id === id), "se ve a sí mismo");
  });

  test("un gestor lo ve todo, como antes", async () => {
    const off = await account("player", false);
    const { db } = await as("gestor");
    const rows = ok(await db.from("member_directory").select("id, role")) as { id: string; role: string | null }[];
    assert.ok(rows.some((r) => r.id === off && r.role === "player"));
  });
});
