import Link from "next/link";
import { UserPlus } from "lucide-react";
import { matchesWordsOrNumber, searchWords } from "@/lib/comun/search";
import { seasonOf } from "@/lib/comun/season";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchProfileDefs, profileKey } from "@/lib/sistema/roles";
import { Avatar } from "@/components/avatar";
import { PageHeader } from "@/components/ui";
import { bandOf } from "@/components/admin-office";
import { InviteForm } from "@/components/admin-forms";
import { FounderBadge } from "@/components/founder-badge";
import { inviteUser } from "./actions";
import { SearchToggle } from "@/components/search-toggle";
import { madridFormat } from "@/lib/comun/dates";

export const metadata = { title: "Usuarios" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requirePerm("users", "read");
  const supabase = await createClient();
  // 4.63.0 · Buscador: nombre, apodo, dorsal, correo, teléfono, perfil o nº de ficha, sin tildes ni mayúsculas
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const words = searchWords(q);
  const [{ data: users }, defs, shirts] = await Promise.all([
    // 4.45.0 · Sin los vendedores sin acceso de Sorteos (un bar patrocinador…): no son usuarios de la app
    supabase.from("profiles").select("id, full_name, email, phone, role, custom_role_id, active, avatar_url, created_at, removed_at, is_founder").or("email.is.null,email.not.like.*@externos.invalid"),
    fetchProfileDefs(supabase),
    // Apodo y dorsal de esta temporada de quien tiene ficha de jugador (solo al buscar: la lista normal no los usa)
    words.length
      ? supabase.from("squad_members_full").select("number, player:players!inner(user_id, nickname)").eq("season", seasonOf())
        .then((r) => new Map(((r.data ?? []) as unknown as { number: number | null; player: { user_id: string | null; nickname: string | null } }[])
          .filter((m) => m.player.user_id).map((m) => [m.player.user_id!, m])))
      : Promise.resolve(new Map<string, { number: number | null; player: { nickname: string | null } }>()),
  ]);
  const byKey = new Map(defs.map((d) => [d.key, d]));
  // 4.20.2 · Nº de ficha por orden de alta: no cambia al dar de alta a otra persona
  // 4.20.4 · Y la lista sale en ese mismo orden, de la ficha 001 en adelante
  const ordered = [...(users ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const fileNo = new Map(ordered.map((u, i) => [u.id, i + 1]));
  // 4.30.7 · Los dados de baja (datos borrados) van aparte, al final, con su nº de ficha de siempre
  const found = (u: (typeof ordered)[number]) => {
    const shirt = shirts.get(u.id);
    const ficha = String(fileNo.get(u.id) ?? 0).padStart(3, "0");
    return matchesWordsOrNumber(words, shirt?.number, [u.full_name, shirt?.player.nickname, u.email, `ficha ${ficha}`, byKey.get(profileKey(u))?.name, u.active ? "" : "sin acceso"], [u.phone]);
  };
  const current = ordered.filter((u) => !u.removed_at && found(u));
  const gone = ordered.filter((u) => u.removed_at && found(u));
  const profiles = defs.filter((d) => d.key !== "superadmin" || s.profile.role === "superadmin")
    .map(({ key, name, base, perms }) => ({ key, name, base, perms }));

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle="Quién entra en la app. Toca un carnet para cambiar su perfil, sus permisos o su acceso."
      />
      {/* 5.26.0 · Primero las personas: el alta va plegada tras su botón */}
      {s.can("users", "create") && (
        <details className="group mb-6">
          <summary className="btn-primary w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden">
            <UserPlus size={18} aria-hidden /> Dar de alta a alguien
          </summary>
          <section className="card mt-3">
            <h2 className="mb-3 font-bold">Nuevo carnet</h2>
            <InviteForm action={inviteUser} profiles={profiles} />
          </section>
        </details>
      )}
      {/* 4.70.0 · Lupa en vez de barra fija */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-base">Fichero del club <span className="text-sm font-semibold text-negro/55">· {current.length} {current.length === 1 ? "persona" : "personas"}</span></h2>
        <SearchToggle action="/admin/usuarios" value={q} label="Buscar persona" placeholder="Buscar nombre, apodo, dorsal, teléfono…" clearHref="/admin/usuarios" />
      </div>
      {words.length > 0 && (
        <p className="mb-3 text-sm text-negro/65" aria-live="polite">
          {current.length + gone.length === 1 ? "1 persona" : `${current.length + gone.length} personas`} ·{" "}
          <Link href="/admin/usuarios" className="font-semibold text-rojo">Quitar búsqueda</Link>
        </p>
      )}
      {/* Fichero de carnets del club: uno por persona */}
      <ul className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {current.map((u) => {
          const def = byKey.get(profileKey(u));
          return (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} className="card carnet group flex h-full items-stretch gap-0 overflow-hidden p-0 sm:p-0">
                <span aria-hidden className={`w-2 shrink-0 ${bandOf(def?.base ?? u.role).split(" ")[0]}`} />
                <div className="flex min-w-0 flex-1 items-center gap-3 p-3">
                  <Avatar name={u.full_name} url={u.avatar_url} size={48} className={u.active ? "" : "opacity-40 grayscale"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold group-hover:text-rojo">{u.full_name}</div>
                    <div className="truncate text-xs text-negro/65">{u.email}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {u.is_founder && <FounderBadge />}
                      <span className={`badge ${bandOf(def?.base ?? u.role)}`}>{def?.name ?? u.role}</span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-negro/60">Ficha nº {String(fileNo.get(u.id) ?? 0).padStart(3, "0")}</span>
                    </div>
                  </div>
                  {!u.active && <span className="ink-stamp shrink-0 text-xs text-rojo">Sin acceso</span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {gone.length > 0 && (
        <details className="mt-8" open={words.length > 0}>
          <summary className="cursor-pointer text-sm font-bold text-negro/60">Dados de baja ({gone.length})</summary>
          <p className="mt-1 text-xs text-negro/65">Sus datos personales se borraron. Sus ventas y apuntes siguen a nombre de «Antiguo miembro».</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {gone.map((u) => (
              <li key={u.id}>
                <Link href={`/admin/usuarios/${u.id}`} prefetch={false} className="card flex items-center gap-3 p-3 opacity-70 sm:p-3">
                  <Avatar name={u.full_name} url={null} size={36} className="grayscale" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{u.full_name}</div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-negro/40">
                      Ficha nº {String(fileNo.get(u.id) ?? 0).padStart(3, "0")} · baja el {madridFormat({ day: "numeric", month: "short", year: "numeric" }).format(new Date(u.removed_at!))}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
