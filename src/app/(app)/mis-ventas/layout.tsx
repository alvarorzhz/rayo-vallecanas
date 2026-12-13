import { requireOn } from "@/lib/sistema/session";

/** 4.31.0 · Mis ventas: se cierra si un superadministrador apaga el apartado en Gestión → Control → Mandos. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireOn("lottery");
  return children;
}
