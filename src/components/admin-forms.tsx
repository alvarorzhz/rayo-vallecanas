"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { phoneE164 } from "@/lib/comun/format";
import { MODULE_LABEL, PLAYER_BLOCKED } from "@/lib/sistema/roles";
import { accessLevel } from "@/lib/sistema/people";
import { confirmSubmit } from "@/components/confirm-dialog";
import { KeepForm } from "@/components/keep-form";

/** Perfil que se puede elegir para una persona (los de siempre y los creados a medida). */
export type ProfileOption = { key: string; name: string; base: string; perms: Record<string, Partial<Record<"read" | "create" | "update" | "delete", boolean>>> };

function ProfileOptions({ profiles }: { profiles: ProfileOption[] }) {
  const fixed = profiles.filter((p) => p.key === p.base);
  const custom = profiles.filter((p) => p.key !== p.base);
  return (
    <>
      {fixed.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
      {custom.length > 0 && (
        <optgroup label="Perfiles a medida">
          {custom.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </optgroup>
      )}
    </>
  );
}

type ActionState = { error?: string; ok?: string; password?: string; name?: string; phone?: string | null; email?: string } | undefined;
type A = (s: ActionState, f: FormData) => Promise<ActionState>;
type PermRow = { module: string; can_read: boolean; can_create: boolean; can_update: boolean; can_delete: boolean };
const ACTIONS = [["read", "Consultar"], ["create", "Crear"], ["update", "Modificar"], ["delete", "Eliminar"]] as const;

function accessMessage(s: NonNullable<ActionState>, url: string) {
  const first = (s.name ?? "").split(" ")[0];
  return `¡Hola, ${first}! 👋 Ya tienes acceso a la app del *Rayo Vallecañas* ⚡\n\n` +
    `Entra en ${url}\n📧 Usuario: ${s.email}\n🔑 Contraseña provisional: ${s.password}\n\n` +
    `Al entrar te pedirá que elijas tu propia contraseña. Te recomendamos instalar la app en la pantalla de inicio del móvil.`;
}

/** Datos de acceso recién creados, con botón para mandarlos por WhatsApp. */
export function AccessResult({ state, again }: { state: NonNullable<ActionState>; again: string }) {
  const [copied, setCopied] = useState(false);
  const text = accessMessage(state, window.location.origin);
  const phone = phoneE164(state.phone);
  return (
    <div className="space-y-3 rounded-2xl bg-green-50 p-4 text-sm text-green-900">
      <p className="font-bold">✅ {state.ok}</p>
      <p>Pásale estos datos para que entre. Solo se muestran ahora; si se pierden, genera otra contraseña desde su ficha.</p>
      <div className="rounded-xl bg-white p-3 font-mono text-negro ring-1 ring-black/10">
        <div>Usuario: <b>{state.email}</b></div>
        <div>Contraseña: <b>{state.password}</b></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="btn-primary" target="_blank" rel="noopener"
          href={`https://api.whatsapp.com/send?${phone ? `phone=${phone}&` : ""}text=${encodeURIComponent(text)}`}>
          Enviar por WhatsApp
        </a>
        <button type="button" className="btn-ghost"
          onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {})}>
          {copied ? "¡Copiado!" : "Copiar mensaje"}
        </button>
        <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>{again}</button>
      </div>
    </div>
  );
}

export function ResetPasswordForm({ action }: { action: A }) {
  const [state, formAction] = useActionState(action, undefined);
  if (state?.password) return <AccessResult state={state} again="Cerrar" />;
  return (
    <form action={formAction} className="space-y-2"
      onSubmit={(e) => confirmSubmit(e, "¿Crear una contraseña provisional nueva? La actual dejará de funcionar.")}>
      <SubmitButton className="btn-ghost" pendingText="Creando…">Nueva contraseña provisional</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function InviteForm({ action, profiles }: { action: A; profiles: ProfileOption[] }) {
  const [state, formAction] = useActionState(action, undefined);
  if (state?.password) return <AccessResult state={state} again="Dar de alta a otro" />;
  return (
    <KeepForm action={formAction} state={state} className="grid gap-3 sm:grid-cols-2">
      {/* 4.30.4 · Solo alta con contraseña provisional (la invitación por email se quitó: el correo gratuito manda muy pocos por hora) */}
      <p className="sm:col-span-2 text-sm text-negro/65">La app le crea una contraseña provisional y se la mandas por WhatsApp. Al entrar, elegirá la suya.</p>
      <input name="full_name" required className="input" placeholder="Nombre y apellidos" />
      <input name="email" type="email" required className="input" placeholder="Email" />
      <input name="phone" type="tel" className="input" placeholder="Teléfono (opcional)" />
      <select name="profile" className="input" defaultValue="player" aria-label="Perfil">
        <ProfileOptions profiles={profiles} />
      </select>
      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
        <FormMessage state={state} />
        <SubmitButton className="btn-primary" pendingText="Creando…">Dar de alta</SubmitButton>
      </div>
    </KeepForm>
  );
}

export function UserEditForm({
  action,
  profile,
  profiles,
  modules,
  userPerms,
  canEdit,
  self = false,
}: {
  action: A;
  profile: { full_name: string; email: string | null; phone: string | null; role: string; custom_role_id: string | null; active: boolean };
  profiles: ProfileOption[];
  modules: string[];
  userPerms: PermRow[];
  canEdit: boolean;
  /** 4.70.5 · Es tu propio usuario: puedes cambiar tu nombre y teléfono, pero no tu perfil ni tus permisos. */
  self?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [key, setKey] = useState(profile.custom_role_id ?? profile.role);
  const selected = profiles.find((p) => p.key === key);
  const role = selected?.base ?? profile.role;
  const [custom, setCustom] = useState<Record<string, boolean>>(Object.fromEntries(userPerms.map((p) => [p.module, true])));
  const base = (m: string): PermRow | undefined => {
    const p = selected?.perms[m];
    return p && { module: m, can_read: !!p.read, can_create: !!p.create, can_update: !!p.update, can_delete: !!p.delete };
  };

  return (
    <KeepForm action={formAction} state={state} className="space-y-6">
      <fieldset disabled={!canEdit} className="card grid gap-4 sm:grid-cols-2">
        <h2 className="font-bold sm:col-span-2">Datos</h2>
        <div>
          <label className="label" htmlFor="full_name">Nombre</label>
          <input id="full_name" name="full_name" defaultValue={profile.full_name} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Teléfono</label>
          <input id="phone" name="phone" defaultValue={profile.phone ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="profile">Perfil</label>
          <select id="profile" name="profile" value={key} onChange={(e) => setKey(e.target.value)} disabled={self} className="input">
            <ProfileOptions profiles={profiles} />
          </select>
          {self && <p className="mt-1 text-xs text-negro/65">Tu propio perfil no lo puedes cambiar: si hace falta, pídeselo a otro superadministrador.</p>}
        </div>
      </fieldset>

      <fieldset disabled={!canEdit || self} className="card">
        <h2 className="mb-1 font-bold">Permisos</h2>
        <p className="mb-4 text-sm text-negro/65">
          Tiene los de su perfil{selected ? ` (${selected.name})` : ""}. Marca «Personalizar» en un apartado para que esta persona pueda hacer más o menos que el resto.{" "}
          <Link href="/admin/perfiles" className="font-semibold text-rojo">¿Qué hace cada perfil?</Link>
        </p>
        {role === "player" && (
          <p className="mb-2 text-xs text-negro/65">Los jugadores no pueden acceder a Finanzas, a los patrocinios ni a los datos personales de otros en ningún caso.</p>
        )}
        {/* 5.27.0 · Una ficha por apartado (antes, una tabla que en el móvil partía los nombres y se salía) */}
        {role === "superadmin" ? (
          <p className="rounded-xl bg-gris p-3 text-sm">El superadministrador tiene acceso completo a todo.</p>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {modules.filter((m) => !(PLAYER_BLOCKED.includes(m) && role === "player")).map((m) => {
              const isCustom = Boolean(custom[m]);
              // Al personalizar se parte de lo que ya tiene por su perfil, no de cero
              const src = userPerms.find((p) => p.module === m) || base(m);
              const label = MODULE_LABEL[m] ?? m;
              return (
                <li key={m} className={`rounded-2xl px-3 py-2 ring-1 transition ${isCustom ? "bg-dorado/10 ring-dorado" : "bg-gris/60 ring-black/5"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 leading-tight">
                      <span className="block font-bold">{label}</span>
                      {/* 5.34.0 · Lo que le da su perfil, en dos palabras; las casillas, solo al personalizar */}
                      {!isCustom && <span className="text-xs text-negro/65">{accessLevel(selected?.perms[m])}</span>}
                    </span>
                    <label className="flex min-h-10 shrink-0 cursor-pointer items-center gap-2 text-xs font-bold text-negro/65">
                      Personalizar
                      <input type="checkbox" name={`${m}.custom`} checked={isCustom} aria-label={`${label}: personalizar`}
                        onChange={(e) => setCustom((c) => ({ ...c, [m]: e.target.checked }))} />
                    </label>
                  </div>
                  {isCustom && (
                    <div className="mb-1 mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {ACTIONS.map(([a, l]) => (
                        <label key={a} className="flex cursor-pointer items-center gap-2 rounded-xl bg-white px-2.5 py-2 text-[13px] font-semibold ring-1 ring-black/10">
                          <input
                            key={`${m}.${a}.${key}`}
                            type="checkbox"
                            name={`${m}.${a}`}
                            aria-label={`${label}: ${l}`}
                            defaultChecked={Boolean(src?.[`can_${a}` as keyof PermRow])}
                          />
                          {l}
                        </label>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FormMessage state={state} />
          <SubmitButton className="btn-primary">Guardar</SubmitButton>
        </div>
      )}
    </KeepForm>
  );
}

/** 4.30.7 · Dar de baja para siempre: primero se explica qué se borra y qué se queda, y hay que escribir BAJA. */
export function RemoveMemberForm({ action, name }: { action: A; name: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  if (!open) {
    return (
      <button type="button" className="btn-ghost text-rojo" onClick={() => setOpen(true)}>
        Dar de baja y borrar sus datos
      </button>
    );
  }
  return (
    <KeepForm action={formAction} state={state} className="space-y-3 rounded-2xl bg-rojo/5 p-4 text-sm ring-1 ring-rojo/30">
      <p className="font-bold text-rojo">¿Dar de baja a {name} para siempre?</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 font-bold">Se borra</p>
          <ul className="list-disc space-y-0.5 pl-5 text-negro/75">
            <li>Su nombre, email, teléfono y foto</li>
            <li>Su cuenta de acceso: no podrá volver a entrar</li>
            <li>Sus avisos, permisos y rastro de conexiones</li>
          </ul>
        </div>
        <div>
          <p className="mb-1 font-bold">Se queda</p>
          <ul className="list-disc space-y-0.5 pl-5 text-negro/75">
            <li>Sus ventas, cobros, entregas y apuntes, a nombre de «Antiguo miembro»</li>
            <li>Su ficha de jugador en Plantilla, con sus estadísticas</li>
          </ul>
        </div>
      </div>
      <p className="text-negro/65">No se puede deshacer. Si vuelve, se le da de alta de nuevo.</p>
      <label className="block">
        <span className="mb-1 block font-bold">Escribe BAJA para confirmar</span>
        <input name="confirm" value={word} onChange={(e) => setWord(e.target.value)} className="input max-w-48 uppercase"
          autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label="Escribe BAJA para confirmar" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton className="btn-primary" pendingText="Dando de baja…" disabled={word.trim().toUpperCase() !== "BAJA"}>
          Dar de baja y borrar sus datos
        </SubmitButton>
        <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setWord(""); }}>Cancelar</button>
      </div>
      <FormMessage state={state} />
    </KeepForm>
  );
}
