import Link from "next/link";
import { KeyRound, MessageCircle, SlidersHorizontal, UserPlus } from "lucide-react";
import { matchesWordsOrNumber, searchWords } from "@/lib/comun/search";
import { seasonOf } from "@/lib/comun/season";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchProfileDefs, profileKey, type Base } from "@/lib/sistema/roles";
import { groupPeople, inFilter, peopleFilters, pickFilter } from "@/lib/sistema/people";
import { Avatar } from "@/components/avatar";
import { PageHeader } from "@/components/ui";
import { ViewTabs } from "@/components/view-tabs";
import { bandOf } from "@/components/admin-office";
import { InviteForm } from "@/components/admin-forms";
import { FounderBadge } from "@/components/founder-badge";
import { inviteUser } from "./actions";
import { SearchToggle } from "@/components/search-toggle";
import { madridFormat } from "@/lib/comun/dates";
import { phoneE164, ultimaConexion } from "@/lib/comun/format";

export const metadata = { title: "Usuarios" };

type Squad = { number: number | null; status: string; player: { id: string; first_name: string; last_name: string | null; nickname: string | null; user_id: string | null } };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string }> }) {
  const s = await requirePerm("users", "read");
  const isSuper = s.profile.role === "superadmin";
  const supabase = await createClient();
  const sp = await searchParams;
  // 4.63.0 · Buscador: nombre, apodo, dorsal, correo, teléfono, perfil o nº de ficha, sin tildes ni mayúsculas
  const q = (sp.q ?? "").trim().slice(0, 60);
  const words = searchWords(q);
  const [{ data: users }, defs, { data: squadRows }, { data: customRows }, { data: seen }] = await Promise.all([
    // 4.45.0 · Sin los vendedores sin acceso de Sorteos (un bar patrocinador…): no son usuarios de la app
    supabase.from("profiles").select("id, full_name, email, phone, role, custom_role_id, active, avatar_url, created_at, removed_at, is_founder, must_change_password").or("email.is.null,email.not.like.*@externos.invalid"),
    fetchProfileDefs(supabase),
    // Dorsal y apodo de esta temporada, y quién de la plantilla no tiene usuario todavía
    supabase.from("squad_members").select("number, status, player:players!inner(id, first_name, last_name, nickname, user_id)").eq("season", seasonOf()),
    supabase.from("user_permissions").select("user_id"),
    // 5.34.0 · La última conexión solo la ve el superadministrador (también en la base de datos)
    isSuper ? supabase.from("user_activity").select("user_id, last_seen_at") : Promise.resolve({ data: null }),
  ]);
  const squad = (squadRows ?? []) as unknown as Squad[];
  const shirts = new Map(squad.filter((m) => m.player.user_id).map((m) => [m.player.user_id!, m]));
  const customized = new Set((customRows ?? []).map((c) => c.user_id));
  const lastSeen = new Map((seen ?? []).map((a) => [a.user_id, a.last_seen_at as string]));
  const byKey = new Map(defs.map((d) => [d.key, d]));
  // 4.20.2 · Nº de ficha por orden de alta: no cambia al dar de alta a otra persona
  // 4.20.4 · Y la lista sale en ese mismo orden, de la ficha 001 en adelante
  const ordered = [...(users ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const fileNo = new Map(ordered.map((u, i) => [u.id, String(i + 1).padStart(3, "0")]));
  const found = (u: (typeof ordered)[number]) => {
    const shirt = shirts.get(u.id);
    return matchesWordsOrNumber(words, shirt?.number, [u.full_name, shirt?.player.nickname, u.email, `ficha ${fileNo.get(u.id)}`, byKey.get(profileKey(u))?.name, u.active ? "" : "sin acceso"], [u.phone]);
  };
  const everyone = ordered.filter((u) => !u.removed_at).map((u) => {
    const def = byKey.get(profileKey(u));
    return { ...u, def, base: (def?.base ?? u.role) as Base, provisional: u.must_change_password as boolean, customized: customized.has(u.id) };
  });
  // 5.34.0 · Al buscar se mira en todos; los filtros son para repasar la lista entera
  const filter = words.length ? "todos" : pickFilter(sp.ver, everyone);
  const current = everyone.filter((u) => found(u) && inFilter(u, filter));
  // 4.30.7 · Los dados de baja (datos borrados) van aparte, al final, con su nº de ficha de siempre
  const gone = ordered.filter((u) => u.removed_at && found(u));
  const canCreate = s.can("users", "create");
  const without = canCreate && !words.length && filter === "todos"
    ? squad.filter((m) => !m.player.user_id && m.status !== "left").sort((a, b) => (a.number ?? 999) - (b.number ?? 999)) : [];
  const profiles = defs.filter((d) => d.key !== "superadmin" || isSuper)
    .map(({ key, name, base, perms }) => ({ key, name, base, perms }));

  return (
    <>
      <PageHeader title="Usuarios" subtitle="Quién entra en la app y qué puede hacer cada uno." />
      {/* 5.26.0 · Primero las personas: el alta va plegada tras su botón */}
      {canCreate && (
        <details className="group mb-5">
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
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-base">Fichero del club <span className="text-sm font-semibold text-negro/65">· {everyone.length} {everyone.length === 1 ? "persona" : "personas"}</span></h2>
        <SearchToggle action="/admin/usuarios" value={q} label="Buscar persona" placeholder="Buscar nombre, apodo, dorsal, teléfono…" clearHref="/admin/usuarios" />
      </div>
      {words.length > 0 ? (
        <p className="mb-3 text-sm text-negro/65" aria-live="polite">
          {current.length + gone.length === 1 ? "1 persona" : `${current.length + gone.length} personas`} ·{" "}
          <Link href="/admin/usuarios" className="font-semibold text-rojo">Quitar búsqueda</Link>
        </p>
      ) : (
        <ViewTabs label="Filtrar personas" replace className="mb-4 w-full sm:w-max"
          items={peopleFilters(everyone).map((f) => ({
            key: f.key, on: f.key === filter, href: f.key === "todos" ? "/admin/usuarios" : `/admin/usuarios?ver=${f.key}`,
            label: <>{f.label} <span className="tabular-nums opacity-70">{f.count}</span></>,
          }))} />
      )}

      {/* 5.34.0 · De la plantilla, quién no puede entrar todavía en la app */}
      {without.length > 0 && (
        <details className="group mb-4 rounded-2xl bg-dorado/15 px-4 py-3 ring-1 ring-dorado/50">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{without.length === 1 ? "1 jugador de la plantilla no tiene usuario" : `${without.length} jugadores de la plantilla no tienen usuario`}</span>
            <span className="shrink-0 font-bold text-rojo group-open:hidden">Ver quiénes</span>
            <span className="hidden shrink-0 font-bold text-rojo group-open:inline">Ocultar</span>
          </summary>
          <p className="mt-2 text-sm text-negro/70">Toca un nombre para crearle el acceso desde su ficha, o para unirla con su usuario si ya lo tiene.</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {without.map((m) => (
              <li key={m.player.id}>
                <Link href={`/plantilla/${m.player.id}?acceso=1#acceso`} prefetch={false}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-3 text-sm font-bold ring-1 ring-black/10 hover:text-rojo hover:ring-rojo/40">
                  {m.number !== null && <span className="sport tabular-nums text-rojo">{m.number}</span>}
                  {[m.player.first_name, m.player.last_name].filter(Boolean).join(" ")}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* 5.34.0 · El fichero, por grupos y en filas: cabe el doble de gente en la pantalla */}
      <div className="stagger space-y-5">
        {groupPeople(current).map((g) => (
          <section key={g.key} aria-labelledby={`grupo-${g.key}`}>
            <h3 id={`grupo-${g.key}`} className="mb-2 sport flex items-baseline gap-2 text-xl font-black leading-none">{g.title} <span className="font-sans text-sm font-semibold not-italic tabular-nums text-negro/65">{g.people.length}</span></h3>
            <ul className="card grid gap-px overflow-hidden bg-black/5 p-0 sm:p-0 lg:grid-cols-2">
              {g.people.map((u) => {
                const shirt = shirts.get(u.id);
                const phone = phoneE164(u.phone);
                const special = u.def?.custom || u.base !== "player";
                return (
                  <li key={u.id} className="group relative flex min-h-16 items-center gap-3 bg-white py-2.5 pl-4 pr-3 transition last:lg:odd:col-span-2 hover:bg-gris">
                    <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${bandOf(u.base).split(" ")[0]}`} />
                    <span className="relative shrink-0">
                      <Avatar name={u.full_name} url={u.avatar_url} size={44} className={u.active ? "" : "opacity-40 grayscale"} />
                      {shirt?.number != null && (
                        <span title={`Dorsal ${shirt.number}`} className="sport absolute -bottom-1 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-negro px-1 text-[11px] font-black leading-none text-white ring-2 ring-white">
                          <span className="sr-only">Dorsal </span>{shirt.number}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/usuarios/${u.id}`} className="block truncate font-bold after:absolute after:inset-0 group-hover:text-rojo">{u.full_name}</Link>
                      <p className="truncate text-xs text-negro/65">
                        Ficha {fileNo.get(u.id)}
                        {isSuper ? <> · {lastSeen.has(u.id) ? `Última vez: ${ultimaConexion(lastSeen.get(u.id)).toLowerCase()}` : "Sin conexiones"}</> : u.email && <> · {u.email}</>}
                      </p>
                      {(special || u.is_founder || u.customized || (u.provisional && u.active)) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {u.is_founder && <FounderBadge />}
                          {special && <span className={`badge ${bandOf(u.base)}`}>{u.def?.name ?? u.role}</span>}
                          {u.customized && <span className="badge gap-1 bg-gris"><SlidersHorizontal size={11} aria-hidden /> A medida</span>}
                          {u.provisional && u.active && <span className="badge gap-1 bg-dorado/25"><KeyRound size={11} aria-hidden /> Contraseña provisional</span>}
                        </div>
                      )}
                    </div>
                    {phone && (
                      <a href={`https://api.whatsapp.com/send?phone=${phone}`} target="_blank" rel="noopener" aria-label={`Escribir por WhatsApp a ${u.full_name}`}
                        className="relative z-[1] grid h-11 w-11 shrink-0 place-items-center rounded-full text-green-700 transition hover:bg-green-50 active:scale-90">
                        <MessageCircle size={20} aria-hidden />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {gone.length > 0 && filter === "todos" && (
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
                      Ficha {fileNo.get(u.id)} · baja el {madridFormat({ day: "numeric", month: "short", year: "numeric" }).format(new Date(u.removed_at!))}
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
