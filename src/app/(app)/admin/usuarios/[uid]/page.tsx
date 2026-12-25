import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { Avatar } from "@/components/avatar";
import { bandOf } from "@/components/admin-office";
import { RemoveMemberForm, ResetPasswordForm, UserEditForm } from "@/components/admin-forms";
import { removeMember, resetPassword, setUserAccess, updateUser } from "../actions";
import { KeyRound, Lock, LockOpen, MessageCircle, Phone, Shirt, UserX } from "lucide-react";
import Link from "next/link";
import { seasonOf } from "@/lib/comun/season";
import { phoneE164, ultimaConexion } from "@/lib/comun/format";
import { FounderBadge } from "@/components/founder-badge";
import { EDITABLE_MODULES, fetchProfileDefs, profileKey } from "@/lib/sistema/roles";
import { madridFormat } from "@/lib/comun/dates";

export const metadata = { title: "Usuario" };

export default async function UserPage({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params;
  const s = await requirePerm("users", "read");
  const supabase = await createClient();
  const isSuper = s.profile.role === "superadmin";
  const [{ data: profile }, defs, { data: userPerms }, { data: player }, { data: seen }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).single(),
    fetchProfileDefs(supabase),
    supabase.from("user_permissions").select("*").eq("user_id", uid),
    supabase.from("players").select("id, squad_members(number, season)").eq("user_id", uid).limit(1).maybeSingle(),
    isSuper ? supabase.from("user_activity").select("last_seen_at").eq("user_id", uid).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!profile) notFound();
  const number = (player?.squad_members as { number: number | null; season: string }[] | undefined)?.find((m) => m.season === seasonOf())?.number;
  const phone = phoneE164(profile.phone);
  const removed = Boolean(profile.removed_at);
  // 4.46.1 · A un gestor solo lo cambia el superadministrador, y nadie salvo él se cambia a sí mismo el perfil o los permisos
  const lockedForMe = !isSuper && (profile.role === "admin" || profile.role === "superadmin" || uid === s.user.id);
  // 4.61.0 · Al impulsor del club no lo toca nadie (ni él mismo aquí: su nombre y foto, en Mi perfil)
  const founder = Boolean(profile.is_founder);
  const canEdit = !removed && s.can("users", "update") && !lockedForMe && !founder;
  // 4.30.7 · Dar de baja borrando sus datos: quien puede borrar usuarios (de serie, solo el superadmin)
  const canRemove = canEdit && s.can("users", "delete") && uid !== s.user.id;
  const def = defs.find((d) => d.key === profileKey(profile));
  const band = bandOf(def?.base ?? profile.role);
  const profiles = defs.filter((d) => d.key !== "superadmin" || isSuper || profile.role === "superadmin")
    .map(({ key, name, base, perms }) => ({ key, name, base, perms }));

  return (
    <>
      <PageHeader title={profile.full_name} subtitle={removed ? "Dado de baja" : profile.email} back={{ href: "/admin/usuarios", label: "Usuarios" }} />
      {/* Carnet del club, con el sello del acceso (vuelve a caer cada vez que cambia) */}
      <section className="card carnet mb-4 flex items-stretch overflow-hidden p-0 sm:p-0">
        <span aria-hidden className={`w-2.5 shrink-0 ${band.split(" ")[0]}`} />
        <div className="relative flex min-w-0 flex-1 items-center gap-4 p-4 pb-12 sm:p-5 sm:pb-5 sm:pr-48">
          <Avatar name={profile.full_name} url={profile.avatar_url} size={76} className={profile.active ? "" : "opacity-50 grayscale"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${band}`}>{def?.name ?? profile.role}</span>
              {(userPerms ?? []).length > 0 && <span className="badge bg-gris">Permisos a medida</span>}
              {profile.must_change_password && profile.active && <span className="badge gap-1 bg-dorado/25"><KeyRound size={11} aria-hidden /> Contraseña provisional</span>}
            </div>
            {profile.phone && <p className="mt-1.5 text-sm font-semibold">{profile.phone}</p>}
            {isSuper && !removed && <p className="mt-1 text-xs text-negro/65">Última conexión: {seen ? ultimaConexion(seen.last_seen_at) : "ninguna todavía"}</p>}
            {founder && <FounderBadge full className="mt-2.5" />}
          </div>
          <span key={String(profile.active)} className={`ink-stamp absolute bottom-3 right-4 text-sm sm:bottom-auto sm:top-1/2 sm:-mt-3.5 ${profile.active ? "text-green-700" : "text-rojo"}`}>
            {removed ? <><UserX size={14} /> De baja</> : profile.active ? <><LockOpen size={14} /> Acceso habilitado</> : <><Lock size={14} /> Sin acceso</>}
          </span>
        </div>
      </section>
      {/* 5.34.0 · Lo que más se hace con una persona, a un toque */}
      {!removed && (phone || player) && (
        <div className="mb-4 flex flex-wrap gap-2">
          {phone && <a href={`https://api.whatsapp.com/send?phone=${phone}`} target="_blank" rel="noopener" className="btn-ghost"><MessageCircle size={16} className="text-green-700" aria-hidden /> WhatsApp</a>}
          {phone && <a href={`tel:+${phone}`} className="btn-ghost"><Phone size={16} aria-hidden /> Llamar</a>}
          {player && s.can("squad") && <Link href={`/plantilla/${player.id}`} className="btn-ghost"><Shirt size={16} aria-hidden /> Ficha de jugador{number != null && ` · ${number}`}</Link>}
        </div>
      )}
      {removed ? (
        <section className="card mb-6 ring-2 ring-rojo/40">
          <h2 className="flex items-center gap-2"><UserX size={18} className="text-rojo" /> Dado de baja</h2>
          <p className="mt-1 text-sm text-negro/60">
            El {madridFormat({ day: "numeric", month: "long", year: "numeric" }).format(new Date(profile.removed_at))} se le dio de baja
            y se borraron sus datos personales y su cuenta de acceso. Sus ventas, cobros y apuntes siguen ahí a nombre de «Antiguo miembro».
            Si vuelve, dale de alta de nuevo.
          </p>
        </section>
      ) : (
        <>
      <section className={`card mb-6 flex flex-wrap items-center justify-between gap-4 ${profile.active ? "" : "ring-2 ring-rojo/40"}`}>
        <div className="min-w-0">
          <h2 className="flex items-center gap-2">
            {profile.active ? <LockOpen size={18} className="text-green-700" /> : <Lock size={18} className="text-rojo" />}
            Acceso a la app: {profile.active ? "habilitado" : "deshabilitado"}
          </h2>
          <p className="mt-1 text-sm text-negro/60">
            {profile.active
              ? "Si lo deshabilitas, no podrá entrar hasta que lo vuelvas a habilitar. No se borra nada."
              : "No puede entrar en la app. Sus ventas y datos se conservan. Habilítalo cuando quieras que vuelva a tener acceso."}
          </p>
        </div>
        {canEdit && uid !== s.user.id && (
          <form action={setUserAccess.bind(null, uid, !profile.active)}>
            <button className={profile.active ? "btn-dark" : "btn-primary"}>
              {profile.active ? <><Lock size={16} /> Deshabilitar acceso</> : <><LockOpen size={16} /> Habilitar acceso</>}
            </button>
          </form>
        )}
        {founder ? (
          <p className="text-xs text-negro/65">Es el impulsor del club: nadie puede quitarle de superadministrador, cambiar su acceso, sus permisos o su contraseña, ni darle de baja.{uid === s.user.id && " Tu nombre, teléfono y foto se cambian en Mi perfil."}</p>
        ) : uid === s.user.id && <p className="text-xs text-negro/65">Es tu propio usuario: no puedes deshabilitarlo.</p>}
        {!removed && !founder && uid !== s.user.id && lockedForMe && s.can("users", "update") && (
          <p className="text-xs text-negro/65">Solo un superadministrador puede cambiar el perfil, el acceso o la contraseña de {profile.role === "admin" ? "un gestor" : "un superadministrador"}.</p>
        )}
        {canEdit && uid !== s.user.id && profile.active && (
          <div className="basis-full halfway pt-4">
            <p className="mb-2 text-sm text-negro/60">¿Ha olvidado su contraseña? Crea una provisional y mándasela por WhatsApp.</p>
            <ResetPasswordForm action={resetPassword.bind(null, uid)} />
          </div>
        )}
      </section>
      <UserEditForm
        action={updateUser.bind(null, uid)}
        profile={profile}
        profiles={profiles}
        modules={EDITABLE_MODULES}
        userPerms={userPerms ?? []}
        canEdit={canEdit}
        self={uid === s.user.id}
      />
      {canRemove && (
        <section className="mt-8 border-t border-black/10 pt-5">
          <h2 className="mb-1 font-bold">Dar de baja</h2>
          <p className="mb-3 text-sm text-negro/65">¿Se ha ido del club y no va a volver? Puedes darle de baja y borrar sus datos personales.</p>
          <RemoveMemberForm action={removeMember.bind(null, uid)} name={profile.full_name} />
        </section>
      )}
        </>
      )}
    </>
  );
}
