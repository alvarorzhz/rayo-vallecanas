import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings, viewAsKey } from "@/lib/sistema/app-settings-server";
import { normalizeSettings, type AppModule, type AppSettings } from "@/lib/sistema/app-settings";
import { ROLE_LABEL, allows, fetchProfileDefs } from "@/lib/sistema/roles";
import { readSeen, type ScenesSeen } from "@/lib/temporada/relevo";
import { isTema, type Tema } from "@/lib/sistema/tema";

export type Module = "lottery_admin" | "lottery_sell" | "users" | "audit" | "finances" | "squad" | "squad_private" | "matches" | "sponsors" | "material" | "news";
const MODULES: Module[] = ["lottery_admin", "lottery_sell", "users", "audit", "finances", "squad", "squad_private", "matches", "sponsors", "material", "news"];
export type Action = "read" | "create" | "update" | "delete";
type Perms = Record<Module, Record<Action, boolean>>;

export type Session = {
  user: { id: string; email: string | null };
  /** Versión del tutorial de bienvenida que ya ha visto (se guarda en los metadatos de su cuenta). */
  tutorialSeen: number;
  /** 4.52.2 · Última versión cuyas novedades vio (en su cuenta, vale para todos sus dispositivos). */
  novedadesSeen: string | null;
  /** 5.0.0 · Modo oscuro elegido en Mi perfil (en su cuenta; «auto» = como el móvil). */
  tema: Tema;
  /** Cuándo se guardó el modo en la cuenta (ms, 0 si nunca). */
  temaAt: number;
  /** Alta del último fichaje que ya se le presentó (null: aún no se ha estrenado la presentación). */
  signingsSeen: string | null;
  /** 5.30.0 · Animaciones de una sola vez que ya vio, cada una en su casilla (lib/temporada/relevo.ts). */
  scenesSeen: ScenesSeen;
  profile: { id: string; full_name: string; role: string; custom_role_id: string | null; role_label: string; email: string | null; phone: string | null; avatar_url: string | null; notify_sales: boolean };
  perms: Perms;
  can: (m: Module, a?: Action) => boolean;
  /** 4.31.0 · Mandos de la app (mantenimiento, mensaje fijo, módulos apagados…). */
  settings: AppSettings;
  /** ¿Está apagado este apartado para quien mira? (el superadministrador lo sigue viendo, salvo en «ver como»). */
  off: (m: AppModule) => boolean;
  /** Rol de verdad (en «ver como», profile.role es el del perfil que se está mirando). */
  realRole: string;
  /** Superadministrador mirando la app como otro perfil. */
  viewingAs: { key: string; name: string } | null;
};

type PermRow = { module: Module; can_read: boolean; can_create: boolean; can_update: boolean; can_delete: boolean };
type ProfileRow = {
  id: string; full_name: string; role: string; custom_role_id: string | null; email: string | null; phone: string | null;
  active: boolean; avatar_url: string | null; notify_sales: boolean; must_change_password: boolean; custom_role_name: string | null;
};
type Bundle = { alive: boolean; profile: ProfileRow | null; permRows: PermRow[]; settings: AppSettings };

/**
 * 4.46.4 · Perfil, permisos, «¿sigue viva la sesión?» y mandos en una sola consulta (session_bundle).
 * Antes eran 4 peticiones por pantalla y los permisos 44 comprobaciones sueltas.
 * Si la función aún no está en la base de datos (SQL sin ejecutar), se piden como antes.
 */
async function loadBundle(supabase: Awaited<ReturnType<typeof createClient>>, uid: string): Promise<Bundle> {
  const { data, error } = await supabase.rpc("session_bundle");
  if (!error && data && typeof data === "object") {
    const b = data as { alive: boolean; profile: ProfileRow | null; perms?: PermRow[]; settings?: Partial<AppSettings> | null };
    return { alive: b.alive !== false, profile: b.profile ?? null, permRows: b.perms ?? [], settings: normalizeSettings(b.settings ?? null) };
  }
  const [{ data: p }, { data: permRows }, { data: alive }, settings] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role, custom_role_id, email, phone, active, avatar_url, notify_sales, must_change_password, custom_role:custom_roles(name)").eq("id", uid).single(),
    supabase.rpc("my_permissions"),
    supabase.rpc("session_alive"),
    getAppSettings(),
  ]);
  let profile: ProfileRow | null = null;
  if (p) {
    const { custom_role, ...rest } = p as unknown as Omit<ProfileRow, "custom_role_name"> & { custom_role: { name: string } | { name: string }[] | null };
    profile = { ...rest, custom_role_name: (Array.isArray(custom_role) ? custom_role[0]?.name : custom_role?.name) ?? null };
  }
  return { alive: alive !== false, profile, permRows: (permRows ?? []) as PermRow[], settings };
}

/** Usuario, perfil y permisos efectivos. Cacheado por petición. */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  // getClaims verifica el token en local (claves asimétricas): evita una llamada a Supabase Auth en cada página
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? null };

  const [bundle, viewKey] = await Promise.all([loadBundle(supabase, user.id), viewAsKey()]);
  const { alive, profile, permRows, settings } = bundle;
  // Un superadministrador cerró esta sesión desde Auditoría → Sesiones
  if (!alive) redirect("/auth/salir?error=sesion");
  if (!profile || !profile.active) {
    // Usuario deshabilitado: se le cierra la sesión en una ruta que sí puede borrar cookies
    redirect("/auth/salir?error=inactivo");
  }
  // Alta con contraseña provisional: tiene que elegir la suya antes de seguir
  if (profile.must_change_password) redirect("/auth/nueva-clave?provisional=1");
  // 4.31.0 · Modo mantenimiento: solo entra el superadministrador
  if (settings.maintenance && profile.role !== "superadmin") redirect("/mantenimiento");

  const perms = {} as Perms;
  for (const r of permRows) {
    perms[r.module] = { read: r.can_read, create: r.can_create, update: r.can_update, delete: r.can_delete };
  }
  const meta = (claims.user_metadata ?? {}) as { tutorial?: number; fichajes?: string; novedades?: string; tema?: string; tema_at?: number };
  let shown = {
    id: profile.id, full_name: profile.full_name, role: profile.role, custom_role_id: profile.custom_role_id, email: profile.email,
    phone: profile.phone, avatar_url: profile.avatar_url, notify_sales: profile.notify_sales,
    role_label: profile.custom_role_name ?? ROLE_LABEL[profile.role] ?? profile.role };
  let viewingAs: Session["viewingAs"] = null;

  // 4.31.0 · «Ver como otro perfil»: los menús y apartados de ese perfil (los datos siguen siendo los del superadministrador)
  if (viewKey && profile.role === "superadmin") {
    const def = (await fetchProfileDefs(supabase)).find((d) => d.key === viewKey && d.base !== "superadmin");
    if (def) {
      for (const m of MODULES) perms[m] = { read: allows(def, m, "read"), create: allows(def, m, "create"), update: allows(def, m, "update"), delete: allows(def, m, "delete") };
      shown = { ...shown, role: def.base, custom_role_id: def.custom ? def.key : null, role_label: def.name };
      viewingAs = { key: def.key, name: def.name };
    }
  }
  const off = new Set(settings.modules_off);
  return {
    user,
    tutorialSeen: Number(meta.tutorial) || 0,
    novedadesSeen: typeof meta.novedades === "string" ? meta.novedades : null,
    tema: isTema(meta.tema) ? meta.tema : "auto",
    temaAt: typeof meta.tema_at === "number" ? meta.tema_at : 0,
    signingsSeen: typeof meta.fichajes === "string" ? meta.fichajes : null,
    scenesSeen: readSeen(meta),
    profile: shown,
    perms,
    can: (m, a = "read") => Boolean(perms[m]?.[a]),
    settings,
    off: (m) => off.has(m) && shown.role !== "superadmin",
    realRole: profile.role,
    viewingAs,
  };
});

/** Corta la petición si el usuario no tiene el permiso (la BD lo vuelve a comprobar con RLS). */
/** Corta la entrada a un apartado apagado desde Gestión → Control → Mandos. */
export async function requireOn(m: AppModule) {
  const s = await getSession();
  if (s.off(m)) redirect("/?error=apagado");
  return s;
}

export async function requirePerm(m: Module, a: Action = "read") {
  const s = await getSession();
  if (!s.can(m, a)) redirect("/?error=permiso");
  return s;
}
