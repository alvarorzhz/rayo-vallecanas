/**
 * 4.46.4 · session_bundle(): la sesión en una sola consulta.
 * Los permisos que devuelve tienen que ser exactamente los de my_permissions (user_has_perm)
 * para cada tipo de perfil: superadmin, gestor, jugador, perfiles a medida, permisos sueltos
 * de una persona y cuentas deshabilitadas.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { admin, as, ok, URL_, type Who } from "./helpers.ts";

type PermRow = { module: string; can_read: boolean; can_create: boolean; can_update: boolean; can_delete: boolean };
type Bundle = { alive: boolean; profile: Record<string, unknown> | null; perms: PermRow[]; settings: Record<string, unknown> | null };

const norm = (rows: PermRow[]) =>
  rows
    .map((r) => ({ module: r.module, can_read: Boolean(r.can_read), can_create: Boolean(r.can_create), can_update: Boolean(r.can_update), can_delete: Boolean(r.can_delete) }))
    .sort((a, b) => a.module.localeCompare(b.module));

async function compare(db: SupabaseClient, label: string) {
  const [b, old] = await Promise.all([db.rpc("session_bundle"), db.rpc("my_permissions")]);
  const bundle = ok(b) as unknown as Bundle;
  assert.equal(bundle.alive, true, `${label}: sesión viva`);
  assert.deepEqual(norm(bundle.perms), norm(ok(old) as unknown as PermRow[]), `${label}: mismos permisos que my_permissions`);
  return bundle;
}

const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const email = `bundle${tag}@rayo.test`;
let uid = "";
const roleIds: string[] = [];
after(async () => {
  if (uid) await admin.auth.admin.deleteUser(uid);
  for (const id of roleIds) await admin.from("custom_roles").delete().eq("id", id);
});

describe("session_bundle", () => {
  test("da los mismos permisos que antes a las personas de ejemplo", async () => {
    for (const who of ["superadmin", "gestor", "dani", "javi"] as Who[]) {
      const { db, id } = await as(who);
      const b = await compare(db, who);
      const prof = ok(await admin.from("profiles").select("id, full_name, role, active, must_change_password").eq("id", id).single()) as Record<string, unknown>;
      for (const k of Object.keys(prof)) assert.equal(b.profile?.[k], prof[k], `${who}: ${k} del perfil`);
      const set = ok(await db.from("app_settings").select("*").single()) as Record<string, unknown>;
      assert.deepEqual(b.settings, set, `${who}: mandos de la app`);
    }
  });

  test("y en todos los casos raros: perfil a medida, permisos sueltos y cuenta deshabilitada", async () => {
    const { data, error } = await admin.auth.admin.createUser({ email, password: "Bundle1234!", email_confirm: true, user_metadata: { full_name: `Bundle ${tag}` } });
    if (error) throw error;
    uid = data.user.id;
    const db = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const si = await db.auth.signInWithPassword({ email, password: "Bundle1234!" });
    if (si.error) throw si.error;
    // Perfil y acceso los cambia el superadministrador (como en la app); el resto, la clave de servicio
    const sup = (await as("superadmin")).db;
    const setProfile = async (patch: Record<string, unknown>) => ok(await sup.from("profiles").update(patch).eq("id", uid));
    ok(await admin.from("profiles").update({ must_change_password: false }).eq("id", uid));

    await setProfile({ role: "player" });
    await compare(db, "jugador nuevo");

    await setProfile({ role: "admin" });
    await compare(db, "gestor nuevo");

    // Perfil a medida con permisos solo para algunos apartados (el resto, nada)
    const role = ok(await admin.from("custom_roles").insert({ name: `Prueba ${tag}`.slice(0, 40), base: "admin" }).select("id").single()) as { id: string };
    const roleId = role.id;
    roleIds.push(roleId);
    ok(await admin.from("custom_role_permissions").delete().eq("role_id", roleId));
    ok(await admin.from("custom_role_permissions").insert([
      { role_id: roleId, module: "news", can_read: true, can_create: true, can_update: false, can_delete: false },
      { role_id: roleId, module: "finances", can_read: true, can_create: false, can_update: false, can_delete: false },
      { role_id: roleId, module: "audit", can_read: true, can_create: true, can_update: true, can_delete: true },
    ]));
    await setProfile({ role: "admin", custom_role_id: roleId });
    const b = await compare(db, "gestor a medida");
    assert.equal(b.profile?.custom_role_name, `Prueba ${tag}`.slice(0, 40), "trae el nombre del perfil a medida");

    const prole = ok(await admin.from("custom_roles").insert({ name: `Jugador ${tag}`.slice(0, 40), base: "player" }).select("id").single()) as { id: string };
    roleIds.push(prole.id);
    ok(await admin.from("custom_role_permissions").delete().eq("role_id", prole.id));
    ok(await admin.from("custom_role_permissions").insert([
      { role_id: prole.id, module: "news", can_read: true, can_create: true, can_update: false, can_delete: false },
      { role_id: prole.id, module: "finances", can_read: true, can_create: true, can_update: true, can_delete: true },
      { role_id: prole.id, module: "audit", can_read: true, can_create: true, can_update: true, can_delete: true },
    ]));
    await setProfile({ role: "player", custom_role_id: prole.id });
    await compare(db, "jugador a medida (finanzas y auditoría siguen cerradas)");

    // Permisos sueltos de la persona: mandan sobre los del perfil
    ok(await admin.from("user_permissions").insert([
      { user_id: uid, module: "matches", can_read: true, can_create: true, can_update: true, can_delete: false },
      { user_id: uid, module: "news", can_read: false, can_create: false, can_update: false, can_delete: false },
      { user_id: uid, module: "sponsors", can_read: true, can_create: true, can_update: true, can_delete: true },
    ]));
    await compare(db, "jugador a medida con permisos sueltos");
    await setProfile({ role: "admin", custom_role_id: null });
    await compare(db, "gestor con permisos sueltos");

    await setProfile({ role: "superadmin" });
    await compare(db, "superadmin con permisos sueltos");

    await setProfile({ role: "admin", active: false });
    const off = await compare(db, "cuenta deshabilitada");
    assert.equal(off.profile?.active, false);
    assert.ok(off.perms.every((p) => !p.can_read && !p.can_create && !p.can_update && !p.can_delete), "deshabilitada: ningún permiso");
  });

  test("sin sesión no devuelve nada", async () => {
    const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const r = await anon.rpc("session_bundle");
    assert.ok(r.error, "sin sesión no se puede llamar");
  });

  test("si un superadministrador cerró la sesión, dice que no está viva", async () => {
    const { data, error } = await admin.auth.admin.createUser({ email: `cerrada${tag}@rayo.test`, password: "Bundle1234!", email_confirm: true, user_metadata: { full_name: `Cerrada ${tag}` } });
    if (error) throw error;
    const db = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const si = await db.auth.signInWithPassword({ email: `cerrada${tag}@rayo.test`, password: "Bundle1234!" });
    if (si.error) throw si.error;
    assert.equal((ok(await db.rpc("session_bundle")) as Bundle).alive, true);
    await admin.auth.admin.signOut(si.data.session!.access_token, "global");
    assert.deepEqual(ok(await db.rpc("session_bundle")), { alive: false });
    await admin.auth.admin.deleteUser(data.user.id);
  });
});
