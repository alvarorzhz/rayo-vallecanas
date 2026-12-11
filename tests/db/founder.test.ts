/**
 * 4.61.0 · El impulsor del club (profiles.is_founder): superadministrador que nadie puede quitar.
 * Se crea uno nuevo para la prueba y al final se le quita la marca con la clave de servicio.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { admin, as, ok, rejects, URL_ } from "./helpers.ts";

const PASSWORD = "Impulso1234!";
let founder: { id: string; own: SupabaseClient };

describe("impulsor del club", () => {
  before(async () => {
    const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const email = `impulsor${tag}@rayo.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `Impulsor ${tag}` } });
    if (error) throw error;
    const id = data.user.id;
    // Si quedó otro de una prueba anterior, fuera (solo puede haber uno)
    ok(await admin.from("profiles").update({ is_founder: false }).eq("is_founder", true));
    const superadmin = await as("superadmin");
    ok(await superadmin.db.from("profiles").update({ role: "superadmin" }).eq("id", id));
    ok(await admin.from("profiles").update({ is_founder: true }).eq("id", id));
    const own = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: e } = await own.auth.signInWithPassword({ email, password: PASSWORD });
    if (e) throw e;
    founder = { id, own };
  });

  after(async () => {
    ok(await admin.from("profiles").update({ is_founder: false }).eq("id", founder.id));
    ok(await (await as("superadmin")).db.from("profiles").update({ active: false }).eq("id", founder.id));
  });

  test("otro superadministrador no le quita el perfil, el acceso, los permisos ni le da de baja", async () => {
    const superadmin = await as("superadmin");
    await rejects(superadmin.db.from("profiles").update({ role: "admin" }).eq("id", founder.id), /impulsor del club/);
    await rejects(superadmin.db.from("profiles").update({ active: false }).eq("id", founder.id), /impulsor del club/);
    await rejects(superadmin.db.from("profiles").update({ full_name: "Otro" }).eq("id", founder.id), /impulsor del club/);
    await rejects(superadmin.db.rpc("remove_member", { p_uid: founder.id }), /impulsor del club/);
    await rejects(superadmin.db.from("user_permissions").insert({ user_id: founder.id, module: "finances", can_read: false }), /impulsor del club/);
    const p = ok(await admin.from("profiles").select("role, active, full_name, removed_at").eq("id", founder.id).single()) as { role: string; active: boolean; removed_at: string | null };
    assert.equal(p.role, "superadmin");
    assert.equal(p.active, true);
    assert.equal(p.removed_at, null);
  });

  test("un gestor tampoco", async () => {
    const gestor = await as("gestor");
    const r = await gestor.db.from("profiles").update({ role: "player" }).eq("id", founder.id).select("id");
    // O lo para la base de datos o no le deja ni ver la fila: en ningún caso cambia
    assert.ok(r.error || !r.data?.length);
    const p = ok(await admin.from("profiles").select("role").eq("id", founder.id).single()) as { role: string };
    assert.equal(p.role, "superadmin");
  });

  test("él cambia su nombre, pero no se quita a sí mismo", async () => {
    ok(await founder.own.from("profiles").update({ phone: "600999888" }).eq("id", founder.id));
    await rejects(founder.own.from("profiles").update({ role: "admin" }).eq("id", founder.id), /impulsor del club/);
    await rejects(founder.own.from("profiles").update({ is_founder: false }).eq("id", founder.id), /no se cambia desde la app/);
  });

  test("nadie se pone la insignia desde la app, y solo hay uno", async () => {
    const superadmin = await as("superadmin");
    await rejects(superadmin.db.from("profiles").update({ is_founder: true }).eq("id", superadmin.id), /no se cambia desde la app/);
    const r = await admin.from("profiles").update({ is_founder: true }).eq("id", superadmin.id);
    assert.ok(r.error, "el índice único no deja dos impulsores");
  });

  test("todo el equipo sabe quién es (club_founder)", async () => {
    const dani = await as("dani");
    const r = ok(await dani.db.rpc("club_founder"));
    assert.equal(r, founder.id);
    const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const a = await anon.rpc("club_founder");
    assert.ok(a.error || a.data === null, "sin sesión no lo dice");
  });
});
